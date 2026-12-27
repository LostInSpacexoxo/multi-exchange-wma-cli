import {
  type Asset,
  type Interval,
  type Venue,
  fetchCandles,
  intervals,
  market,
  venues,
} from "./venues.js";
import {
  type Candle,
  type Measurement,
  defaultPeriod,
  evaluate,
} from "./wma.js";
export { type Asset, type Interval, type Venue, venues };
export { type Measurement, wma } from "./wma.js";

export interface Options {
  asset?: Asset;
  interval?: Interval;
  period?: number;
  venues?: readonly Venue[];
}

export type Result = { venue: Venue; market: string } & (
  | Measurement
  | { error: string }
);

export interface Report {
  asset: Asset;
  interval: Interval;
  period: number;
  candleStart: string;
  candleEnd: string;
  results: Result[];
}

/** Take a single UTC snapshot before starting any public market requests. */
export async function compare({
  asset = "BTC",
  interval = "1h",
  period = defaultPeriod,
  venues: selected = venues,
}: Options = {}): Promise<Report> {
  if (asset !== "BTC" && asset !== "ETH")
    throw new RangeError("asset must be BTC or ETH");
  if (!Object.hasOwn(intervals, interval))
    throw new RangeError("interval must be 1m, 5m, 15m or 1h");
  if (!Number.isInteger(period) || period < 1 || period > 200)
    throw new RangeError("period must be an integer from 1 to 200");
  if (
    !Array.isArray(selected) ||
    !selected.length ||
    selected.some((v) => !venues.includes(v)) ||
    new Set(selected).size !== selected.length
  ) {
    throw new RangeError("select one or more distinct supported venues");
  }
  const step = intervals[interval].minutes * 60000;
  const end = Math.floor(Date.now() / step) * step;
  const results = await Promise.all(
    selected.map(async (venue: Venue): Promise<Result> => {
      const base = { venue, market: market(venue, asset) };
      let bars: Candle[];
      try {
        bars = await fetchCandles(venue, asset, interval, period, end);
      } catch (e) {
        // Avoid exposing request objects, headers or untrusted server messages.
        const code = (e as { code?: unknown })?.code;
        const detail =
          typeof code === "number" ||
          (typeof code === "string" && /^(?:E[A-Z_]{2,25}|\d{3,6})$/.test(code))
            ? ` (${code})`
            : "";
        return { ...base, error: `public candle request failed${detail}` };
      }
      try {
        return { ...base, ...evaluate(bars, period, end, step) };
      } catch (e) {
        return {
          ...base,
          error: e instanceof Error ? e.message : "invalid candles",
        };
      }
    }),
  );
  return {
    asset,
    interval,
    period,
    candleStart: new Date(end - step).toISOString(),
    candleEnd: new Date(end).toISOString(),
    results,
  };
}
