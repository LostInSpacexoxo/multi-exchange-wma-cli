import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

function run(script, ...args) {
  return spawnSync(
    process.execPath,
    ["--import", "./test/demo.js", script, ...args],
    {
      encoding: "utf8",
      env: { ...process.env, RUN_LIVE_TESTS: "0" },
    },
  );
}

test("CLI prints a table and supports JSON venue selection", () => {
  const table = run("dist/cli.js", "--period", "3");
  assert.equal(table.status, 0, table.stdout + table.stderr);
  assert.match(table.stdout, /coinbase\s+BTC-USD\s+13\s+12.33333333\s+above/);
  const json = run(
    "dist/cli.js",
    "--venues",
    "okx,coinbase",
    "--period",
    "3",
    "--json",
  );
  assert.equal(json.status, 0, json.stderr);
  const report = JSON.parse(json.stdout);
  assert.deepEqual(
    report.results.map((r) => r.venue),
    ["okx", "coinbase"],
  );
  assert.equal(report.candleEnd, "2026-01-01T04:00:00.000Z");
});

test("CLI reports invalid options and unavailable markets with distinct statuses", () => {
  const invalid = run("dist/cli.js", "--period", "0");
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /period/);
  const failed = run(
    "dist/cli.js",
    "--asset",
    "ETH",
    "--venues",
    "coinbase",
    "--json",
  );
  assert.equal(failed.status, 1);
  assert.match(JSON.parse(failed.stdout).results[0].error, /request failed/);
});

test("live runner skips without explicit opt-in", () => {
  const skipped = run("scripts/live.js");
  assert.equal(skipped.status, 0);
  assert.match(skipped.stdout, /SKIP/);
});
