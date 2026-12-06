import type { QueryOptions } from "mysql2";
// Compatibility name: no local interpretation or query-specific typeCast remains.
// DATETIME instants are decoded by mysql2 timezone Z for all result sets.
export function businessDateTimeQuery(sql: string): QueryOptions { return { sql }; }
