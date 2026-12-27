import assert from "node:assert/strict";
import test from "node:test";
import { evaluate, wma } from "../dist/wma.js";

test("linear weights grow towards the newest close and roll off older data", () => {
  assert.equal(wma([400, 1, 2, 5], 3), 20 / 6);
  assert.equal(wma([5], 1), 5);
  assert.equal(wma(Array(14).fill(0.1)), 0.1);
  assert.throws(() => wma(Array(13).fill(1)), /14/);
  for (const period of [0, -3, 1.5, NaN]) {
    assert.throws(() => wma([1], period), /period/);
  }
  for (const close of [NaN, Infinity, 0, -1]) {
    assert.throws(() => wma([close], 1), /close/);
  }
});

const candle = (minute, close) => ({ start: minute * 60000, close });
const compare = (...bars) => evaluate(bars, 3, 240000, 60000);

test("only complete buckets before the boundary contribute, irrespective of order", () => {
  assert.deepEqual(
    compare(
      candle(4, 99),
      candle(3, 1),
      candle(1, 3),
      candle(2, 2),
      candle(1, 3),
    ),
    {
      close: 1,
      wma: 10 / 6,
      position: "below",
    },
  );
  assert.equal(
    compare(candle(1, 1), candle(2, 1), candle(3, 1)).position,
    "equal",
  );
});

test("reject holes, misalignment, stale history and ambiguous duplicates", () => {
  const oldest = candle(1, 1);
  const mid = candle(2, 2);
  const last = candle(3, 3);
  assert.throws(() => compare(candle(0, 0.5), oldest, mid), /missing.*00:03/);
  assert.throws(() => compare(oldest, candle(2.5, 2), last), /missing.*00:02/);
  assert.throws(() => compare(oldest, mid, last, candle(3, 4)), /conflicting/);
  assert.throws(() => compare(mid, last), /missing.*00:01/);
});
