import {
  IDatabaseAdapter,
  CrawlRecord,
  QueryFilter,
} from "../../src/core/interfaces/database.interface";

export class InMemoryDatabase implements IDatabaseAdapter {
  readonly name = "in-memory";
  private collections: Map<string, CrawlRecord[]> = new Map();
  private connected = false;
  private idCounter = 0;

  async connect(): Promise<void> {
    this.connected = true;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
  }

  isConnected(): boolean {
    return this.connected;
  }

  async save(collection: string, record: CrawlRecord): Promise<string> {
    this.ensureConnected();
    const records = this.getOrCreateCollection(collection);
    records.push(record);
    return String(++this.idCounter);
  }

  async saveBatch(
    collection: string,
    records: CrawlRecord[]
  ): Promise<string[]> {
    this.ensureConnected();
    const col = this.getOrCreateCollection(collection);
    const ids: string[] = [];
    for (const record of records) {
      col.push(record);
      ids.push(String(++this.idCounter));
    }
    return ids;
  }

  async find(
    collection: string,
    filter: QueryFilter
  ): Promise<CrawlRecord[]> {
    this.ensureConnected();
    const records = this.collections.get(collection) ?? [];
    return records.filter((r) => this.matchesFilter(r, filter));
  }

  async findOne(
    collection: string,
    filter: QueryFilter
  ): Promise<CrawlRecord | null> {
    const results = await this.find(collection, filter);
    return results[0] ?? null;
  }

  async upsert(
    collection: string,
    filter: QueryFilter,
    record: CrawlRecord
  ): Promise<string> {
    this.ensureConnected();
    const records = this.getOrCreateCollection(collection);
    const idx = records.findIndex((r) => this.matchesFilter(r, filter));
    if (idx >= 0) {
      records[idx] = record;
      return String(idx + 1);
    }
    records.push(record);
    return String(++this.idCounter);
  }

  async delete(collection: string, filter: QueryFilter): Promise<number> {
    this.ensureConnected();
    const records = this.collections.get(collection) ?? [];
    const before = records.length;
    const remaining = records.filter((r) => !this.matchesFilter(r, filter));
    this.collections.set(collection, remaining);
    return before - remaining.length;
  }

  async count(collection: string, filter: QueryFilter): Promise<number> {
    const results = await this.find(collection, filter);
    return results.length;
  }

  clear(): void {
    this.collections.clear();
    this.idCounter = 0;
  }

  getAll(collection: string): CrawlRecord[] {
    return this.collections.get(collection) ?? [];
  }

  private getOrCreateCollection(name: string): CrawlRecord[] {
    if (!this.collections.has(name)) {
      this.collections.set(name, []);
    }
    return this.collections.get(name)!;
  }

  private matchesFilter(record: CrawlRecord, filter: QueryFilter): boolean {
    for (const [key, value] of Object.entries(filter)) {
      if (value === undefined) continue;
      if (key === "crawledAfter") {
        if (record.crawledAt < (value as Date)) return false;
      } else if (key === "crawledBefore") {
        if (record.crawledAt > (value as Date)) return false;
      } else if ((record as unknown as Record<string, unknown>)[key] !== value) {
        return false;
      }
    }
    return true;
  }

  private ensureConnected(): void {
    if (!this.connected) {
      throw new Error("Database not connected");
    }
  }
}
