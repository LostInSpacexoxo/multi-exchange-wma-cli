import { SpotClient as Htx } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { SpotClient as Kraken } from "@siebly/kraken-api";
import { MainClient as Binance } from "binance";
import { RestClientV3 as Bitget } from "bitget-api";
import { RestClientV5 as Bybit } from "bybit-api";
import { CBAdvancedTradeClient as Coinbase } from "coinbase-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as Kucoin } from "kucoin-api";
import { RestClient as Okx } from "okx-api";
import type { Candle } from "./wma.js";

export const venues = [
  "gateio",
  "kucoin",
  "coinbase",
  "hyperliquid",
  "kraken",
  "htx",
  "binance",
  "bybit",
  "okx",
  "bitget",
] as const;
export type Venue = (typeof venues)[number];
export type Asset = "BTC" | "ETH";
export const intervals = {
  "1m": { minutes: 1, coinbase: "ONE_MINUTE", kucoin: "1min", bybit: "1" },
  "5m": { minutes: 5, coinbase: "FIVE_MINUTE", kucoin: "5min", bybit: "5" },
  "15m": {
    minutes: 15,
    coinbase: "FIFTEEN_MINUTE",
    kucoin: "15min",
    bybit: "15",
  },
  "1h": { minutes: 60, coinbase: "ONE_HOUR", kucoin: "1hour", bybit: "60" },
} as const;
export type Interval = keyof typeof intervals;

const network = { timeout: 15000 };

function bar(
  time: string | number,
  value: string | number,
  multiplier = 1,
): Candle {
  return { start: Number(time) * multiplier, close: Number(value) };
}

export function market(venue: Venue, asset: Asset): string {
  if (venue === "hyperliquid") return `${asset}-USD-PERP`;
  if (venue === "coinbase" || venue === "kraken") return `${asset}-USD`;
  return `${asset}-USDT`;
}

export async function fetchCandles(
  venue: Venue,
  asset: Asset,
  interval: Interval,
  period: number,
  end: number,
): Promise<Candle[]> {
  const scale = intervals[interval];
  // Allow for a partially open bar and an exclusive start bound.
  const limit = period + 2;
  const start = end - (period + 1) * scale.minutes * 60000;
  const symbol = `${asset}USDT`;
  const pair = `${asset}-USDT`;
  const upperHour = interval === "1h" ? "1H" : interval;
  switch (venue) {
    case "gateio": {
      const rows = await new Gate({}, network).getSpotCandles({
        currency_pair: `${asset}_USDT`,
        interval,
        limit,
      });
      return rows
        .filter((r) => !["false", "0"].includes(String(r[7])))
        .map((r) => bar(r[0], r[2], 1000));
    }
    case "kucoin": {
      const { data } = await new Kucoin({}, network).getKlines({
        symbol: pair,
        type: scale.kucoin,
        startAt: start / 1000,
        endAt: end / 1000 - 1,
      });
      return data.map((r) => bar(r[0], r[2], 1000));
    }
    case "coinbase": {
      const { candles } = await new Coinbase(
        {},
        network,
      ).getPublicProductCandles({
        product_id: `${asset}-USD`,
        granularity: scale.coinbase,
        start: String(start / 1000),
        end: String(end / 1000 - 1),
      });
      return candles.map((r) => bar(r.start, r.close, 1000));
    }
    case "hyperliquid": {
      const rows = await new Hyperliquid({}, network).getCandles({
        coin: asset,
        interval,
        startTime: start,
        endTime: end - 1,
      });
      return rows.map((r) => bar(r.t, r.c));
    }
    case "kraken": {
      const { result } = await new Kraken({}, network).getCandles({
        pair: asset === "BTC" ? "XBTUSD" : "ETHUSD",
        interval: scale.minutes,
        since: start / 1000,
      });
      // The response uses Kraken's canonical pair name plus a numeric 'last' cursor.
      const rows = Object.values(result).find(Array.isArray);
      if (!rows) throw new Error("Missing Kraken series");
      return rows.map((r) => bar(r[0], r[4], 1000));
    }
    case "htx": {
      const { data } = await new Htx({}, network).getKlines({
        symbol: symbol.toLowerCase(),
        period: `${scale.minutes}min`,
        size: limit,
      });
      return data.map((r) => bar(r.id, r.close, 1000));
    }
    case "binance": {
      const rows = await new Binance(
        { disableTimeSync: true },
        network,
      ).getKlines({ symbol, interval, limit });
      return rows.map((r) => bar(r[0], r[4]));
    }
    case "bybit": {
      const { result } = await new Bybit({}, network).getKline({
        category: "spot",
        symbol,
        interval: scale.bybit,
        limit,
      });
      return result.list.map((r) => bar(r[0], r[4]));
    }
    case "okx": {
      const rows = await new Okx({}, network).getCandles({
        instId: pair,
        bar: upperHour,
        limit: String(limit),
      });
      return rows
        .filter((r) => String(r[8]) === "1")
        .map((r) => bar(r[0], r[4]));
    }
    case "bitget": {
      const { data } = await new Bitget({}, network).getCandles({
        category: "SPOT",
        symbol,
        interval: upperHour,
        limit: String(limit),
      });
      return data.map((r) => bar(r[0], r[4]));
    }
  }
}
