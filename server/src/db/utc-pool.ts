import {timed,timedConnection,timingCount} from "../helpers/commercial-timing.helper.js";
import type { Pool, PoolConnection } from "mysql2/promise";
export const UTC_SESSION_SQL = "SET SESSION time_zone = '+00:00'";

// mysql2 promise pool.query/execute bypass promise getConnection internally.
// Route ALL application acquisitions through this awaited barrier, also after
// reconnect or resetOnRelease. No asynchronous connection event listener.
export function utcSessionPool(raw: Pool): Pool {
  async function acquire(): Promise<PoolConnection> {
    timingCount("pool_acquisitions");
    const connection = await timed("pool_wait",()=>raw.getConnection());
    try { timingCount("sql_total");timingCount("sql_session");await timed("utc_init",()=>connection.query(UTC_SESSION_SQL)); return timedConnection(connection); }
    catch (error) { connection.destroy(); throw error; }
  }
  return new Proxy(raw, {
    get(target, property) {
      if (property === "getConnection") return acquire;
      if (property === "query" || property === "execute") {
        return async function run(...args: unknown[]): Promise<unknown> {
          const connection = await acquire();
          try { return await Reflect.apply(connection[property], connection, args); }
          finally { connection.release(); }
        };
      }
      const member: unknown = Reflect.get(target, property, target);
      return typeof member === "function" ? member.bind(target) : member;
    },
  });
}
