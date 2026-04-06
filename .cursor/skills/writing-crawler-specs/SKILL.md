---
name: writing-crawler-specs
description: Guide for writing new crawler spec files in YAML/JSON format. Use when creating, editing, or debugging crawler specs, or when the user wants to add a new crawl target.
---

# Writing Crawler Specs

## Quick Start

1. Copy the template: `cp specs/_template.spec.yml specs/my-crawler.spec.yml`
2. Edit the spec following the schema below
3. Validate: `npm run validate:specs`
4. Run: `npm run crawl -- --spec=specs/my-crawler.spec.yml`

## Spec Schema

Every spec requires these fields:

```yaml
id: unique-id              # lowercase, hyphens, no spaces
name: Human Readable Name
description: What this crawler does
version: "1.0.0"
enabled: true              # set false to skip in scheduled runs
targets: [...]             # at least one target
output:
  collection: col-name     # MongoDB collection
  mode: insert             # or "upsert"
```

## CSS Selector Target

```yaml
targets:
  - url: https://example.com
    type: css
    selectors:
      fieldName:
        selector: "h1"                 # CSS selector
        attribute: href                # optional: extract attribute
        multiple: true                 # optional: get all matches
        transform: number             # optional: number|integer|boolean|trim|lowercase|uppercase|json
        children:                      # optional: nested extraction
          childField:
            selector: ".child"
```

### Selector Tips
- Use browser DevTools to find selectors (right-click > Copy selector)
- Prefer class-based selectors over nth-child for stability
- Use `multiple: true` for lists, omit for single elements
- Use `children` to extract structured data from repeated elements
- `transform: number` strips non-numeric chars and parses float

## API Target

```yaml
targets:
  - url: https://api.example.com/data
    type: api
    method: GET
    headers:
      Authorization: "Bearer ${API_TOKEN}"
    responseMapping:
      items: data.results           # dot-path into response
      total: data.pagination.total
      first: data.results[0].name   # array index access
```

## Output Options

```yaml
output:
  collection: my-data
  mode: upsert
  upsertKey: url           # field for deduplication
  transform:
    pick: [title, price]   # whitelist fields
    omit: [internal_id]    # blacklist fields
    rename:
      old_key: new_key
```

## Performance Options

```yaml
parallel: true             # run targets concurrently
maxConcurrency: 5          # max parallel requests
timeout: 30000             # ms per request
retries: 3                 # retry failed requests
```

Per-target rate limiting:

```yaml
rateLimit:
  requestsPerSecond: 2
  delayMs: 500
  retries: 3
  retryDelayMs: 1000
```

## Validation

Run `npm run validate:specs` to check all specs. Files prefixed with `_` are skipped.

## Common Patterns

### Crawl a paginated list
Use multiple targets with incrementing page URLs, or use the pagination config.

### Crawl + API enrichment
Define a CSS target for the listing page, then an API target for detail data.

### Environment variables in headers
Reference env vars with `${VAR_NAME}` in header values. Set them in `.env` or GitHub secrets.
