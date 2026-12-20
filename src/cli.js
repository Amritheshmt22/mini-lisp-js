#!/usr/bin/env node
// REPL and script runner.

import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import { print, readAll, ReaderError } from "./reader.js";
import { evaluate, GLOBALS } from "./eval.js";
import { install } from "./builtins.js";

install();

/** Runs source, returning the last value. Prints nothing itself. */
export function runSource(source) {
  let result = null;
  for (const form of readAll(source)) result = evaluate(form, GLOBALS);
  return result;
}

function runFile(path) {
  const source = readFileSync(path, "utf8");
  try {
    runSource(source);
  } catch (err) {
    console.error(`error: ${err.message}`);
    process.exitCode = 1;
  }
}

function repl() {
  const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: "lisp> " });
  console.log("mini-lisp-js - type expressions, Ctrl-D to leave");
  rl.prompt();
  rl.on("line", (line) => {
    const text = line.trim();
    if (text === "") {
      rl.prompt();
      return;
    }
    try {
      console.log(print(runSource(text)));
    } catch (err) {
      if (err instanceof ReaderError) console.error(`reader error: ${err.message}`);
      else console.error(`error: ${err.message}`);
    }
    rl.prompt();
  });
  rl.on("close", () => {
    console.log();
    process.exit(0);
  });
}

const file = process.argv[2];
if (file !== undefined) runFile(file);
else repl();
