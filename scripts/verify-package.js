import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(".tmp");
mkdirSync(root, { recursive: true });
const dir = mkdtempSync(join(root, "package-"));
const run = (command, args, cwd = dir) =>
  execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, TMPDIR: dir },
  }).trim();

try {
  const [pack] = JSON.parse(
    run(
      "npm",
      ["pack", "--silent", "--json", "--pack-destination", dir],
      process.cwd(),
    ),
  );
  const files = pack.files.map((file) => file.path);
  const expected = ["package.json", "README.md", "LICENSE"];
  for (const name of ["cli", "index", "venues", "wma"]) {
    expected.push(`dist/${name}.js`, `dist/${name}.d.ts`);
  }
  assert.deepEqual(
    files.sort(),
    expected.sort(),
    "unexpected package contents",
  );

  const checks = [
    /\/(?:home|Users|workspace|root|private\/var|tmp)\//i,
    /[a-z]:\\(?:Users|Documents and Settings)\\/i,
    /-----BEGIN [\w ]*PRIVATE KEY-----/,
    /\b(?:gh[pousr]_|github_pat_|npm_|sk-|AKIA|ASIA)[\w-]{16,}/,
    /(?:api[_-]?(?:key|secret)|password|passphrase|secret|access[_-]?token|authorization|_authToken)["']?\s*[:=]\s*["']?[^\s"',}]{6,}/i,
    /https?:\/\/[^/\s]+:[^/\s]+@/i,
  ];
  for (const file of files) {
    const text = run("tar", ["-xOzf", pack.filename, `package/${file}`]);
    if (checks.some((pattern) => pattern.test(text))) {
      throw new Error(`Potential secret or private path in ${file}`);
    }
  }
  console.log(
    `PASS ${pack.filename} (${files.length} files) contents and sensitive data scan`,
  );

  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  run("npm", [
    "install",
    "--omit=dev",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    `./${pack.filename}`,
  ]);
  run("npm", ["ls", "--omit=dev", "--all"]);
  const bin = join(dir, "node_modules", ".bin", pack.name);
  assert.equal(run(bin, ["--version"]), pack.version);
  assert.match(run(bin, ["--help"]), /--period/);
  // Restrict module access to the install so parent dependencies cannot mask missing files.
  run(process.execPath, [
    "--permission",
    `--allow-fs-read=${dir}`,
    "--input-type=module",
    "-e",
    `
    import assert from "node:assert/strict";
    import { compare, venues, wma } from "multi-exchange-wma-cli";
    assert.equal(typeof compare,"function");
    assert.equal(venues.length,10);
    assert.equal(wma([1,2,5],3),20/6);
  `,
  ]);
  console.log("PASS isolated install, CLI and ESM import");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
