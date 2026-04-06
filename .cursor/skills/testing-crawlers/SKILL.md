---
name: testing-crawlers
description: Guide for writing unit and component tests for crawler specs and framework components. Use when creating tests, debugging test failures, or setting up test fixtures.
---

# Testing Crawlers

## Test Architecture

Tests are organized in two layers:

- **Unit tests** (`tests/unit/`) - Isolated component tests with mocks
- **Component tests** (`tests/component/`) - Pipeline integration tests

Reference: `tests/specs/testing.spec.yml` for the full testing strategy.

## Running Tests

```bash
npm test                    # all tests
npm run test:unit           # unit only
npm run test:component      # component only
npm run test:coverage       # with coverage report
npm run test:watch          # watch mode
```

## Test Helpers

### InMemoryDatabase

Drop-in replacement for MongoDB in tests. Import from `tests/helpers/in-memory-database.ts`:

```typescript
import { InMemoryDatabase } from "../helpers/in-memory-database";

const db = new InMemoryDatabase();
await db.connect();

// After test assertions:
db.clear();  // reset state
db.getAll("collection");  // inspect saved records
```

### MockLogger

Captures log output for assertions. Import from `tests/helpers/mock-logger.ts`:

```typescript
import { MockLogger } from "../helpers/mock-logger";

const logger = new MockLogger();
// ... run code that logs ...
expect(logger.hasLog("error", "Connection failed")).toBe(true);
logger.clear();  // reset
```

### Nock (HTTP Mocking)

Use nock v13 to intercept HTTP requests:

```typescript
import nock from "nock";

beforeAll(() => nock.disableNetConnect());
afterAll(() => nock.enableNetConnect());
beforeEach(() => nock.cleanAll());

nock("https://example.com")
  .get("/page")
  .reply(200, "<html>...</html>");
```

## Writing Unit Tests

### CSS Crawler Test

```typescript
import { CssSelectorCrawler } from "../../../src/crawlers/css-selector.crawler";

const crawler = new CssSelectorCrawler(logger, "TestBot/1.0");
nock("https://example.com").get("/").reply(200, htmlFixture);

const result = await crawler.crawl("https://example.com/", {
  type: "css",
  selectors: { title: { selector: "h1" } },
});

expect(result.success).toBe(true);
expect(result.data.title).toBe("Expected Title");
```

### API Crawler Test

```typescript
import { ApiCrawler } from "../../../src/crawlers/api.crawler";

const crawler = new ApiCrawler(logger, "TestBot/1.0");
nock("https://api.example.com").get("/data").reply(200, { items: [1, 2] });

const result = await crawler.crawl("https://api.example.com/data", {
  type: "api",
  method: "GET",
});

expect(result.success).toBe(true);
expect(result.data.items).toHaveLength(2);
```

### Engine Test

```typescript
import { CrawlerEngine } from "../../../src/core/engine/crawler-engine";
import { CrawlerFactory } from "../../../src/crawlers/crawler.factory";

const factory = new CrawlerFactory(logger, "TestBot/1.0");
const engine = new CrawlerEngine(factory, database, logger, options);

nock("https://example.com").get("/page").reply(200, html);
const records = await engine.runSpec(spec);

expect(records).toHaveLength(1);
```

## Writing Component Tests

Component tests validate the full pipeline: spec loading -> crawling -> saving.

```typescript
import { SpecLoader } from "../../src/core/spec/spec-loader";

const specLoader = new SpecLoader(logger);
const spec = specLoader.loadFromFile(specPath);
const records = await engine.runSpec(spec);

expect(records[0].data.title).toBe("Expected");
const saved = database.getAll("collection");
expect(saved).toHaveLength(1);
```

## Test Fixtures

Place HTML and JSON fixtures in `tests/fixtures/`:

- `sample-page.html` - HTML page with items, links, metadata
- `sample-api-response.json` - API response with nested data

Load fixtures:

```typescript
import * as fs from "fs";
import * as path from "path";

const html = fs.readFileSync(
  path.join(__dirname, "../fixtures/sample-page.html"), "utf-8"
);
```

## Checklist for New Crawler Tests

- [ ] Mock all HTTP requests with nock
- [ ] Use InMemoryDatabase (not real MongoDB)
- [ ] Test success and failure paths
- [ ] Verify saved records match expected data
- [ ] Test transforms if spec uses them
- [ ] Clean up nock and database between tests
