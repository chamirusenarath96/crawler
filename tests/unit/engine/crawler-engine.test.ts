import nock from "nock";
import { CrawlerEngine, EngineOptions } from "../../../src/core/engine/crawler-engine";
import { CrawlerFactory } from "../../../src/crawlers/crawler.factory";
import { CrawlerSpec } from "../../../src/core/spec/spec.schema";
import { MockLogger } from "../../helpers/mock-logger";
import { InMemoryDatabase } from "../../helpers/in-memory-database";

describe("CrawlerEngine", () => {
  let engine: CrawlerEngine;
  let logger: MockLogger;
  let database: InMemoryDatabase;
  let factory: CrawlerFactory;

  const engineOptions: EngineOptions = {
    maxConcurrency: 3,
    defaultTimeout: 5000,
    defaultRetries: 1,
  };

  beforeAll(() => {
    nock.disableNetConnect();
  });

  afterAll(() => {
    nock.enableNetConnect();
  });

  beforeEach(async () => {
    logger = new MockLogger();
    database = new InMemoryDatabase();
    await database.connect();
    factory = new CrawlerFactory(logger, "TestBot/1.0");
    engine = new CrawlerEngine(factory, database, logger, engineOptions);
    nock.cleanAll();
  });

  afterEach(async () => {
    await database.disconnect();
  });

  function makeSpec(overrides: Partial<CrawlerSpec> = {}): CrawlerSpec {
    return {
      id: "test-spec",
      name: "Test Spec",
      description: "Test",
      version: "1.0.0",
      enabled: true,
      targets: [
        {
          url: "https://example.com/test",
          type: "css",
          selectors: {
            title: { selector: "h1" },
          },
        },
      ],
      output: {
        collection: "test-output",
        mode: "insert",
      },
      ...overrides,
    };
  }

  it("should execute a spec with CSS targets and save records", async () => {
    nock("https://example.com")
      .get("/test")
      .reply(200, "<html><body><h1>Hello World</h1></body></html>");

    const spec = makeSpec();
    const records = await engine.runSpec(spec);

    expect(records).toHaveLength(1);
    expect(records[0].data.title).toBe("Hello World");
    expect(records[0].specId).toBe("test-spec");

    const saved = database.getAll("test-output");
    expect(saved).toHaveLength(1);
  });

  it("should execute a spec with API targets", async () => {
    nock("https://api.example.com")
      .get("/data")
      .reply(200, { items: [1, 2, 3] });

    const spec = makeSpec({
      targets: [
        {
          url: "https://api.example.com/data",
          type: "api",
          method: "GET",
        },
      ],
    });

    const records = await engine.runSpec(spec);

    expect(records).toHaveLength(1);
    expect(records[0].data.items).toEqual([1, 2, 3]);
  });

  it("should run targets in parallel when parallel=true", async () => {
    nock("https://example.com")
      .get("/page1")
      .reply(200, "<h1>Page 1</h1>");
    nock("https://example.com")
      .get("/page2")
      .reply(200, "<h1>Page 2</h1>");
    nock("https://example.com")
      .get("/page3")
      .reply(200, "<h1>Page 3</h1>");

    const spec = makeSpec({
      parallel: true,
      maxConcurrency: 3,
      targets: [
        { url: "https://example.com/page1", type: "css", selectors: { title: { selector: "h1" } } },
        { url: "https://example.com/page2", type: "css", selectors: { title: { selector: "h1" } } },
        { url: "https://example.com/page3", type: "css", selectors: { title: { selector: "h1" } } },
      ],
    });

    const records = await engine.runSpec(spec);

    expect(records).toHaveLength(3);
    const saved = database.getAll("test-output");
    expect(saved).toHaveLength(3);
  });

  it("should retry failed targets", async () => {
    nock("https://example.com")
      .get("/flaky")
      .replyWithError("Connection reset");
    nock("https://example.com")
      .get("/flaky")
      .reply(200, "<h1>Success</h1>");

    const spec = makeSpec({
      targets: [
        {
          url: "https://example.com/flaky",
          type: "css",
          selectors: { title: { selector: "h1" } },
          rateLimit: { retries: 2, retryDelayMs: 10 },
        },
      ],
    });

    const records = await engine.runSpec(spec);

    expect(records).toHaveLength(1);
    expect(records[0].data.title).toBe("Success");
  });

  it("should fire lifecycle events", async () => {
    nock("https://example.com")
      .get("/test")
      .reply(200, "<h1>Events Test</h1>");

    const events: string[] = [];
    engine.on("onStart", () => events.push("start"));
    engine.on("onProgress", () => events.push("progress"));
    engine.on("onResult", () => events.push("result"));
    engine.on("onComplete", () => events.push("complete"));

    await engine.runSpec(makeSpec());

    expect(events).toContain("start");
    expect(events).toContain("progress");
    expect(events).toContain("result");
    expect(events).toContain("complete");
  });

  it("should use upsert mode when configured", async () => {
    nock("https://example.com")
      .get("/test")
      .reply(200, "<h1>First</h1>");

    const spec = makeSpec({
      output: {
        collection: "upsert-test",
        mode: "upsert",
        upsertKey: "url",
      },
    });

    await engine.runSpec(spec);

    nock("https://example.com")
      .get("/test")
      .reply(200, "<h1>Updated</h1>");

    await engine.runSpec(spec);

    const records = database.getAll("upsert-test");
    expect(records).toHaveLength(1);
    expect(records[0].data.title).toBe("Updated");
  });

  it("should apply output transforms", async () => {
    nock("https://example.com")
      .get("/test")
      .reply(
        200,
        '<html><body><h1>Title</h1><p class="desc">Desc</p><span class="extra">Extra</span></body></html>'
      );

    const spec = makeSpec({
      targets: [
        {
          url: "https://example.com/test",
          type: "css",
          selectors: {
            title: { selector: "h1" },
            desc: { selector: ".desc" },
            extra: { selector: ".extra" },
          },
        },
      ],
      output: {
        collection: "transform-test",
        mode: "insert",
        transform: {
          omit: ["extra"],
          rename: { desc: "description" },
        },
      },
    });

    const records = await engine.runSpec(spec);

    expect(records[0].data).toHaveProperty("title", "Title");
    expect(records[0].data).toHaveProperty("description", "Desc");
    expect(records[0].data).not.toHaveProperty("extra");
  });

  it("should handle all targets failing gracefully", async () => {
    nock("https://example.com")
      .get("/fail")
      .replyWithError("Connection refused");

    const spec = makeSpec({
      targets: [
        {
          url: "https://example.com/fail",
          type: "css",
          selectors: { title: { selector: "h1" } },
          rateLimit: { retries: 0 },
        },
      ],
    });

    const records = await engine.runSpec(spec);

    expect(records).toHaveLength(0);
    expect(logger.hasLog("warn", "No records to save")).toBe(true);
  });

  it("should run multiple specs with runSpecs", async () => {
    nock("https://example.com")
      .get("/spec1")
      .reply(200, "<h1>Spec 1</h1>");
    nock("https://example.com")
      .get("/spec2")
      .reply(200, "<h1>Spec 2</h1>");

    const specs = [
      makeSpec({
        id: "spec-1",
        targets: [
          { url: "https://example.com/spec1", type: "css", selectors: { title: { selector: "h1" } } },
        ],
        output: { collection: "spec1-out", mode: "insert" },
      }),
      makeSpec({
        id: "spec-2",
        targets: [
          { url: "https://example.com/spec2", type: "css", selectors: { title: { selector: "h1" } } },
        ],
        output: { collection: "spec2-out", mode: "insert" },
      }),
    ];

    const results = await engine.runSpecs(specs);

    expect(results.size).toBe(2);
    expect(results.get("spec-1")).toHaveLength(1);
    expect(results.get("spec-2")).toHaveLength(1);
  });
});
