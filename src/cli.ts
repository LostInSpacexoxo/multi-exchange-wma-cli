#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  type Asset,
  type Interval,
  type Venue,
  type Report,
  compare,
  venues,
} from "./index.js";

const help = `Usage: multi-exchange-wma-cli [options]

Compare the last closed UTC candle with its linear weighted moving average.

  --asset BTC|ETH              Base asset (default BTC)
  --interval 1m|5m|15m|1h     Candle duration (default 1h)
  --period N                   Number of closes, 1 to 200 (default 14)
  --venues NAME,NAME           Comma-separated subset (default all)
  --json                       Print a JSON report
  -h, --help                   Show this help
  -v, --version                Show the version

Venues: ${venues.join(", ")}`;

function table(report: Report) {
  const { asset, interval, period, candleStart, candleEnd, results } = report;
  console.log(
    `${asset}  ${interval}  WMA(${period})  ${candleStart} to ${candleEnd}`,
  );
  const format = (n: number) => String(Number(n.toFixed(8)));
  const rows = [
    ["Venue", "Market", "Close", "WMA", "Position"],
    ...results.map((r) => [
      r.venue,
      r.market,
      ...("error" in r
        ? ["-", "-", `ERROR ${r.error}`]
        : [format(r.close), format(r.wma), r.position]),
    ]),
  ];
  const widths = rows[0].map((_, i) =>
    Math.max(...rows.map((row) => row[i].length)),
  );
  for (const row of rows) {
    console.log(
      row
        .map((s, i) => s.padEnd(widths[i]))
        .join("  ")
        .trimEnd(),
    );
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      asset: { type: "string" },
      interval: { type: "string" },
      period: { type: "string" },
      venues: { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  if (values.help) return console.log(help);
  if (values.version) {
    const pkg = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    );
    return console.log(pkg.version);
  }
  const report = await compare({
    asset: values.asset?.toUpperCase() as Asset | undefined,
    interval: values.interval as Interval | undefined,
    period: values.period === undefined ? undefined : Number(values.period),
    venues: values.venues
      ?.split(",")
      .map((v) => v.trim().toLowerCase() as Venue),
  });
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else table(report);
  if (report.results.some((r) => "error" in r)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 2;
});
