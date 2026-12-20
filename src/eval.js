// The evaluator.
//
// The one idea worth explaining: evaluation is a loop, not a recursive call.
// When the body of a function ends in another function call, the interpreter
// rebinds the environment and continues the loop instead of recursing. That is
// tail-call elimination, and it is why `(count 1000000)` can work in a language
// with no loop construct.

import { print, readAll, symbolName } from "./reader.js";
import { Env } from "./env.js";

export const GLOBALS = new Env();

/** A user-defined function: parameters, body forms, and the frame it closed over. */
export function makeClosure(params, body, env, name = null) {
  return { kind: "closure", params, body, env, name };
}

function isSpecial(form) {
  if (!Array.isArray(form) || form.length === 0) return null;
  const name = symbolName(form[0]);
  if (name === null) return null;
  return ["def", "fn", "if", "let", "do", "quote", "set!", "and", "or"].includes(name) ? name : null;
}

/** Evaluates every form in a body, returning the last value. */
function evalBody(forms, env) {
  let result = null;
  for (const f of forms) result = evaluate(f, env);
  return result;
}

export function evaluate(form, env = GLOBALS) {
  // The loop exists so a tail call can replace the current evaluation instead
  // of adding a stack frame.
  for (;;) {
    if (typeof form === "symbol") return env.get(form);
    if (!Array.isArray(form)) return form; // numbers, strings, booleans, nil

    if (form.length === 0) return [];

    const special = isSpecial(form);

    if (special === "quote") {
      return form[1];
    }

    if (special === "def") {
      if (form.length !== 3) throw new Error("def takes a name and a value");
      const name = form[1];
      const value = evaluate(form[2], env);
      env.define(name, value);
      if (value && value.kind === "closure" && value.name === null) value.name = symbolName(name);
      return value;
    }

    if (special === "fn") {
      if (form.length < 3) throw new Error("fn takes a parameter list and a body");
      const params = form[1];
      if (!Array.isArray(params)) throw new Error("fn parameters must be a list");
      for (const p of params) {
        if (symbolName(p) === null) throw new Error("fn parameters must be symbols");
      }
      return makeClosure(params, form.slice(2), env);
    }

    if (special === "if") {
      if (form.length < 3 || form.length > 4) throw new Error("if takes a condition, then and optional else");
      const test = evaluate(form[1], env);
      form = isTruthy(test) ? form[2] : form.length === 4 ? form[3] : null;
      if (form === null) return null;
      continue; // tail position
    }

    if (special === "let") {
      if (form.length < 3) throw new Error("let takes bindings and a body");
      const bindings = form[1];
      if (!Array.isArray(bindings)) throw new Error("let bindings must be a list");
      const names = [];
      const values = [];
      for (const binding of bindings) {
        if (!Array.isArray(binding) || binding.length !== 2) {
          throw new Error("each let binding is (name value)");
        }
        names.push(binding[0]);
        values.push(evaluate(binding[1], env));
      }
      const inner = env.extend(names, values);
      // Evaluate everything but the last form, then loop on the last so a tail
      // call inside let still gets eliminated.
      for (let i = 2; i < form.length - 1; i++) evaluate(form[i], inner);
      form = form[form.length - 1];
      env = inner;
      continue;
    }

    if (special === "do") {
      if (form.length === 1) return null;
      for (let i = 1; i < form.length - 1; i++) evaluate(form[i], env);
      form = form[form.length - 1];
      continue;
    }

    if (special === "set!") {
      if (form.length !== 3) throw new Error("set! takes a name and a value");
      return env.set(form[1], evaluate(form[2], env));
    }

    if (special === "and") {
      let value = true;
      for (let i = 1; i < form.length; i++) {
        value = evaluate(form[i], env);
        if (!isTruthy(value)) return value;
      }
      return value;
    }

    if (special === "or") {
      let value = null;
      for (let i = 1; i < form.length; i++) {
        value = evaluate(form[i], env);
        if (isTruthy(value)) return value;
      }
      return value;
    }

    // A function call: evaluate the operator, then the arguments left to right.
    const fn = evaluate(form[0], env);
    const args = [];
    for (let i = 1; i < form.length; i++) args.push(evaluate(form[i], env));

    if (fn && fn.kind === "closure") {
      if (args.length !== fn.params.length) {
        throw new Error(
          `${fn.name ?? "fn"} expects ${fn.params.length} argument(s), got ${args.length}`,
        );
      }
      const frame = fn.env.extend(fn.params, args);
      // Tail position: run the body's prefix here, then loop on its last form.
      for (let i = 0; i < fn.body.length - 1; i++) evaluate(fn.body[i], frame);
      form = fn.body[fn.body.length - 1];
      env = frame;
      continue;
    }

    if (typeof fn === "function") return fn(...args);

    throw new Error(`not a function: ${print(fn)}`);
  }
}

/** Only nil and #f are false. Everything else, including 0 and "", is true. */
export function isTruthy(value) {
  return value !== null && value !== false;
}

/** Evaluates a string of source and returns the last value. */
export function run(source, env = GLOBALS) {
  let result = null;
  for (const form of readAll(source)) result = evaluate(form, env);
  return result;
}
