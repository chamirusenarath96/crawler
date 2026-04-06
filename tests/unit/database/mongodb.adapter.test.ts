import { InMemoryDatabase } from "../../helpers/in-memory-database";
import { CrawlRecord } from "../../../src/core/interfaces/database.interface";

describe("Database Adapter (InMemory implementation)", () => {
  let db: InMemoryDatabase;

  beforeEach(async () => {
    db = new InMemoryDatabase();
    await db.connect();
  });

  afterEach(async () => {
    await db.disconnect();
  });

  function makeRecord(overrides: Partial<CrawlRecord> = {}): CrawlRecord {
    return {
      specId: "test",
      url: "https://example.com",
      data: { title: "Test" },
      crawledAt: new Date("2025-01-01"),
      ...overrides,
    };
  }

  it("should save and retrieve a record", async () => {
    await db.save("test", makeRecord());
    const records = await db.find("test", { specId: "test" });

    expect(records).toHaveLength(1);
    expect(records[0].url).toBe("https://example.com");
  });

  it("should save a batch of records", async () => {
    const records = [
      makeRecord({ url: "https://example.com/1" }),
      makeRecord({ url: "https://example.com/2" }),
      makeRecord({ url: "https://example.com/3" }),
    ];

    const ids = await db.saveBatch("test", records);

    expect(ids).toHaveLength(3);
    const all = await db.find("test", {});
    expect(all).toHaveLength(3);
  });

  it("should find one record", async () => {
    await db.save("test", makeRecord({ url: "https://a.com" }));
    await db.save("test", makeRecord({ url: "https://b.com" }));

    const record = await db.findOne("test", { url: "https://a.com" });

    expect(record).not.toBeNull();
    expect(record!.url).toBe("https://a.com");
  });

  it("should return null when findOne finds nothing", async () => {
    const record = await db.findOne("test", { url: "https://none.com" });
    expect(record).toBeNull();
  });

  it("should upsert: insert when not found", async () => {
    await db.upsert("test", { url: "https://new.com" }, makeRecord({ url: "https://new.com" }));

    const all = db.getAll("test");
    expect(all).toHaveLength(1);
  });

  it("should upsert: update when found", async () => {
    await db.save("test", makeRecord({ url: "https://a.com", data: { v: 1 } }));
    await db.upsert(
      "test",
      { url: "https://a.com" },
      makeRecord({ url: "https://a.com", data: { v: 2 } })
    );

    const all = db.getAll("test");
    expect(all).toHaveLength(1);
    expect(all[0].data.v).toBe(2);
  });

  it("should delete records matching filter", async () => {
    await db.save("test", makeRecord({ specId: "a" }));
    await db.save("test", makeRecord({ specId: "b" }));
    await db.save("test", makeRecord({ specId: "a" }));

    const deleted = await db.delete("test", { specId: "a" });

    expect(deleted).toBe(2);
    const remaining = db.getAll("test");
    expect(remaining).toHaveLength(1);
    expect(remaining[0].specId).toBe("b");
  });

  it("should count records matching filter", async () => {
    await db.save("test", makeRecord({ specId: "x" }));
    await db.save("test", makeRecord({ specId: "x" }));
    await db.save("test", makeRecord({ specId: "y" }));

    const count = await db.count("test", { specId: "x" });
    expect(count).toBe(2);
  });

  it("should throw when not connected", async () => {
    await db.disconnect();
    await expect(db.save("test", makeRecord())).rejects.toThrow(
      "Database not connected"
    );
  });

  it("should track connection state", async () => {
    expect(db.isConnected()).toBe(true);
    await db.disconnect();
    expect(db.isConnected()).toBe(false);
  });

  it("should clear all data", async () => {
    await db.save("col1", makeRecord());
    await db.save("col2", makeRecord());
    db.clear();

    expect(db.getAll("col1")).toHaveLength(0);
    expect(db.getAll("col2")).toHaveLength(0);
  });
});
