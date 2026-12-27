import nock from "nock";

nock.disableNetConnect();
export const hour = 3600000;
export const end = Date.parse("2026-01-01T04:00:00Z");
export const now = end + hour / 2;
const start = end - 4 * hour;
const last = end - 1000;
// Newest first. The open and extra historical candles must have no weight.
function rows(format) {
  return [999, 13, 12, 11, 100].map((close, i) =>
    format(end - i * hour, String(close)),
  );
}

export function coinbaseMock() {
  nock("https://api.coinbase.com")
    .get("/api/v3/brokerage/market/products/BTC-USD/candles")
    .query({ start: start / 1000, end: last / 1000, granularity: "ONE_HOUR" })
    .reply(200, {
      candles: rows((t, c) => ({
        start: String(t / 1000),
        low: "1",
        high: "999",
        open: "7",
        close: c,
        volume: "27",
      })),
    });
}

export function mockAll() {
  const tuples = rows((t, c) => [String(t), "7", "999", "1", c, "27", "30"]);
  nock("https://api.gateio.ws")
    .get("/api/v4/spot/candlesticks")
    .query({ currency_pair: "BTC_USDT", interval: "1h", limit: 5 })
    .reply(
      200,
      rows((t, c) => [
        String(t / 1000),
        "27",
        c,
        "999",
        "1",
        "7",
        "30",
        "true",
      ]),
    );
  nock("https://api.kucoin.com")
    .get("/api/v1/market/candles")
    .query({
      symbol: "BTC-USDT",
      type: "1hour",
      startAt: start / 1000,
      endAt: last / 1000,
    })
    .reply(200, {
      code: "200000",
      data: rows((t, c) => [String(t / 1000), "7", c, "999", "1", "27", "30"]),
    });
  coinbaseMock();
  nock("https://api.hyperliquid.xyz")
    .post("/info", { type: "allPerpMetas" })
    .reply(200, [{ universe: [{ name: "BTC", szDecimals: 5 }] }])
    .post("/info", { type: "spotMeta" })
    .reply(200, { tokens: [], universe: [] })
    .post("/info", { type: "perpDexs" })
    .reply(200, [null])
    .post("/info", {
      type: "candleSnapshot",
      req: { coin: "BTC", interval: "1h", startTime: start, endTime: end - 1 },
    })
    .reply(
      200,
      rows((t, c) => ({
        t,
        T: t + hour - 1,
        s: "BTC",
        i: "1h",
        o: "7",
        h: "999",
        l: "1",
        c,
        v: "27",
        n: 1,
      })),
    );
  nock("https://api.kraken.com")
    .get("/0/public/OHLC")
    .query({ pair: "XBTUSD", interval: 60, since: start / 1000 })
    .reply(200, {
      error: [],
      result: {
        last: end / 1000,
        XXBTZUSD: rows((t, c) => [
          t / 1000,
          "7",
          "999",
          "1",
          c,
          "9",
          "27",
          3,
        ]).reverse(),
      },
    });
  nock("https://api-aws.huobi.pro")
    .get("/market/history/kline")
    .query({ symbol: "btcusdt", period: "60min", size: 5 })
    .reply(200, {
      status: "ok",
      data: rows((t, c) => ({
        id: t / 1000,
        open: 7,
        close: Number(c),
        low: 1,
        high: 999,
        amount: 2,
        vol: 27,
        count: 1,
      })),
    });
  nock("https://api.binance.com")
    .get("/api/v3/klines")
    .query({ symbol: "BTCUSDT", interval: "1h", limit: 5 })
    .reply(
      200,
      tuples
        .map((row) => [
          Number(row[0]),
          ...row.slice(1, 6),
          Number(row[0]) + hour - 1,
          "30",
          1,
          "2",
          "3",
          "0",
        ])
        .reverse(),
    );
  nock("https://api.bybit.com")
    .get("/v5/market/kline")
    .query({ category: "spot", symbol: "BTCUSDT", interval: "60", limit: 5 })
    .reply(200, {
      retCode: 0,
      retMsg: "OK",
      result: { category: "spot", symbol: "BTCUSDT", list: tuples },
    });
  nock("https://www.okx.com")
    .get("/api/v5/market/candles")
    .query({ instId: "BTC-USDT", bar: "1H", limit: 5 })
    .reply(200, {
      code: "0",
      msg: "",
      data: tuples.map((row) => [...row, "30", "1"]),
    });
  nock("https://api.bitget.com")
    .get("/api/v3/market/candles")
    .query({ category: "SPOT", symbol: "BTCUSDT", interval: "1H", limit: 5 })
    .reply(200, { code: "00000", msg: "success", data: tuples });
}
