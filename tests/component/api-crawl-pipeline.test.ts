import * as path from "path";
import * as fs from "fs";
import * as os from "os";
import nock from "nock";
import { SpecLoader } from "../../src/core/spec/spec-loader";
import { CrawlerEngine, EngineOptions } from "../../src/core/engine/crawler-engine";
import { CrawlerFactory } from "../../src/crawlers/crawler.factory";
import { MockLogger } from "../helpers/mock-logger";
import { InMemoryDatabase } from "../helpers/in-memory-database";

describe("Component: API Crawl Pipeline", () => {
  let logger: MockLogger;
  let database: InMemoryDatabase;
  let engine: CrawlerEngine;
  let specLoader: SpecLoader;
  let tmpDir: string;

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
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "crawler-api-component-"));
    nock.cleanAll();
  });

  afterEach(async () => {
    await database.disconnect();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("should load spec, call API, and save results", async () => {
    const specYaml = `
id: api-pipeline-test
name: API Pipeline Test
description: End-to-end API pipeline test
version: "1.0.0"
enabled: true
targets:
  - url: https://api.example.com/posts
    type: api
    method: GET
    responseMapping:
      posts: data.results
      total: data.total
output:
  collection: api-results
  mode: insert
`;
    const specPath = path.join(tmpDir, "api-test.spec.yml");
    fs.writeFileSync(specPath, specYaml);

    nock("https://api.example.com").get("/posts").reply(200, {
      data: {
        results: [
          { id: 1, title: "Post 1" },
          { id: 2, title: "Post 2" },
        ],
        total: 2,
      },
    });

    const spec = specLoader.loadFromFile(specPath);
    const records = await engine.runSpec(spec);

    expect(records).toHaveLength(1);
    expect(records[0].data.total).toBe(2);
    expect(records[0].data.posts).toHaveLength(2);
    expect(records[0].specId).toBe("api-pipeline-test");
  });

  it("should run parallel API targets", async () => {
    const specYaml = `
id: parallel-api
name: Parallel API
description: Parallel API test
version: "1.0.0"
enabled: true
parallel: true
maxConcurrency: 3
targets:
  - url: https://api.example.com/users
    type: api
    method: GET
  - url: https://api.example.com/posts
    type: api
    method: GET
  - url: https://api.example.com/comments
    type: api
    method: GET
output:
  collection: parallel-results
  mode: insert
`;
    const specPath = path.join(tmpDir, "parallel.spec.yml");
    fs.writeFileSync(specPath, specYaml);

    nock("https://api.example.com")
      .get("/users")
      .reply(200, [{ id: 1, name: "User" }]);
    nock("https://api.example.com")
      .get("/posts")
      .reply(200, [{ id: 1, title: "Post" }]);
    nock("https://api.example.com")
      .get("/comments")
      .reply(200, [{ id: 1, body: "Comment" }]);

    const spec = specLoader.loadFromFile(specPath);
    const records = await engine.runSpec(spec);

    expect(records).toHaveLength(3);
    const saved = database.getAll("parallel-results");
    expect(saved).toHaveLength(3);
  });

  it("should handle mixed success and failure targets", async () => {
    const specYaml = `
id: mixed-results
name: Mixed Results
description: Some targets fail
version: "1.0.0"
enabled: true
parallel: true
targets:
  - url: https://api.example.com/ok
    type: api
    method: GET
    rateLimit:
      retries: 0
  - url: https://api.example.com/fail
    type: api
    method: GET
    rateLimit:
      retries: 0
output:
  collection: mixed-results
  mode: insert
`;
    const specPath = path.join(tmpDir, "mixed.spec.yml");
    fs.writeFileSync(specPath, specYaml);

    nock("https://api.example.com")
      .get("/ok")
      .reply(200, { status: "ok" });
    nock("https://api.example.com")
      .get("/fail")
      .replyWithError("Service unavailable");

    const spec = specLoader.loadFromFile(specPath);
    const records = await engine.runSpec(spec);

    expect(records).toHaveLength(1);
    expect(records[0].data.status).toBe("ok");
  });
});
