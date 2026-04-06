import * as dotenv from "dotenv";
import * as path from "path";

dotenv.config();

export interface AppConfig {
  database: DatabaseConfig;
  vendor: VendorConfigOptions;
  crawler: CrawlerGlobalConfig;
  logging: LoggingConfig;
}

export interface DatabaseConfig {
  type: "mongodb";
  uri: string;
  name: string;
  options?: Record<string, unknown>;
}

export interface VendorConfigOptions {
  type: "github-actions" | "local";
}

export interface CrawlerGlobalConfig {
  specsDir: string;
  defaultTimeout: number;
  defaultRetries: number;
  maxConcurrency: number;
  userAgent: string;
}

export interface LoggingConfig {
  level: "debug" | "info" | "warn" | "error";
  pretty: boolean;
}

function env(key: string, defaultValue?: string): string {
  const value = process.env[key] ?? defaultValue;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function envInt(key: string, defaultValue: number): number {
  const raw = process.env[key];
  return raw ? parseInt(raw, 10) : defaultValue;
}

function envBool(key: string, defaultValue: boolean): boolean {
  const raw = process.env[key];
  if (!raw) return defaultValue;
  return raw.toLowerCase() === "true" || raw === "1";
}

export function loadConfig(): AppConfig {
  return {
    database: {
      type: "mongodb",
      uri: env("MONGODB_URI", "mongodb://localhost:27017"),
      name: env("MONGODB_DATABASE", "crawler"),
    },
    vendor: {
      type: process.env.GITHUB_ACTIONS === "true" ? "github-actions" : "local",
    },
    crawler: {
      specsDir: env("SPECS_DIR", path.resolve(process.cwd(), "specs")),
      defaultTimeout: envInt("CRAWL_TIMEOUT", 30000),
      defaultRetries: envInt("CRAWL_RETRIES", 3),
      maxConcurrency: envInt("MAX_CONCURRENCY", 5),
      userAgent: env(
        "USER_AGENT",
        "CrawlerBot/1.0 (+https://github.com/chami/crawler)"
      ),
    },
    logging: {
      level: env("LOG_LEVEL", "info") as AppConfig["logging"]["level"],
      pretty: envBool("LOG_PRETTY", true),
    },
  };
}
