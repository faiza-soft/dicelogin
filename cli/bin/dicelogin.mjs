#!/usr/bin/env node
import { main } from "../src/main.mjs";

process.exitCode = await main(process.argv.slice(2), {
  env: process.env,
  out: (s) => process.stdout.write(s + "\n"),
  err: (s) => process.stderr.write(s + "\n"),
  stdin: process.stdin,
});
