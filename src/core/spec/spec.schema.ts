import Ajv from "ajv";

export interface CrawlerSpec {
  id: string;
  name: string;
  description: string;
  version: string;
  enabled: boolean;

  targets: TargetSpec[];

  output: OutputSpec;

  schedule?: string;
  tags?: string[];
  timeout?: number;
  retries?: number;
  parallel?: boolean;
  maxConcurrency?: number;

  skills?: string[];
}

export interface TargetSpec {
  url: string;
  type: "css" | "api" | "custom";

  selectors?: Record<string, SelectorSpec>;

  method?: "GET" | "POST" | "PUT" | "DELETE";
  headers?: Record<string, string>;
  body?: unknown;
  responseMapping?: Record<string, string>;

  pagination?: {
    type: "css-next" | "url-param" | "cursor" | "offset";
    nextSelector?: string;
    paramName?: string;
    maxPages?: number;
    startPage?: number;
  };

  rateLimit?: {
    requestsPerSecond?: number;
    delayMs?: number;
    retries?: number;
    retryDelayMs?: number;
  };
}

export interface SelectorSpec {
  selector: string;
  attribute?: string;
  multiple?: boolean;
  transform?: string;
  children?: Record<string, SelectorSpec>;
}

export interface OutputSpec {
  collection: string;
  mode: "insert" | "upsert";
  upsertKey?: string;
  transform?: {
    flatten?: boolean;
    pick?: string[];
    omit?: string[];
    rename?: Record<string, string>;
  };
}

export const crawlerSpecSchema = {
  type: "object",
  properties: {
    id: { type: "string" },
    name: { type: "string" },
    description: { type: "string" },
    version: { type: "string" },
    enabled: { type: "boolean" },
    targets: {
      type: "array",
      items: {
        type: "object",
        properties: {
          url: { type: "string" },
          type: { type: "string", enum: ["css", "api", "custom"] },
          selectors: { type: "object" },
          method: { type: "string", enum: ["GET", "POST", "PUT", "DELETE"] },
          headers: { type: "object" },
          body: {},
          responseMapping: { type: "object" },
          pagination: {
            type: "object",
            properties: {
              type: { type: "string", enum: ["css-next", "url-param", "cursor", "offset"] },
              nextSelector: { type: "string" },
              paramName: { type: "string" },
              maxPages: { type: "number" },
              startPage: { type: "number" },
            },
            required: ["type"],
          },
          rateLimit: {
            type: "object",
            properties: {
              requestsPerSecond: { type: "number" },
              delayMs: { type: "number" },
              retries: { type: "number" },
              retryDelayMs: { type: "number" },
            },
          },
        },
        required: ["url", "type"],
      },
      minItems: 1,
    },
    output: {
      type: "object",
      properties: {
        collection: { type: "string" },
        mode: { type: "string", enum: ["insert", "upsert"] },
        upsertKey: { type: "string" },
        transform: {
          type: "object",
          properties: {
            flatten: { type: "boolean" },
            pick: { type: "array", items: { type: "string" } },
            omit: { type: "array", items: { type: "string" } },
            rename: { type: "object" },
          },
        },
      },
      required: ["collection", "mode"],
    },
    schedule: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
    timeout: { type: "number" },
    retries: { type: "number" },
    parallel: { type: "boolean" },
    maxConcurrency: { type: "number" },
    skills: { type: "array", items: { type: "string" } },
  },
  required: ["id", "name", "description", "version", "enabled", "targets", "output"],
  additionalProperties: false,
};

export function createSpecValidator() {
  const ajv = new Ajv({ allErrors: true, strict: false });
  return ajv.compile(crawlerSpecSchema);
}
