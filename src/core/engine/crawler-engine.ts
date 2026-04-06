import {
  CrawlResult,
  CrawlStepConfig,
  CrawlerEvents,
} from "../interfaces/crawler.interface";
import {
  CrawlRecord,
  IDatabaseAdapter,
} from "../interfaces/database.interface";
import { ILogger } from "../interfaces/logger.interface";
import { CrawlerSpec, TargetSpec, OutputSpec } from "../spec/spec.schema";
import { CrawlerFactory } from "../../crawlers/crawler.factory";

export interface EngineOptions {
  maxConcurrency: number;
  defaultTimeout: number;
  defaultRetries: number;
}

export class CrawlerEngine {
  private events: CrawlerEvents = {};

  constructor(
    private crawlerFactory: CrawlerFactory,
    private database: IDatabaseAdapter,
    private logger: ILogger,
    private options: EngineOptions
  ) {}

  on<K extends keyof CrawlerEvents>(event: K, handler: CrawlerEvents[K]): void {
    this.events[event] = handler;
  }

  async runSpec(spec: CrawlerSpec): Promise<CrawlRecord[]> {
    const log = this.logger.child({ specId: spec.id });
    log.info(`Starting spec: ${spec.name} (${spec.targets.length} targets)`);

    this.events.onStart?.(spec.id);

    const maxConcurrency = spec.maxConcurrency ?? this.options.maxConcurrency;
    const useParallel = spec.parallel ?? false;

    let results: CrawlResult[];
    if (useParallel && spec.targets.length > 1) {
      log.info(`Running ${spec.targets.length} targets in parallel (concurrency: ${maxConcurrency})`);
      results = await this.runTargetsParallel(spec.targets, maxConcurrency, spec.id, log);
    } else {
      results = await this.runTargetsSequential(spec.targets, spec.id, log);
    }

    const records = this.resultsToRecords(spec, results);
    await this.saveRecords(spec.output, records, log);

    this.events.onComplete?.(spec.id, records);
    log.info(`Spec completed: ${records.length} records saved`);

    return records;
  }

  async runSpecs(specs: CrawlerSpec[]): Promise<Map<string, CrawlRecord[]>> {
    const results = new Map<string, CrawlRecord[]>();

    const parallelSpecs = specs.filter((s) => s.parallel);
    const sequentialSpecs = specs.filter((s) => !s.parallel);

    if (parallelSpecs.length > 0) {
      this.logger.info(`Running ${parallelSpecs.length} parallel specs`);
      const parallelResults = await this.runSpecsParallel(parallelSpecs);
      for (const [id, records] of parallelResults) {
        results.set(id, records);
      }
    }

    for (const spec of sequentialSpecs) {
      const records = await this.runSpec(spec);
      results.set(spec.id, records);
    }

    return results;
  }

  private async runTargetsParallel(
    targets: TargetSpec[],
    maxConcurrency: number,
    specId: string,
    log: ILogger
  ): Promise<CrawlResult[]> {
    const results: CrawlResult[] = [];
    const queue = [...targets];
    let completed = 0;

    const runNext = async (): Promise<void> => {
      while (queue.length > 0) {
        const target = queue.shift()!;
        const result = await this.crawlTarget(target, specId, log);
        results.push(result);
        completed++;
        this.events.onProgress?.(specId, completed, targets.length);
      }
    };

    const workers = Array.from(
      { length: Math.min(maxConcurrency, targets.length) },
      () => runNext()
    );

    await Promise.all(workers);
    return results;
  }

  private async runTargetsSequential(
    targets: TargetSpec[],
    specId: string,
    log: ILogger
  ): Promise<CrawlResult[]> {
    const results: CrawlResult[] = [];

    for (let i = 0; i < targets.length; i++) {
      const result = await this.crawlTarget(targets[i], specId, log);
      results.push(result);
      this.events.onProgress?.(specId, i + 1, targets.length);
    }

    return results;
  }

  private async crawlTarget(
    target: TargetSpec,
    specId: string,
    log: ILogger
  ): Promise<CrawlResult> {
    const strategy = this.crawlerFactory.get(target.type);
    const config = this.targetToConfig(target);
    const retries = target.rateLimit?.retries ?? this.options.defaultRetries;
    const retryDelay = target.rateLimit?.retryDelayMs ?? 1000;

    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) {
        log.warn(`Retry ${attempt}/${retries} for ${target.url}`);
        await this.delay(retryDelay * attempt);
      }

      const result = await strategy.crawl(target.url, config);
      this.events.onResult?.(specId, result);

      if (result.success) return result;

      if (attempt === retries) {
        log.error(`All retries exhausted for ${target.url}`);
        this.events.onError?.(specId, new Error(result.error ?? "Crawl failed"));
        return result;
      }
    }

    return { url: target.url, success: false, data: {}, error: "Unreachable", durationMs: 0 };
  }

  private async runSpecsParallel(
    specs: CrawlerSpec[]
  ): Promise<Map<string, CrawlRecord[]>> {
    const results = new Map<string, CrawlRecord[]>();
    const promises = specs.map(async (spec) => {
      const records = await this.runSpec(spec);
      results.set(spec.id, records);
    });
    await Promise.all(promises);
    return results;
  }

  private targetToConfig(target: TargetSpec): CrawlStepConfig {
    return {
      type: target.type,
      selectors: target.selectors as CrawlStepConfig["selectors"],
      method: target.method,
      headers: target.headers,
      body: target.body,
      responseMapping: target.responseMapping,
      pagination: target.pagination,
      rateLimit: target.rateLimit,
    };
  }

  private resultsToRecords(
    spec: CrawlerSpec,
    results: CrawlResult[]
  ): CrawlRecord[] {
    return results
      .filter((r) => r.success)
      .map((result) => {
        let data = result.data;

        if (spec.output.transform) {
          data = this.applyTransform(data, spec.output.transform);
        }

        return {
          specId: spec.id,
          url: result.url,
          data,
          crawledAt: new Date(),
          metadata: {
            durationMs: result.durationMs,
            specVersion: spec.version,
          },
        };
      });
  }

  private applyTransform(
    data: Record<string, unknown>,
    transform: NonNullable<OutputSpec["transform"]>
  ): Record<string, unknown> {
    let result = { ...data };

    if (transform.pick) {
      const picked: Record<string, unknown> = {};
      for (const key of transform.pick) {
        if (key in result) picked[key] = result[key];
      }
      result = picked;
    }

    if (transform.omit) {
      for (const key of transform.omit) {
        delete result[key];
      }
    }

    if (transform.rename) {
      for (const [oldKey, newKey] of Object.entries(transform.rename)) {
        if (oldKey in result) {
          result[newKey] = result[oldKey];
          delete result[oldKey];
        }
      }
    }

    return result;
  }

  private async saveRecords(
    output: OutputSpec,
    records: CrawlRecord[],
    log: ILogger
  ): Promise<void> {
    if (records.length === 0) {
      log.warn("No records to save");
      return;
    }

    if (output.mode === "upsert" && output.upsertKey) {
      const key = output.upsertKey;
      for (const record of records) {
        const value = key in record
          ? (record as unknown as Record<string, unknown>)[key]
          : record.data[key];
        const filter = { [key]: value };
        await this.database.upsert(output.collection, filter, record);
      }
      log.info(`Upserted ${records.length} records to ${output.collection}`);
    } else {
      await this.database.saveBatch(output.collection, records);
      log.info(`Inserted ${records.length} records to ${output.collection}`);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
