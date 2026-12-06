// Operator-only, read-only SQL diagnostic. Never import from an HTTP endpoint.
// Run only after explicit authorization of the target environment.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { pool } from "../db.js";
const clockSql = `SELECT NOW() AS session_now, UTC_TIMESTAMP() AS utc_now,
  @@session.time_zone AS session_timezone, @@global.time_zone AS global_timezone,
  @@system_time_zone AS system_timezone, VERSION() AS database_version,
  DATABASE() = ? AS expected_database,
  TIMESTAMPDIFF(SECOND,UTC_TIMESTAMP(),NOW()) AS offset_seconds`;
const routines = [["sales", "sp_create_sale"], ["sales", "sp_create_sale_detail_and_discount_stock"], ["purchases", "sp_create_purchase"], ["sales", "sp_get_sales"], ["purchases", "sp_get_purchases_by_business"], ["dashboard", "sp_get_dashboard_metrics"], ["dashboard", "sp_get_dashboard_charts_and_lists"], ["orders", "sp_order_list"], ["cash_sessions", "sp_cash_session_list"], ["cash_settlements", "sp_cash_settlements_list"]];
function normalize(value: string) { return value.replace(/\s+/g, " ").trim().toLowerCase(); }
async function main() {
  const core = Reflect.get(pool, "pool") as { config?: { connectionConfig?: { timezone?: string } } };
  const driverTimezone = core.config?.connectionConfig?.timezone;
  const samples: RowDataPacket[] = [];
  samples.push((await pool.query<RowDataPacket[]>(clockSql, [process.env.DB_NAME ?? ""]))[0][0]);
  samples.push((await pool.execute<RowDataPacket[]>(clockSql, [process.env.DB_NAME ?? ""]))[0][0]);
  for (let i = 0; i < 2; i++) {
    const c = await pool.getConnection();
    try { samples.push((await c.query<RowDataPacket[]>(clockSql, [process.env.DB_NAME ?? ""]))[0][0]); }
    finally { if (i === 0) c.destroy(); else c.release(); }
  }
  const mariaDb = /mariadb/i.test(String(samples[0]?.database_version));
  const definitions = [];
  for (const [file, name] of routines) {
    const source = readFileSync(new URL(`../procedures/${file}.sql`, import.meta.url), "utf8");
    const section = source.split(`CREATE PROCEDURE ${name}(`)[1].split("END$$")[0];
    const expected = normalize(section.slice(section.indexOf("BEGIN")) + "END");
    try {
      const [rows] = await pool.query<RowDataPacket[]>(`SHOW CREATE PROCEDURE ${name}`);
      const deployed = String(rows[0]?.["Create Procedure"] ?? "");
      const actual = normalize(deployed.slice(deployed.indexOf("BEGIN")));
      const [params] = await pool.query<RowDataPacket[]>("SELECT PARAMETER_NAME, DATA_TYPE FROM information_schema.PARAMETERS WHERE SPECIFIC_SCHEMA = DATABASE() AND SPECIFIC_NAME = ? AND PARAMETER_MODE = 'IN' ORDER BY ORDINAL_POSITION", [name]);
      const expectedParams = [...section.slice(0, section.indexOf("BEGIN")).matchAll(/\bIN\s+(\w+)\s+(\w+)/g)].map((match) => [match[1].toLowerCase(), mariaDb && match[2].toLowerCase() === "json" ? "longtext" : match[2].toLowerCase()]);
      const signatureMatchesSource = JSON.stringify(params.map((p) => [String(p.PARAMETER_NAME).toLowerCase(), String(p.DATA_TYPE).toLowerCase()])) === JSON.stringify(expectedParams);
      definitions.push({ name, signatureMatchesSource, bodyMatchesSource: actual === expected, bodySha256: createHash("sha256").update(actual).digest("hex"), parameters: params });
    } catch { definitions.push({ name, readable: false }); }
  }
  console.log(JSON.stringify({ nodeNow: new Date().toISOString(), processTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone, driverTimezone, samples, definitions }, null, 2));
  if (driverTimezone !== "Z" || samples.some(function bad(row) { return row.session_timezone !== "+00:00" || Number(row.offset_seconds) !== 0 || Number(row.expected_database) !== 1; })) throw new Error("UTC_SESSION_DIAGNOSTIC_FAILED");
  if (definitions.some((definition) => !("bodyMatchesSource" in definition) || !definition.bodyMatchesSource || !definition.signatureMatchesSource)) throw new Error("UTC_ROUTINE_DIAGNOSTIC_FAILED");
}
try { await main(); } catch { console.error("UTC_DIAGNOSTIC_FAILED: revisar entorno/permisos sin publicar credenciales"); process.exitCode = 1; }
finally { await pool.end(); }
