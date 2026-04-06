import nock from "nock";
import * as fs from "fs";
import * as path from "path";
import { ApiCrawler } from "../../../src/crawlers/api.crawler";
import { CrawlStepConfig } from "../../../src/core/interfaces/crawler.interface";
import { MockLogger } from "../../helpers/mock-logger";

describe("ApiCrawler", () => {
  let crawler: ApiCrawler;
  let logger: MockLogger;
  const sampleResponse = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "../../fixtures/sample-api-response.json"),
      "utf-8"
    )
  );

  beforeAll(() => {
    nock.disableNetConnect();
  });

  afterAll(() => {
    nock.enableNetConnect();
  });

  beforeEach(() => {
    logger = new MockLogger();
    crawler = new ApiCrawler(logger, "TestBot/1.0");
    nock.cleanAll();
  });

  it("should fetch and return JSON data", async () => {
    nock("https://api.example.com")
      .get("/posts")
      .reply(200, sampleResponse);

    const config: CrawlStepConfig = {
      type: "api",
      method: "GET",
    };

    const result = await crawler.crawl("https://api.example.com/posts", config);

    expect(result.success).toBe(true);
    expect(result.data).toHaveProperty("data");
    expect(result.data).toHaveProperty("status", "ok");
  });

  it("should apply response mapping", async () => {
    nock("https://api.example.com")
      .get("/posts")
      .reply(200, sampleResponse);

    const config: CrawlStepConfig = {
      type: "api",
      method: "GET",
      responseMapping: {
        items: "data.results",
        total: "data.total",
        nextPage: "data.pagination.next",
      },
    };

    const result = await crawler.crawl("https://api.example.com/posts", config);

    expect(result.success).toBe(true);
    expect(result.data.total).toBe(3);
    expect(result.data.nextPage).toBe("/api/posts?page=2");
    expect(result.data.items).toHaveLength(3);
  });

  it("should handle POST requests with body", async () => {
    const requestBody = { query: "test" };
    nock("https://api.example.com")
      .post("/search", requestBody)
      .reply(200, { results: [{ id: 1 }] });

    const config: CrawlStepConfig = {
      type: "api",
      method: "POST",
      body: requestBody,
    };

    const result = await crawler.crawl(
      "https://api.example.com/search",
      config
    );

    expect(result.success).toBe(true);
    expect(result.data.results).toHaveLength(1);
  });

  it("should send custom headers", async () => {
    nock("https://api.example.com", {
      reqheaders: { Authorization: "Bearer test-token" },
    })
      .get("/secure")
      .reply(200, { authorized: true });

    const config: CrawlStepConfig = {
      type: "api",
      method: "GET",
      headers: { Authorization: "Bearer test-token" },
    };

    const result = await crawler.crawl(
      "https://api.example.com/secure",
      config
    );

    expect(result.success).toBe(true);
    expect(result.data.authorized).toBe(true);
  });

  it("should handle API errors gracefully", async () => {
    nock("https://api.example.com")
      .get("/error")
      .reply(500, { error: "Internal Server Error" });

    const config: CrawlStepConfig = { type: "api", method: "GET" };

    const result = await crawler.crawl(
      "https://api.example.com/error",
      config
    );

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("should handle network errors gracefully", async () => {
    nock("https://api.example.com")
      .get("/timeout")
      .replyWithError("ECONNREFUSED");

    const config: CrawlStepConfig = { type: "api", method: "GET" };

    const result = await crawler.crawl(
      "https://api.example.com/timeout",
      config
    );

    expect(result.success).toBe(false);
    expect(result.error).toContain("ECONNREFUSED");
  });

  it("should handle nested array access in response mapping", async () => {
    const nested = {
      data: {
        results: [
          { id: 1, title: "First" },
          { id: 2, title: "Second" },
        ],
      },
    };

    nock("https://api.example.com")
      .get("/nested")
      .reply(200, nested);

    const config: CrawlStepConfig = {
      type: "api",
      method: "GET",
      responseMapping: {
        firstTitle: "data.results[0].title",
        secondTitle: "data.results[1].title",
      },
    };

    const result = await crawler.crawl(
      "https://api.example.com/nested",
      config
    );

    expect(result.success).toBe(true);
    expect(result.data.firstTitle).toBe("First");
    expect(result.data.secondTitle).toBe("Second");
  });
});
