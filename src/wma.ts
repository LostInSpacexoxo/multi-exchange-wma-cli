import { Decimal } from "decimal.js";

const Price = Decimal.clone({ precision: 40 });
export const defaultPeriod = 14;

export interface Candle {
  /** UTC opening time in milliseconds. */
  start: number;
  close: number;
}

/** Linear WMA of the last period closes, ordered oldest to newest. */
export function wma(closes: readonly number[], period = defaultPeriod): number {
  if (!Number.isSafeInteger(period) || period < 1) {
    throw new RangeError("period must be a positive integer");
  }
  if (closes.length < period) throw new RangeError(`need ${period} closes`);
  let total = new Price(0);
  for (let i = 1; i <= period; i++) {
    const close = closes[closes.length - period + i - 1];
    if (!Number.isFinite(close) || close <= 0)
      throw new RangeError("invalid close");
    total = total.plus(new Price(close).times(i));
  }
  return total.div((period * (period + 1)) / 2).toNumber();
}

export interface Measurement {
  close: number;
  wma: number;
  position: "above" | "below" | "equal";
}

export function evaluate(
  candles: Candle[],
  period: number,
  end: number,
  step: number,
): Measurement {
  const first = end - period * step;
  const byTime = new Map<number, number>();
  for (const { start, close } of candles) {
    if (start < first || start >= end || start % step !== 0) continue;
    if (byTime.has(start) && byTime.get(start) !== close) {
      throw new Error(`conflicting closes at ${new Date(start).toISOString()}`);
    }
    byTime.set(start, close);
  }
  // Walk exact bucket boundaries so an older bar can never conceal a gap.
  const closes: number[] = [];
  for (let start = first; start < end; start += step) {
    const close = byTime.get(start);
    if (close === undefined)
      throw new Error(
        `missing closed candle at ${new Date(start).toISOString()}`,
      );
    closes.push(close);
  }
  const average = wma(closes, period);
  const close = closes[period - 1];
  return {
    close,
    wma: average,
    position: close > average ? "above" : close < average ? "below" : "equal",
  };
}
