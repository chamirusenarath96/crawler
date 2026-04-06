import { MongoClient, Db, ObjectId, Filter, Document } from "mongodb";
import {
  IDatabaseAdapter,
  CrawlRecord,
  QueryFilter,
} from "../../core/interfaces/database.interface";
import { ILogger } from "../../core/interfaces/logger.interface";

export class MongoDBAdapter implements IDatabaseAdapter {
  readonly name = "mongodb";
  private client: MongoClient | null = null;
  private db: Db | null = null;

  constructor(
    private uri: string,
    private dbName: string,
    private logger: ILogger
  ) {}

  async connect(): Promise<void> {
    this.logger.info("Connecting to MongoDB", { step: this.uri.replace(/\/\/.*@/, "//<redacted>@") });
    this.client = new MongoClient(this.uri);
    await this.client.connect();
    this.db = this.client.db(this.dbName);
    this.logger.info("Connected to MongoDB successfully");
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.db = null;
      this.logger.info("Disconnected from MongoDB");
    }
  }

  isConnected(): boolean {
    return this.client !== null && this.db !== null;
  }

  async save(collection: string, record: CrawlRecord): Promise<string> {
    const col = this.getCollection(collection);
    const result = await col.insertOne(record as unknown as Document);
    this.logger.debug("Record saved", { specId: record.specId, url: record.url });
    return result.insertedId.toString();
  }

  async saveBatch(
    collection: string,
    records: CrawlRecord[]
  ): Promise<string[]> {
    if (records.length === 0) return [];
    const col = this.getCollection(collection);
    const result = await col.insertMany(records as unknown as Document[]);
    this.logger.info(`Batch saved ${records.length} records to ${collection}`);
    return Object.values(result.insertedIds).map((id) => id.toString());
  }

  async find(
    collection: string,
    filter: QueryFilter
  ): Promise<CrawlRecord[]> {
    const col = this.getCollection(collection);
    const mongoFilter = this.buildFilter(filter);
    return (await col.find(mongoFilter).toArray()) as unknown as CrawlRecord[];
  }

  async findOne(
    collection: string,
    filter: QueryFilter
  ): Promise<CrawlRecord | null> {
    const col = this.getCollection(collection);
    const mongoFilter = this.buildFilter(filter);
    return (await col.findOne(mongoFilter)) as unknown as CrawlRecord | null;
  }

  async upsert(
    collection: string,
    filter: QueryFilter,
    record: CrawlRecord
  ): Promise<string> {
    const col = this.getCollection(collection);
    const mongoFilter = this.buildFilter(filter);
    const result = await col.findOneAndUpdate(
      mongoFilter,
      { $set: record as unknown as Document },
      { upsert: true, returnDocument: "after" }
    );
    const id = result?._id?.toString() ?? new ObjectId().toString();
    this.logger.debug("Record upserted", { specId: record.specId, url: record.url });
    return id;
  }

  async delete(collection: string, filter: QueryFilter): Promise<number> {
    const col = this.getCollection(collection);
    const mongoFilter = this.buildFilter(filter);
    const result = await col.deleteMany(mongoFilter);
    return result.deletedCount;
  }

  async count(collection: string, filter: QueryFilter): Promise<number> {
    const col = this.getCollection(collection);
    const mongoFilter = this.buildFilter(filter);
    return col.countDocuments(mongoFilter);
  }

  private getCollection(name: string) {
    if (!this.db) {
      throw new Error("Database not connected. Call connect() first.");
    }
    return this.db.collection(name);
  }

  private buildFilter(filter: QueryFilter): Filter<Document> {
    const mongoFilter: Filter<Document> = {};

    if (filter.specId) mongoFilter.specId = filter.specId;
    if (filter.url) mongoFilter.url = filter.url;
    if (filter.crawledAfter || filter.crawledBefore) {
      mongoFilter.crawledAt = {};
      if (filter.crawledAfter) {
        (mongoFilter.crawledAt as Record<string, unknown>).$gte = filter.crawledAfter;
      }
      if (filter.crawledBefore) {
        (mongoFilter.crawledAt as Record<string, unknown>).$lte = filter.crawledBefore;
      }
    }

    for (const [key, value] of Object.entries(filter)) {
      if (!["specId", "url", "crawledAfter", "crawledBefore"].includes(key)) {
        mongoFilter[key] = value;
      }
    }

    return mongoFilter;
  }
}
