// The builtins: everything that is not a special form.
//
// Each one is a plain JavaScript function, which is why calling a builtin in
// the evaluator is just `fn(...args)` and needs no special case. The few that
// take a function argument call back into the evaluator through `apply`.

import { print, symbol, symbolName } from "./reader.js";
import { GLOBALS, evaluate, isTruthy } from "./eval.js";

function checkNumbers(name, args) {
  for (const a of args) {
    if (typeof a !== "number") throw new Error(`${name} expects numbers, got ${print(a)}`);
  }
}

function checkList(name, value) {
  if (!Array.isArray(value)) throw new Error(`${name} expects a list, got ${print(value)}`);
  return value;
}

/** Calls a Lisp value with arguments: a builtin directly, a closure through eval. */
export function apply(fn, args) {
  if (typeof fn === "function") return fn(...args);
  if (fn && fn.kind === "closure") {
    if (args.length !== fn.params.length) {
      throw new Error(`${fn.name ?? "fn"} expects ${fn.params.length} argument(s), got ${args.length}`);
    }
    const frame = fn.env.extend(fn.params, args);
    let result = null;
    for (const form of fn.body) result = evaluate(form, frame);
    return result;
  }
  throw new Error(`not a function: ${print(fn)}`);
}

export function install(env = GLOBALS) {
  const def = (name, fn) => env.define(symbol(name), fn);

  // --- numbers ---
  def("+", (...args) => {
    checkNumbers("+", args);
    return args.reduce((a, b) => a + b, 0);
  });
  def("-", (...args) => {
    checkNumbers("-", args);
    if (args.length === 1) return -args[0];
    return args.reduce((a, b) => a - b);
  });
  def("*", (...args) => {
    checkNumbers("*", args);
    return args.reduce((a, b) => a * b, 1);
  });
  def("/", (...args) => {
    checkNumbers("/", args);
    if (args.length === 1) return 1 / args[0];
    return args.reduce((a, b) => a / b);
  });
  def("mod", (a, b) => {
    checkNumbers("mod", [a, b]);
    return a % b;
  });
  def("inc", (a) => {
    checkNumbers("inc", [a]);
    return a + 1;
  });
  def("dec", (a) => {
    checkNumbers("dec", [a]);
    return a - 1;
  });

  // --- comparison ---
  // = compares printed forms, so it works on numbers, strings and lists with
  // one implementation instead of three.
  def("=", (a, b) => print(a) === print(b));
  def("<", (a, b) => {
    checkNumbers("<", [a, b]);
    return a < b;
  });
  def(">", (a, b) => {
    checkNumbers(">", [a, b]);
    return a > b;
  });
  def("<=", (a, b) => {
    checkNumbers("<=", [a, b]);
    return a <= b;
  });
  def(">=", (a, b) => {
    checkNumbers(">=", [a, b]);
    return a >= b;
  });

  // --- lists ---
  def("list", (...args) => args);
  def("first", (l) => {
    const list = checkList("first", l);
    return list.length === 0 ? null : list[0];
  });
  def("rest", (l) => checkList("rest", l).slice(1));
  def("cons", (x, l) => [x, ...checkList("cons", l)]);
  def("nth", (l, n) => {
    const list = checkList("nth", l);
    if (n < 0 || n >= list.length) throw new Error(`nth: index ${n} out of range`);
    return list[n];
  });
  def("count", (l) => checkList("count", l).length);
  def("empty?", (l) => checkList("empty?", l).length === 0);
  def("reverse", (l) => [...checkList("reverse", l)].reverse());
  def("append", (a, b) => [...checkList("append", a), ...checkList("append", b)]);

  // --- higher order ---
  def("map", (fn, l) => checkList("map", l).map((x) => apply(fn, [x])));
  def("filter", (fn, l) => checkList("filter", l).filter((x) => isTruthy(apply(fn, [x]))));
  def("reduce", (fn, init, l) => checkList("reduce", l).reduce((acc, x) => apply(fn, [acc, x]), init));

  // --- predicates ---
  def("nil?", (x) => x === null);
  def("number?", (x) => typeof x === "number");
  def("string?", (x) => typeof x === "string");
  def("symbol?", (x) => symbolName(x) !== null);
  def("list?", (x) => Array.isArray(x));
  def("not", (x) => !isTruthy(x));

  // --- strings and output ---
  def("str", (...args) => args.map((a) => (typeof a === "string" ? a : print(a))).join(""));
  def("println", (...args) => {
    console.log(args.map((a) => (typeof a === "string" ? a : print(a))).join(" "));
    return null;
  });
  def("print", (...args) => {
    process.stdout.write(args.map((a) => (typeof a === "string" ? a : print(a))).join(" "));
    return null;
  });

  return env;
}
