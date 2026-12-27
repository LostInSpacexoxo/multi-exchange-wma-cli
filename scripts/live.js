if (process.env.RUN_LIVE_TESTS !== "1") {
  console.log("SKIP live reads require RUN_LIVE_TESTS=1");
} else {
  const { compare } = await import("../dist/index.js");
  const { candleStart, results } = await compare();
  for (const result of results) {
    const { venue, market } = result;
    if ("error" in result) {
      console.log(`FAIL ${venue} ${market} ${candleStart} ${result.error}`);
      process.exitCode = 1;
    } else {
      console.log(
        `PASS ${venue} ${market} ${candleStart} close=${result.close} wma=${result.wma} ${result.position}`,
      );
    }
  }
}
