# Crawler Framework

A spec-driven web crawler framework built with TypeScript and Node.js. Define what you want to crawl using YAML/JSON spec files, and the framework handles execution, parallel processing, retries, and persistence.

**Designed to run as GitHub Actions cron jobs, but easily adaptable to any scheduler or deployment platform.**

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Spec Files (YAML/JSON)             │
│         specs/my-crawler.spec.yml                    │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────┐
│                  Spec Loader                         │
│         Validates, parses, loads specs               │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────┐
│               Crawler Engine                         │
│    Orchestrates parallel execution, retries,         │
│    transforms, and saves results                     │
│                                                      │
│  ┌─────────────┐  ┌─────────────┐  ┌────────────┐  │
│  │ CSS Crawler  │  │ API Crawler  │  │  Custom    │  │
│  │ (cheerio)    │  │ (axios)      │  │ (extend)   │  │
│  └─────────────┘  └─────────────┘  └────────────┘  │
└──────────┬────────────────────────────┬─────────────┘
           │                            │
┌──────────▼──────────┐  ┌─────────────▼─────────────┐
│  Database Layer      │  │  Vendor Layer              │
│  ┌────────────────┐  │  │  ┌──────────────────────┐  │
│  │ MongoDB Adapter │  │  │  │ GitHub Actions Vendor│  │
│  └────────────────┘  │  │  └──────────────────────┘  │
│  ┌────────────────┐  │  │  ┌──────────────────────┐  │
│  │ (Add your own) │  │  │  │ Local Vendor          │  │
│  └────────────────┘  │  │  └──────────────────────┘  │
└──────────────────────┘  └────────────────────────────┘
```

### Design Patterns

- **Strategy Pattern** - Swappable crawler strategies (CSS, API, custom)
- **Factory Pattern** - Database and vendor adapters created via factories
- **Repository Pattern** - Abstract data access through `IDatabaseAdapter`
- **Adapter Pattern** - Vendor-specific integrations behind `IVendorAdapter`

## Quick Start

### 1. Clone and Install

```bash
git clone https://github.com/chami/crawler.git
cd crawler
npm install
```

### 2. Configure

```bash
cp .env.example .env
# Edit .env with your MongoDB URI and other settings
```

### 3. Write a Crawler Spec

Copy the template and define your targets:

```bash
cp specs/_template.spec.yml specs/my-site.spec.yml
```

Edit `specs/my-site.spec.yml`:

```yaml
id: my-site-crawler
name: My Site Crawler
description: Crawls product listings from my-site.com
version: "1.0.0"
enabled: true
parallel: true
maxConcurrency: 3

targets:
  - url: https://my-site.com/products
    type: css
    selectors:
      products:
        selector: ".product-card"
        multiple: true
        children:
          name:
            selector: ".product-name"
          price:
            selector: ".product-price"
            transform: number
          link:
            selector: a
            attribute: href

output:
  collection: products
  mode: upsert
  upsertKey: link
```

### 4. Run

```bash
# Run all enabled specs
npm run crawl

# Run a specific spec
npm run crawl -- --spec=specs/my-site.spec.yml

# Validate all specs without running
npm run validate:specs
```

### Generate a Spec with AI (Cursor Agent)

You don't have to write spec files by hand. Open this project in Cursor and ask the agent to generate one for you:

1. Give the agent a URL and describe what data you want to extract.
2. The agent will use the browser tool to visit the page, inspect the DOM structure, identify CSS selectors or API endpoints, and generate a complete spec file.
3. The agent references the [Writing Crawler Specs](.cursor/skills/writing-crawler-specs/SKILL.md) skill automatically for correct schema and conventions.

**Example prompt:**

> "Crawl https://news.ycombinator.com and extract story titles, links, and scores. Generate a spec file for it."

The agent will:
- Navigate to the URL and take a snapshot of the page structure
- Identify the right CSS selectors (e.g., `.athing`, `.titleline > a`, `.score`)
- Generate a valid `specs/hackernews.spec.yml` with proper selector configs, transforms, and output settings
- Validate the spec with `npm run validate:specs`

This turns the agent into a **spec generator** -- you describe *what* you want, and it produces the *how* as a tested spec file ready to run.

---

## How the Crawlers Work

The framework ships with two crawler strategies. Each one handles a different kind of data source. They share the same interface (`ICrawlerStrategy`), so the engine treats them identically -- it just dispatches to the right one based on the `type` field in your spec.

### CSS Selector Crawler (`type: css`)

**When to use:** The data you want is rendered as HTML on a web page.

**How it works:**

1. **Fetch** -- Makes an HTTP GET request to the target URL using axios. Sends a configurable `User-Agent` header and respects timeouts.
2. **Parse** -- Loads the full HTML response into [cheerio](https://cheerio.js.org/), a fast server-side DOM parser (no browser needed, no JavaScript execution).
3. **Extract** -- Walks through each selector definition in your spec:
   - A **simple selector** like `{ selector: "h1" }` finds the first `<h1>` and returns its text content.
   - Adding `attribute: "href"` pulls an attribute value instead of text.
   - Setting `multiple: true` returns an array of all matching elements instead of just the first.
   - **Nested children** let you scope selectors within a parent. For example, selecting `.product-card` with children `{ name: { selector: ".title" }, price: { selector: ".price" } }` iterates over every `.product-card` and extracts structured objects from each one.
4. **Transform** -- Optional per-field transforms clean up the raw text: `number` strips non-numeric characters and parses a float, `integer` parses an int, `trim`/`lowercase`/`uppercase` adjust strings, `json` parses embedded JSON.

**Strengths:** Fast, lightweight, no headless browser overhead. Ideal for server-rendered pages, static sites, and any page whose content is in the initial HTML response.

**Limitations:** Cannot execute JavaScript. If the page loads data dynamically via client-side JS (SPAs, infinite scroll), the content won't be in the HTML response. For those cases, either use the API crawler to hit the underlying API directly, or register a custom Puppeteer/Playwright strategy.

**Example flow:**

```
spec target: { url: "https://shop.example.com/products", type: "css", selectors: { ... } }
     │
     ▼
  axios.get("https://shop.example.com/products")
     │
     ▼
  cheerio.load(html)    ──►  $(".product-card") ──► [{name, price, link}, ...]
     │
     ▼
  CrawlResult { success: true, data: { products: [...] } }
```

### REST API Crawler (`type: api`)

**When to use:** The data is available through a JSON/REST API endpoint -- either a public API, or the underlying API that a website's frontend calls.

**How it works:**

1. **Request** -- Makes an HTTP request using axios with the configured `method` (GET, POST, PUT, DELETE), custom `headers`, and optional `body`. This lets you call authenticated APIs by passing tokens in headers.
2. **Receive** -- Parses the JSON response automatically.
3. **Map** -- If `responseMapping` is defined, it extracts specific fields from deeply nested responses using dot-path notation:
   - `"data.results"` traverses into `response.data.results`
   - `"data.items[0].title"` accesses array elements by index
   - Without a mapping, the entire response body is used as-is.

**Strengths:** Clean structured data, no HTML parsing ambiguity, works with authenticated endpoints, handles pagination APIs, can POST search queries or filter parameters.

**Limitations:** Requires knowing the API endpoint URL. Some sites don't expose public APIs, so you'd fall back to CSS crawling.

**Example flow:**

```
spec target: { url: "https://api.example.com/v2/products", type: "api", method: "GET",
               headers: { Authorization: "Bearer ${TOKEN}" },
               responseMapping: { items: "data.products", total: "meta.count" } }
     │
     ▼
  axios({ method: "GET", url: "...", headers: { Authorization: "Bearer ..." } })
     │
     ▼
  response.data = { data: { products: [...] }, meta: { count: 42 } }
     │
     ▼
  applyMapping ──►  { items: [...products], total: 42 }
     │
     ▼
  CrawlResult { success: true, data: { items: [...], total: 42 } }
```

### Custom Crawler (`type: custom`)

**When to use:** Neither CSS parsing nor API calls cover your use case -- you need a headless browser (Puppeteer, Playwright), a WebSocket connection, or any other fetching mechanism.

**How it works:** You implement the `ICrawlerStrategy` interface with a single `crawl(url, config)` method and register it with the `CrawlerFactory`. The engine then dispatches to your strategy whenever a spec target uses your registered type name.

```typescript
crawlerFactory.register("puppeteer", new PuppeteerCrawler(logger));
```

Then in your spec:

```yaml
targets:
  - url: https://spa-site.com/dashboard
    type: puppeteer   # matches the registered name
```

### Choosing the Right Crawler

| Scenario | Recommended Type |
|----------|-----------------|
| Static HTML page, server-rendered content | `css` |
| Public REST/JSON API | `api` |
| Authenticated API with Bearer tokens | `api` with `headers` |
| Single-page app (React, Vue, Angular) | `custom` (Puppeteer/Playwright) |
| Data behind login forms | `custom` (headless browser with session handling) |
| Mix of HTML scraping + API enrichment | Multiple targets: `css` + `api` in one spec |

---

## Spec Reference

### Target Types

#### CSS Selector (`type: css`)

Fetches HTML pages and extracts data using CSS selectors.

| Field | Type | Description |
|-------|------|-------------|
| `selectors` | `object` | Map of field names to selector configs |
| `selectors.*.selector` | `string` | CSS selector |
| `selectors.*.attribute` | `string` | Extract attribute instead of text |
| `selectors.*.multiple` | `boolean` | Extract all matches as array |
| `selectors.*.transform` | `string` | Transform: `number`, `integer`, `boolean`, `trim`, `lowercase`, `uppercase`, `json` |
| `selectors.*.children` | `object` | Nested selectors within matched elements |

#### REST API (`type: api`)

Calls HTTP APIs and maps response data.

| Field | Type | Description |
|-------|------|-------------|
| `method` | `string` | HTTP method: `GET`, `POST`, `PUT`, `DELETE` |
| `headers` | `object` | Request headers |
| `body` | `any` | Request body (for POST/PUT) |
| `responseMapping` | `object` | Map response paths to output fields (e.g., `data.results[0].title`) |

### Rate Limiting

```yaml
rateLimit:
  requestsPerSecond: 2
  delayMs: 500
  retries: 3
  retryDelayMs: 1000
```

### Output Configuration

```yaml
output:
  collection: my-collection     # MongoDB collection name
  mode: upsert                  # "insert" or "upsert"
  upsertKey: url                # field to match for upserts
  transform:
    pick: [title, price]        # only keep these fields
    omit: [internal_id]         # remove these fields
    rename:                     # rename fields
      old_name: new_name
```

### Parallel Execution

```yaml
parallel: true        # run targets concurrently
maxConcurrency: 5     # max simultaneous requests
```

## Testing

```bash
# All tests
npm test

# Unit tests only
npm run test:unit

# Component tests only
npm run test:component

# With coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

### Test Architecture

- **Unit Tests** (`tests/unit/`) - Test components in isolation with mocked HTTP and database
- **Component Tests** (`tests/component/`) - Test the spec-to-execution pipeline end-to-end
- **Test Helpers** - `InMemoryDatabase` adapter and `MockLogger` for clean test isolation
- **Testing Spec** - `tests/specs/testing.spec.yml` defines the testing strategy

See the [Testing Skill](.cursor/skills/testing-crawlers/SKILL.md) for AI-assisted test writing guidance.

## Extending

### Add a New Database

Implement `IDatabaseAdapter` and register it in `DatabaseFactory`:

```typescript
import { IDatabaseAdapter } from "./src/core/interfaces/database.interface";

export class PostgresAdapter implements IDatabaseAdapter {
  readonly name = "postgres";
  // implement all interface methods...
}
```

### Add a New Vendor

Implement `IVendorAdapter` and register it in `VendorFactory`:

```typescript
import { IVendorAdapter } from "./src/core/interfaces/vendor.interface";

export class AWSLambdaVendor implements IVendorAdapter {
  readonly name = "aws-lambda";
  // implement all interface methods...
}
```

### Add a Custom Crawler Strategy

Register a new strategy type with the `CrawlerFactory`:

```typescript
import { ICrawlerStrategy } from "./src/core/interfaces/crawler.interface";

export class PuppeteerCrawler implements ICrawlerStrategy {
  readonly type = "custom" as const;
  // implement crawl method...
}

// In your setup:
crawlerFactory.register("puppeteer", new PuppeteerCrawler(logger));
```

## GitHub Actions Deployment

1. Add secrets to your GitHub repository:
   - `MONGODB_URI` - Your MongoDB connection string
   - `MONGODB_DATABASE` - Database name

2. The crawler runs automatically every 6 hours via the schedule in `.github/workflows/crawl.yml`.

3. Trigger manually from the Actions tab with an optional spec file parameter.

## Project Structure

```
crawler/
├── .github/workflows/       # GitHub Actions workflows
├── .cursor/
│   ├── rules/               # Cursor AI rules
│   └── skills/              # Cursor AI skills for development
├── src/
│   ├── core/
│   │   ├── interfaces/      # All abstractions (database, vendor, crawler, logger)
│   │   ├── engine/          # Crawler orchestration engine
│   │   └── spec/            # Spec schema, validation, and loading
│   ├── crawlers/            # Crawler strategies (CSS, API)
│   ├── database/            # Database adapters (MongoDB)
│   ├── vendors/             # Vendor adapters (GitHub Actions, Local)
│   ├── logger/              # Structured logging (pino)
│   ├── config/              # Configuration management
│   └── cli/                 # CLI tools (spec validation)
├── specs/                   # Crawler spec files (YAML/JSON)
├── tests/
│   ├── unit/                # Unit tests
│   ├── component/           # Component/integration tests
│   ├── fixtures/            # Test HTML/JSON fixtures
│   ├── helpers/             # Test utilities (InMemoryDB, MockLogger)
│   └── specs/               # Testing strategy spec
├── .env.example             # Environment template
├── package.json
├── tsconfig.json
└── jest.config.ts
```

## License

MIT
