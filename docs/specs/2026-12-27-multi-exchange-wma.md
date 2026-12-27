# Multi-exchange WMA v0.1.0

## Goal

Ship an MIT-licensed ESM library and CLI to compare a closed candle's close
with its linearly weighted moving average on Gate.io, KuCoin, Coinbase,
Hyperliquid, Kraken, HTX, Binance, Bybit, OKX and Bitget.

## Decisions

- Call the ten typed Siebly REST clients directly, keyless, using only public
  candles. Keep SDK defaults for broker and referral parameters.
- Support BTC and ETH, with BTC, one hour and 14 periods as defaults.
  Identify the actual market and quote currency in results.
- Capture the time once before requests. Target the preceding UTC bucket
  on every venue. Require an unbroken window ending there. Never substitute
  stale candles, fill gaps or include an open or explicitly unfinished bar.
- Normalize timestamps and close fields, index by time and deduplicate.
  Weight the oldest close by 1 and the latest by the period. The first
  complete window is sufficient. There is no recursive seed.
- Expose typed ESM exports and table and JSON CLI output. Report failures
  per venue and return a nonzero exit code for incomplete comparisons.

## Acceptance criteria and tests

- Offline tests cover indicator math, warm-up, alignment, gaps, candle
  shapes, ordering, CLI behavior and failures through real SDK clients
  with mocked HTTP responses, including Coinbase.
- Run typecheck, lint, build and offline tests. Pack, inspect for secrets
  and private paths, install in isolation and smoke-test both entry points.
- Supply an opt-in public live check with PASS/FAIL per venue, gated on
  RUN_LIVE_TESTS=1. The standing prohibition on production API access
  precludes enabling it during this build.
- Document commands, reproducible output, data choices and SDK links.
