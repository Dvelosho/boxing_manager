import { writeFileSync } from "node:fs";

export type CsvRow = {
  style1: string;
  style2: string;
  wins1: number;
  wins2: number;
  avgRound: number;
  avgActions: number;
  avgPrecision: number;
  avgDamage: number;
};

const COLUMNS: (keyof CsvRow)[] = [
  "style1",
  "style2",
  "wins1",
  "wins2",
  "avgRound",
  "avgActions",
  "avgPrecision",
  "avgDamage",
];

function fmt(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(4);
}

export function rowsToCsv(rows: CsvRow[]): string {
  const header = COLUMNS.join(",");
  const body = rows
    .map((row) =>
      COLUMNS.map((c) => {
        const v = row[c];
        return typeof v === "number" ? fmt(v) : String(v);
      }).join(","),
    )
    .join("\n");
  return `${header}\n${body}\n`;
}

export function writeCsv(path: string, rows: CsvRow[]): void {
  writeFileSync(path, rowsToCsv(rows), "utf8");
}
