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
