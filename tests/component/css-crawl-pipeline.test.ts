import * as path from "path";
import * as fs from "fs";
import * as os from "os";
import nock from "nock";
import { SpecLoader } from "../../src/core/spec/spec-loader";
import { CrawlerEngine, EngineOptions } from "../../src/core/engine/crawler-engine";
import { CrawlerFactory } from "../../src/crawlers/crawler.factory";
import { MockLogger } from "../helpers/mock-logger";
import { InMemoryDatabase } from "../helpers/in-memory-database";

describe("Component: CSS Crawl Pipeline", () => {
  let logger: MockLogger;
  let database: InMemoryDatabase;
  let engine: CrawlerEngine;
  let specLoader: SpecLoader;
  let tmpDir: string;

  const sampleHtml = fs.readFileSync(
    path.join(__dirname, "../fixtures/sample-page.html"),
    "utf-8"
  );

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
    const factory = new CrawlerFactory(logger, "TestBot/1.0");
    engine = new CrawlerEngine(factory, database, logger, engineOptions);
    specLoader = new SpecLoader(logger);
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "crawler-component-"));
    nock.cleanAll();
  });

  afterEach(async () => {
    await database.disconnect();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("should load a spec, crawl CSS, and save to database", async () => {
    const specYaml = `
id: css-pipeline-test
name: CSS Pipeline Test
description: End-to-end CSS pipeline test
version: "1.0.0"
enabled: true
targets:
  - url: https://example.com/page
    type: css
    selectors:
      title:
        selector: h1
      subtitle:
        selector: ".subtitle"
      items:
        selector: ".item"
        multiple: true
        children:
          name:
            selector: ".item-name"
          price:
            selector: ".item-price"
            transform: number
output:
  collection: css-results
  mode: insert
`;
    const specPath = path.join(tmpDir, "test.spec.yml");
    fs.writeFileSync(specPath, specYaml);

    nock("https://example.com").get("/page").reply(200, sampleHtml);

    const spec = specLoader.loadFromFile(specPath);
    const records = await engine.runSpec(spec);

    expect(records).toHaveLength(1);
    expect(records[0].data.title).toBe("Test Page Title");
    expect(records[0].data.subtitle).toBe("This is a test page");

    const items = records[0].data.items as Array<Record<string, unknown>>;
    expect(items).toHaveLength(3);
    expect(items[0].name).toBe("Item One");
    expect(items[0].price).toBe(10.99);

    const saved = database.getAll("css-results");
    expect(saved).toHaveLength(1);
    expect(saved[0].specId).toBe("css-pipeline-test");
  });

  it("should load spec from directory and execute all enabled", async () => {
    const specYaml = `
id: dir-test
name: Dir Test
description: test
version: "1.0.0"
enabled: true
targets:
  - url: https://example.com/dir
    type: css
    selectors:
      title:
        selector: h1
output:
  collection: dir-results
  mode: insert
`;
    fs.writeFileSync(path.join(tmpDir, "test.spec.yml"), specYaml);

    nock("https://example.com")
      .get("/dir")
      .reply(200, "<html><body><h1>Dir Test</h1></body></html>");

    const specs = specLoader.loadEnabled(tmpDir);
    const results = await engine.runSpecs(specs);

    expect(results.size).toBe(1);
    expect(results.get("dir-test")).toHaveLength(1);
  });

  it("should apply output transform in the pipeline", async () => {
    const specYaml = `
id: transform-pipeline
name: Transform Test
description: Tests output transforms
version: "1.0.0"
enabled: true
targets:
  - url: https://example.com/tf
    type: css
    selectors:
      title:
        selector: h1
      subtitle:
        selector: ".subtitle"
      nextLink:
        selector: ".next-page"
        attribute: href
output:
  collection: transform-results
  mode: insert
  transform:
    pick:
      - title
      - subtitle
    rename:
      subtitle: description
`;
    const specPath = path.join(tmpDir, "transform.spec.yml");
    fs.writeFileSync(specPath, specYaml);

    nock("https://example.com").get("/tf").reply(200, sampleHtml);

    const spec = specLoader.loadFromFile(specPath);
    const records = await engine.runSpec(spec);

    expect(records[0].data).toHaveProperty("title", "Test Page Title");
    expect(records[0].data).toHaveProperty("description", "This is a test page");
    expect(records[0].data).not.toHaveProperty("nextLink");
    expect(records[0].data).not.toHaveProperty("subtitle");
  });
});
