# multi-exchange-wma-cli

Compare the latest closed candle with a linearly weighted moving average (WMA)
on ten exchanges. Version 0.1.0 provides a command-line tool and a typed ESM
library. Both read public market data without credentials. There are no orders
or account operations.

## Install and run

Use Node.js 22.20.0 or newer and npm. From the repository root, install the
locked dependencies, build and run the CLI.

```sh
npm ci
npm run build
node dist/cli.js --help
node dist/cli.js
node dist/cli.js --asset ETH --interval 5m --period 20 --venues coinbase,kraken --json
```

The last two commands read live public markets. To install the built package
in a separate local project, run these commands from the repository root in
a POSIX shell.

```sh
npm pack
mkdir -p .tmp/example
cd .tmp/example
npm init -y
npm install ../../multi-exchange-wma-cli-0.1.0.tgz
npx --no-install multi-exchange-wma-cli --period 14
```

| Option | Default | Accepted values |
| --- | --- | --- |
| `--asset` | `BTC` | `BTC`, `ETH` |
| `--interval` | `1h` | `1m`, `5m`, `15m`, `1h` |
| `--period` | `14` | Integer from 1 to 200 |
| `--venues` | All ten | Comma-separated venue IDs from the SDK table |
| `--json` | Off | Emit the full report as JSON |

Use `--help` or `--version` without network access. The CLI exits with 0 for
success, 1 if any venue failed, and 2 for invalid arguments. Successful rows
remain available when another venue fails. The table rounds prices to eight
decimal places. JSON retains the underlying numbers.

## Install from GitHub

```sh
git clone https://github.com/LostInSpacexoxo/multi-exchange-wma-cli.git
cd multi-exchange-wma-cli
npm ci
npm run build
node dist/cli.js --period 14
```

## Real live output

Captured on 2026-12-30 with `node dist/cli.js` (BTC, 1h, WMA(14), public data, no keys):

```text
BTC  1h  WMA(14)  2026-12-30T15:00:00.000Z to 2026-12-30T16:00:00.000Z
Venue        Market        Close     WMA             Position
gateio       BTC-USDT      48890.4   48753.25047619  above
kucoin       BTC-USDT      48851.5   48706.77619048  above
coinbase     BTC-USD       48833.61  48703.47352381  above
hyperliquid  BTC-USD-PERP  48876     48739.77142857  above
kraken       BTC-USD       48835.1   48703.63904762  above
htx          BTC-USDT      48863.24  48718.4112381   above
binance      BTC-USDT      48891.74  48754.04638095  above
bybit        BTC-USDT      48890.3   48754.24857143  above
okx          BTC-USDT      48891     48752.53619048  above
bitget       BTC-USDT      48895.81  48754.69019048  above
```

## Reproduce a comparison offline

From the repository root after building, run the CLI with a fixed clock and
synthetic HTTP responses. The real SDKs handle the requests and responses.
This is captured CLI output from the offline run. The prices are fixture data.

```sh
node --import ./test/demo.js dist/cli.js --period 3
```

```text
BTC  1h  WMA(3)  2026-01-01T03:00:00.000Z to 2026-01-01T04:00:00.000Z
Venue        Market        Close  WMA          Position
gateio       BTC-USDT      13     12.33333333  above
kucoin       BTC-USDT      13     12.33333333  above
coinbase     BTC-USD       13     12.33333333  above
hyperliquid  BTC-USD-PERP  13     12.33333333  above
kraken       BTC-USD       13     12.33333333  above
htx          BTC-USDT      13     12.33333333  above
binance      BTC-USDT      13     12.33333333  above
bybit        BTC-USDT      13     12.33333333  above
okx          BTC-USDT      13     12.33333333  above
bitget       BTC-USDT      13     12.33333333  above
```

## Calculation and candle selection

Each comparison reads the clock once and rounds down to the UTC interval
boundary. At 04:30 UTC on the hourly interval, the target opens at 03:00
and ends at 04:00. The end is exclusive. All venues use this same window.
Keep the local clock synchronized.

The adapters convert opening timestamps to milliseconds and extract each
venue's close field. Coinbase uses Advanced Trade public candles with
Unix-second `start` values. Rows are indexed by opening time and read oldest
first, even when the response arrives newest first. The current bucket,
off-grid timestamps and bars marked unfinished are excluded. Identical
duplicates count once. Conflicting closes produce a venue error.

For a period of N, the oldest close has weight 1 and the latest has weight N.
Divide the weighted sum by N(N+1)/2. For closes 11, 12 and 13, the WMA is
(11 + 24 + 39) / 6 = 12.33333333… and the latest close is above it.
A full window of N consecutive closed buckets is the entire warm-up. No
recursive seed is needed. A missing bucket, including a delayed final candle,
produces a venue error. There is no interpolation, forward filling or fallback
to an earlier window.

Each venue's position (`above`, `below` or `equal`) compares its close with
its own WMA before display rounding. Coinbase and Kraken use USD spot pairs.
Hyperliquid uses the USD-priced perpetual. The other venues use USDT spot
pairs. Quotes are shown without currency conversion.

## ESM library

Run this example in the project where the package was installed, or in this
repository after building. The first call is local. The second reads public
markets and returns the shared `candleStart` and `candleEnd` in UTC along
with a result or error for each requested venue.

```js
import { compare, wma } from "multi-exchange-wma-cli";

console.log(wma([11, 12, 13], 3)); // 12.333333333333334
const report = await compare({
  asset: "BTC",
  interval: "1h",
  period: 14,
  venues: ["coinbase", "kraken"],
});
console.log(report.candleStart, report.results);
```

`wma(closes, period = 14)` uses the last N positive finite numbers of an
oldest-first array. It throws for invalid periods or insufficient history.
`compare()` uses the CLI defaults and rejects invalid options. The package
also exports `venues` and TypeScript types including `Options`, `Report` and
`Result`.

## SDKs

This project uses the Siebly SDKs because their typed REST clients make
venue-specific request parameters easy to check. The SDKs handle request
serialization and signing for methods that require it. These public candle
reads need no keys. Broker and referral settings retain their SDK defaults.

| Venue ID | npm | GitHub |
| --- | --- | --- |
| gateio | [gateio-api](https://www.npmjs.com/package/gateio-api) | [source](https://github.com/sieblyio/gateio-api) |
| kucoin | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [source](https://github.com/sieblyio/kucoin-api) |
| coinbase | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [source](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [source](https://github.com/sieblyio/hyperliquid-api) |
| kraken | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [source](https://github.com/sieblyio/kraken-api) |
| htx | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [source](https://github.com/sieblyio/htx-api) |
| binance | [binance](https://www.npmjs.com/package/binance) | [source](https://github.com/sieblyio/binance) |
| bybit | [bybit-api](https://www.npmjs.com/package/bybit-api) | [source](https://github.com/sieblyio/bybit-api) |
| okx | [okx-api](https://www.npmjs.com/package/okx-api) | [source](https://github.com/sieblyio/okx-api) |
| bitget | [bitget-api](https://www.npmjs.com/package/bitget-api) | [source](https://github.com/sieblyio/bitget-api) |

## Verification

Run the following from the repository root.

```sh
npm run typecheck
npm run lint
npm run build
npm test
npm run verify:package
npm run test:live
```

Offline tests block external connections and intercept HTTP below the SDKs.
Package verification uses npm and tar to inspect the archive, scan for private
paths and common secret formats, and test the CLI and ESM library in a fresh
install. It needs registry access or a populated npm cache.

The live check skips by default. Where production public reads are authorized,
the following command checks all ten venues, prints PASS or FAIL for each
one, and exits nonzero if any check fails.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

## License

[MIT](LICENSE)
