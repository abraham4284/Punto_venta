import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";
import ts from "typescript";

const file = new URL("../src/helpers/businessDate.ts", import.meta.url);
const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const moduleUrl = "data:text/javascript;base64," + Buffer.from(outputText).toString("base64");
const { formatBusinessDate, currentBusinessYear, currentBusinessCalendar, currentBusinessDate, businessLocalInputToIso, normalizeBusinessSchedule, formatCivilDate, formatBusinessDateOnly } = await import(moduleUrl);

for (const [instant, display] of [
  ["2026-11-25T02:59:00Z", "24/11/2026, 23:59"],
  ["2026-11-25T03:00:00Z", "25/11/2026, 00:00"],
  ["2026-11-25T03:30:00Z", "25/11/2026, 00:30"],
  ["2026-11-25T23:59:00Z", "25/11/2026, 20:59"],
  ["2026-11-26T00:00:00Z", "25/11/2026, 21:00"],
  ["2026-11-26T02:59:00Z", "25/11/2026, 23:59"],
  ["2026-11-26T03:00:00Z", "26/11/2026, 00:00"],
]) {
  test(`displays Argentine business time for ${instant}`, () => {
    assert.equal(formatBusinessDate(instant), display);
    assert.equal(formatBusinessDate(new Date(instant)), display);
  });
}
test("defaults the commercial year at the UTC year boundary", () => {
  assert.equal(currentBusinessYear(new Date("2027-01-01T02:30:00Z")), 2026);
  assert.equal(currentBusinessYear(new Date("2027-01-01T03:00:00Z")), 2027);
  assert.deepEqual(currentBusinessCalendar(new Date("2027-01-01T02:30:00Z")), { year: 2026, month: 12 });
});
for (const tz of ["UTC", "America/Argentina/Tucuman", "Asia/Tokyo"]) {
  test(`display is independent of process/browser timezone ${tz}`, () => {
    const code = `const h=await import(${JSON.stringify(moduleUrl)}); process.stdout.write(h.formatBusinessDate("2026-11-25T03:30:00Z"));`;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
      env: { ...process.env, TZ: tz }, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "25/11/2026, 00:30");
  });
}

for (const [instant, day] of [["2026-12-05T00:07:52Z", "2026-12-04"], ["2026-12-05T01:12:38Z", "2026-12-04"], ["2026-12-05T15:38:24Z", "2026-12-05"]]) {
 test(`reported UTC fixture ${instant} belongs to ${day}`, () => assert.equal(currentBusinessDate(new Date(instant)), day));
}
test("civil dates remain calendars, not instants", () => {
 assert.equal(formatCivilDate("2026-12-05"), "05/12/2026"); assert.equal(formatCivilDate("2026-02-30"), "—");
 assert.equal(formatBusinessDate("2026-12-05"), "—"); assert.equal(formatBusinessDateOnly("2026-12-05T01:12:38Z"), "04/12/2026");
});
test("schedule conversion uses business zone instead of browser zone", () => {
 assert.equal(businessLocalInputToIso("2026-12-04T21:15"), "2026-12-05T00:15:00.000Z");
 assert.equal(normalizeBusinessSchedule("2026-12-05T00:15:00Z"), "2026-12-05T00:15:00Z");
 for(const value of ["2026-02-30T12:00", "2026-12-04T25:00", "bad"]){assert.throws(()=>businessLocalInputToIso(value)); assert.equal(normalizeBusinessSchedule(value),value);}
});
for(const tz of ["UTC","America/Argentina/Tucuman","Asia/Tokyo"]){
 test(`calendar and datetime-local conversion remain stable under ${tz}`,()=>{
  const code=`const h=await import(${JSON.stringify(moduleUrl)}); process.stdout.write(JSON.stringify([h.currentBusinessDate(new Date("2026-12-05T00:15:00Z")),h.businessLocalInputToIso("2026-12-04T21:15"),h.formatCivilDate("2026-12-05")]));`;
  const result=spawnSync(process.execPath,["--input-type=module","-e",code],{env:{...process.env,TZ:tz},encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),["2026-12-04","2026-12-05T00:15:00.000Z","05/12/2026"]);
 });
}
