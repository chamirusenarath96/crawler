import nock from "nock";
import * as fs from "fs";
import * as path from "path";
import { CssSelectorCrawler } from "../../../src/crawlers/css-selector.crawler";
import { CrawlStepConfig } from "../../../src/core/interfaces/crawler.interface";
import { MockLogger } from "../../helpers/mock-logger";

describe("CssSelectorCrawler", () => {
  let crawler: CssSelectorCrawler;
  let logger: MockLogger;
  const sampleHtml = fs.readFileSync(
    path.join(__dirname, "../../fixtures/sample-page.html"),
    "utf-8"
  );

  beforeAll(() => {
    nock.disableNetConnect();
  });

  afterAll(() => {
    nock.enableNetConnect();
  });

  beforeEach(() => {
    logger = new MockLogger();
    crawler = new CssSelectorCrawler(logger, "TestBot/1.0");
    nock.cleanAll();
  });

  it("should extract a single text element", async () => {
    nock("https://example.com").get("/test").reply(200, sampleHtml);

    const config: CrawlStepConfig = {
      type: "css",
      selectors: {
        title: { selector: "h1" },
      },
    };

    const result = await crawler.crawl("https://example.com/test", config);

    expect(result.success).toBe(true);
    expect(result.data.title).toBe("Test Page Title");
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("should extract an attribute value", async () => {
    nock("https://example.com").get("/test").reply(200, sampleHtml);

    const config: CrawlStepConfig = {
      type: "css",
      selectors: {
        description: {
          selector: "meta[name='description']",
          attribute: "content",
        },
      },
    };

    const result = await crawler.crawl("https://example.com/test", config);

    expect(result.success).toBe(true);
    expect(result.data.description).toBe("A test page for crawler testing");
  });

  it("should extract multiple elements", async () => {
    nock("https://example.com").get("/test").reply(200, sampleHtml);

    const config: CrawlStepConfig = {
      type: "css",
      selectors: {
        links: {
          selector: ".links a",
          attribute: "href",
          multiple: true,
        },
      },
    };

    const result = await crawler.crawl("https://example.com/test", config);

    expect(result.success).toBe(true);
    expect(result.data.links).toEqual([
      "https://example.com/a",
      "https://example.com/b",
      "https://example.com/c",
    ]);
  });

  it("should extract nested children", async () => {
    nock("https://example.com").get("/test").reply(200, sampleHtml);

    const config: CrawlStepConfig = {
      type: "css",
      selectors: {
        items: {
          selector: ".item",
          multiple: true,
          children: {
            name: { selector: ".item-name" },
            price: { selector: ".item-price", transform: "number" },
            link: { selector: "a", attribute: "href" },
          },
        },
      },
    };

    const result = await crawler.crawl("https://example.com/test", config);

    expect(result.success).toBe(true);
    const items = result.data.items as Array<Record<string, unknown>>;
    expect(items).toHaveLength(3);
    expect(items[0]).toEqual({
      name: "Item One",
      price: 10.99,
      link: "/items/1",
    });
    expect(items[2]).toEqual({
      name: "Item Three",
      price: 7.25,
      link: "/items/3",
    });
  });

  it("should apply transform: number", async () => {
    nock("https://example.com").get("/test").reply(200, sampleHtml);

    const config: CrawlStepConfig = {
      type: "css",
      selectors: {
        price: { selector: ".item-price", transform: "number" },
      },
    };

    const result = await crawler.crawl("https://example.com/test", config);
    expect(result.data.price).toBe(10.99);
  });

  it("should handle HTTP errors gracefully", async () => {
    nock("https://example.com").get("/error").reply(500, "Internal Error");

    const config: CrawlStepConfig = {
      type: "css",
      selectors: { title: { selector: "h1" } },
    };

    const result = await crawler.crawl("https://example.com/error", config);

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
    expect(result.data).toEqual({});
  });

  it("should handle connection errors gracefully", async () => {
    nock("https://example.com")
      .get("/timeout")
      .replyWithError("Connection refused");

    const config: CrawlStepConfig = {
      type: "css",
      selectors: { title: { selector: "h1" } },
    };

    const result = await crawler.crawl("https://example.com/timeout", config);

    expect(result.success).toBe(false);
    expect(result.error).toContain("Connection refused");
  });

  it("should return null for missing selectors", async () => {
    nock("https://example.com").get("/test").reply(200, sampleHtml);

    const config: CrawlStepConfig = {
      type: "css",
      selectors: {
        missing: { selector: ".nonexistent" },
      },
    };

    const result = await crawler.crawl("https://example.com/test", config);

    expect(result.success).toBe(true);
    expect(result.data.missing).toBeNull();
  });
});
