import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import nock from "nock";
import { compare, venues } from "../dist/index.js";
import { coinbaseMock, mockAll, now } from "./fixtures.js";

afterEach(() => {
  const pending = nock.pendingMocks();
  nock.cleanAll();
  assert.deepEqual(pending, []);
});

test("all ten SDKs request the expected markets and normalize the same UTC window", async (t) => {
  t.mock.method(Date, "now", () => now);
  mockAll();
  const report = await compare({ period: 3 });
  assert.equal(report.candleStart, "2026-01-01T03:00:00.000Z");
  assert.equal(report.results.length, 10);
  assert.deepEqual(
    report.results.map((r) => r.venue),
    venues,
  );
  for (const result of report.results) {
    assert.equal(result.close, 13, JSON.stringify(result));
    assert.equal(result.wma, 74 / 6);
    assert.equal(result.position, "above");
  }
});

test("a stale venue cannot move the shared snapshot back a bucket", async (t) => {
  t.mock.method(Date, "now", () => now);
  coinbaseMock();
  nock("https://api.kucoin.com")
    .get("/api/v1/market/candles")
    .query(true)
    .reply(200, {
      code: "200000",
      data: [0, 1, 2].map((i) => [String(1767225600 + i * 3600), "5", "10"]),
    });
  const { results } = await compare({
    period: 3,
    venues: ["coinbase", "kucoin"],
  });
  assert.equal(results[0].close, 13);
  assert.match(results[1].error, /missing.*03:00/);
});

test("reject explicitly unfinished bars even if the opening time matches", async (t) => {
  t.mock.method(Date, "now", () => now);
  const target = Date.parse("2026-01-01T03:00:00Z");
  nock("https://api.gateio.ws")
    .get("/api/v4/spot/candlesticks")
    .query(true)
    .reply(200, [
      [String(target / 1000), "7", "11", "12", "1", "6", "9", "false"],
    ]);
  nock("https://www.okx.com")
    .get("/api/v5/market/candles")
    .query(true)
    .reply(200, {
      code: "0",
      msg: "",
      data: [[String(target), "6", "12", "1", "11", "7", "9", "10", "0"]],
    });
  const { results } = await compare({ period: 1, venues: ["okx", "gateio"] });
  for (const result of results) assert.match(result.error, /missing.*03:00/);
});

test("invalid inputs fail before requests", async () => {
  for (const options of [
    { period: 201 },
    { period: 0 },
    { period: 1.2 },
    { interval: "3s" },
    { asset: "bad" },
    { venues: [] },
    { venues: ["invalid"] },
  ]) {
    await assert.rejects(compare(options), RangeError);
  }
});

test("Coinbase uses epoch seconds and a bounded range for ETH at a five minute boundary", async (t) => {
  const end = Date.parse("2026-01-01T04:05:00Z");
  t.mock.method(Date, "now", () => end);
  nock("https://api.coinbase.com")
    .get("/api/v3/brokerage/market/products/ETH-USD/candles")
    .query({
      start: end / 1000 - 900,
      end: end / 1000 - 1,
      granularity: "FIVE_MINUTE",
    })
    .reply(200, {
      candles: [
        { start: String(end / 1000), close: "3000" },
        { start: String(end / 1000 - 300), close: "2400" },
        { start: String(end / 1000 - 600), close: "2700" },
      ],
    });
  const report = await compare({
    asset: "ETH",
    interval: "5m",
    period: 2,
    venues: ["coinbase"],
  });
  assert.equal(report.candleStart, "2026-01-01T04:00:00.000Z");
  assert.deepEqual(report.results[0], {
    venue: "coinbase",
    market: "ETH-USD",
    close: 2400,
    wma: 2500,
    position: "below",
  });
});

test("a failed request leaves other results usable and omits the HTTP body", async (t) => {
  t.mock.method(Date, "now", () => now);
  coinbaseMock();
  nock("https://api.binance.com")
    .get("/api/v3/klines")
    .query(true)
    .reply(429, { msg: "untrusted text" });
  const { results } = await compare({
    period: 3,
    venues: ["binance", "coinbase"],
  });
  assert.match(results[0].error, /request failed/);
  assert.doesNotMatch(JSON.stringify(results), /untrusted text/);
  assert.equal(results[1].close, 13);
});

test("the default Coinbase window stays fixed when a request crosses the hour", async (t) => {
  const boundary = Date.parse("2026-01-01T04:00:00Z");
  let clock = boundary - 1;
  t.mock.method(Date, "now", () => clock);
  const end = boundary / 1000 - 3600;
  nock("https://api.coinbase.com")
    .get("/api/v3/brokerage/market/products/BTC-USD/candles")
    .query({ start: end - 15 * 3600, end: end - 1, granularity: "ONE_HOUR" })
    .reply(200, () => {
      clock = boundary + 1;
      return {
        candles: Array.from({ length: 15 }, (_, i) => ({
          start: String(end - i * 3600),
          close: String(15 - i),
        })),
      };
    });
  const report = await compare({ venues: ["coinbase"] });
  assert.equal(report.period, 14);
  assert.equal(report.candleEnd, "2026-01-01T03:00:00.000Z");
  assert.equal(report.results[0].close, 14);
  assert.equal(report.results[0].wma, 1015 / 105);
});
