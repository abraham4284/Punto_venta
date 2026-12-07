import { describe, expect, it, vi } from "vitest";
import type { Pool } from "mysql2/promise";
import { utcSessionPool, UTC_SESSION_SQL } from "@/db/utc-pool.js";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { format } from "mysql2";
function fixture() {
  const log: string[] = [];
  let zone = "+09:00";
  const connection = { query: vi.fn(async function query(sql: string): Promise<unknown[]> {
    log.push(sql); if (sql === UTC_SESSION_SQL) zone = "+00:00";
    else expect(zone).toBe("+00:00"); return [[{ value: 1 }], []];
  }), execute: vi.fn(async function execute(sql: string) { log.push(sql); expect(zone).toBe("+00:00"); return [[], []]; }),
    beginTransaction: vi.fn(async function begin() { log.push("BEGIN"); expect(zone).toBe("+00:00"); }),
    release: vi.fn(function release() { log.push("RELEASE"); zone = "+09:00"; }), destroy: vi.fn(function destroy() { log.push("DESTROY"); }) };
  const raw = { getConnection: vi.fn(async function get() { return connection; }), query: vi.fn(), execute: vi.fn(), end: vi.fn() };
  return { raw, connection, log, pool: utcSessionPool(raw as unknown as Pool) };
}
describe("awaited UTC sessions, without a real database", function sessions() {
  it.each(["query", "execute"] as const)("initializes before pool.%s and every recycled/reset connection", async function order(method) {
    const f = fixture();
    await (method === "query" ? f.pool.query("SELECT first") : f.pool.execute("SELECT first"));
    await (method === "query" ? f.pool.query("SELECT second") : f.pool.execute("SELECT second"));
    expect(f.log).toEqual([UTC_SESSION_SQL, "SELECT first", "RELEASE", UTC_SESSION_SQL, "SELECT second", "RELEASE"]);
    expect(f.raw[method]).not.toHaveBeenCalled();
  });
  it("initializes before handing a connection to a transaction", async function transaction() {
    const f = fixture(), c = await f.pool.getConnection();
    await c.beginTransaction(); await c.query("INSERT fixture"); c.release();
    expect(f.log).toEqual([UTC_SESSION_SQL, "BEGIN", "INSERT fixture", "RELEASE"]);
  });
  it("waits for the initializer promise instead of an async event listener", async function barrier() {
    const f = fixture(); let unblock!: () => void;
    f.connection.query.mockImplementationOnce(function pending() { f.log.push("INIT PENDING"); return new Promise(function promise(resolve) { unblock = function ready() { resolve([[], []]); }; }); });
    const request = f.pool.query("SELECT application");
    await vi.waitFor(()=>expect(f.log).toEqual(["INIT PENDING"]));
    expect(f.log).toEqual(["INIT PENDING"]); expect(f.connection.release).not.toHaveBeenCalled();
    // The remaining default mock checks UTC; use a neutral application fake here.
    f.connection.query.mockImplementation(async function application(sql: string) { f.log.push(sql); return [[], []]; });
    unblock(); await request; expect(f.log).toEqual(["INIT PENDING", "SELECT application", "RELEASE"]);
  });
  it.each(["query", "execute", "getConnection"] as const)("fails closed for %s and destroys the failed session", async function failure(method) {
    const f = fixture(); f.connection.query.mockRejectedValueOnce(new Error("init failed"));
    const run = method === "getConnection" ? f.pool.getConnection() : method === "query" ? f.pool.query("WRITE NEVER") : f.pool.execute("WRITE NEVER");
    await expect(run).rejects.toThrow("init failed"); expect(f.connection.destroy).toHaveBeenCalledOnce();
    expect(f.connection.release).not.toHaveBeenCalled(); expect(f.connection.execute).not.toHaveBeenCalled();
    expect(f.connection.query).toHaveBeenCalledTimes(1);
  });
  it("new physical connections after failure/reconnect also get the barrier", async function reconnect() {
    const f = fixture(); f.connection.query.mockRejectedValueOnce(new Error("lost"));
    await expect(f.pool.query("old write")).rejects.toThrow();
    const replacement = fixture();
    f.raw.getConnection.mockResolvedValueOnce(replacement.connection);
    await f.pool.query("new write");
    expect(replacement.log).toEqual([UTC_SESSION_SQL, "new write", "RELEASE"]);
  });
  it("releases after an application query failure", async function release() {
    const f = fixture(); f.connection.query.mockResolvedValueOnce([[], []]).mockRejectedValueOnce(new Error("query failed"));
    await expect(f.pool.query("FAIL")).rejects.toThrow("query failed"); expect(f.connection.release).toHaveBeenCalledOnce();
  });
});
// Exercise the installed driver's text and binary DATETIME decoders, not just config flags.
const require = createRequire(import.meta.url);
const Packet = require(join(dirname(require.resolve("mysql2")), "lib/packets/packet.js")) as new (id: number, buffer: Buffer, start: number, end: number) => { parseDateTime(zone: string): Date; readDateTime(zone: string): Date };
it.each(["UTC", "America/Argentina/Tucuman", "Asia/Tokyo"])("mysql2 Z decodes and encodes exact instants under process TZ %s", function codec(tz) {
  const prior = process.env.TZ; process.env.TZ = tz;
  try {
    const value = "2026-12-05 00:15:00", buffer = Buffer.alloc(24); buffer[4] = 19; buffer.write(value, 5, "ascii");
    expect(new Packet(0, buffer, 0, buffer.length).parseDateTime("Z").toISOString()).toBe("2026-12-05T00:15:00.000Z");
    const binary = Buffer.alloc(12); binary[4] = 7; binary.writeUInt16LE(2026, 5); binary[7] = 12; binary[8] = 5; binary[9] = 0; binary[10] = 15; binary[11] = 0;
    expect(new Packet(0, binary, 0, binary.length).readDateTime("Z").toISOString()).toBe("2026-12-05T00:15:00.000Z");
    expect(format("?", [new Date("2026-12-05T00:15:00Z")], false, "Z")).toBe("'2026-12-05 00:15:00.000'");
  } finally { if (prior === undefined) delete process.env.TZ; else process.env.TZ = prior; }
});
