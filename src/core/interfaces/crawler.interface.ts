import { CrawlRecord } from "./database.interface";

export interface CrawlResult {
  url: string;
  success: boolean;
  data: Record<string, unknown>;
  error?: string;
  durationMs: number;
  metadata?: Record<string, unknown>;
}

export interface ICrawlerStrategy {
  readonly type: "css" | "api" | "custom";

  crawl(url: string, config: CrawlStepConfig): Promise<CrawlResult>;
}

export interface CrawlStepConfig {
  type: "css" | "api" | "custom";
  url?: string;

  // CSS selector config
  selectors?: Record<string, SelectorConfig>;

  // API config
  method?: "GET" | "POST" | "PUT" | "DELETE";
  headers?: Record<string, string>;
  body?: unknown;
  responseMapping?: Record<string, string>;

  // Pagination
  pagination?: PaginationConfig;

  // Rate limiting
  rateLimit?: RateLimitConfig;

  // Transform
  transform?: TransformConfig;
}

export interface SelectorConfig {
  selector: string;
  attribute?: string;
  multiple?: boolean;
  transform?: string;
  children?: Record<string, SelectorConfig>;
}

export interface PaginationConfig {
  type: "css-next" | "url-param" | "cursor" | "offset";
  nextSelector?: string;
  paramName?: string;
  maxPages?: number;
  startPage?: number;
}

export interface RateLimitConfig {
  requestsPerSecond?: number;
  delayMs?: number;
  retries?: number;
  retryDelayMs?: number;
}

export interface TransformConfig {
  flatten?: boolean;
  pick?: string[];
  omit?: string[];
  rename?: Record<string, string>;
  custom?: string;
}

export interface CrawlerEvents {
  onStart?: (specId: string) => void;
  onProgress?: (specId: string, completed: number, total: number) => void;
  onResult?: (specId: string, result: CrawlResult) => void;
  onError?: (specId: string, error: Error) => void;
  onComplete?: (specId: string, records: CrawlRecord[]) => void;
}
