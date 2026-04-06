export interface CrawlRecord {
  specId: string;
  url: string;
  data: Record<string, unknown>;
  crawledAt: Date;
  metadata?: Record<string, unknown>;
}

export interface QueryFilter {
  specId?: string;
  url?: string;
  crawledAfter?: Date;
  crawledBefore?: Date;
  [key: string]: unknown;
}

export interface IDatabaseAdapter {
  readonly name: string;

  connect(): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): boolean;

  save(collection: string, record: CrawlRecord): Promise<string>;
  saveBatch(collection: string, records: CrawlRecord[]): Promise<string[]>;
  find(collection: string, filter: QueryFilter): Promise<CrawlRecord[]>;
  findOne(collection: string, filter: QueryFilter): Promise<CrawlRecord | null>;
  upsert(
    collection: string,
    filter: QueryFilter,
    record: CrawlRecord
  ): Promise<string>;
  delete(collection: string, filter: QueryFilter): Promise<number>;
  count(collection: string, filter: QueryFilter): Promise<number>;
}
