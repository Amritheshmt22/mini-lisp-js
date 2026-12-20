import assert from "node:assert/strict";
import { test } from "node:test";
import { read, readAll, print, ReaderError, symbol } from "../src/reader.js";
import { evaluate, GLOBALS, run } from "../src/eval.js";
import { install } from "../src/builtins.js";

install();

// Each test gets a fresh global frame, so one test's definitions cannot make
// another test pass.
function fresh() {
  const saved = new Map(GLOBALS.vars);
  return () => {
    GLOBALS.vars = new Map(saved);
  };
}

test("reads numbers, strings, booleans and nil", () => {
  assert.equal(read("42"), 42);
  assert.equal(read("-3.5"), -3.5);
  assert.equal(read('"hi"'), "hi");
  assert.equal(read('"a\\nb"'), "a\nb");
  assert.equal(read("#t"), true);
  assert.equal(read("#f"), false);
  assert.equal(read("nil"), null);
});

test("reads nested lists and prints them back", () => {
  const form = read("(a (b c) 1)");
  assert.deepEqual(form.map(print), ["a", "(b c)", "1"]);
  assert.equal(print(form), "(a (b c) 1)");
});

test("symbols are interned, so two reads are equal", () => {
  assert.equal(read("foo"), read("foo"));
  assert.equal(read("foo"), symbol("foo"));
  assert.notEqual(read("foo"), read("bar"));
});

test("a symbol is not a string with the same name", () => {
  assert.notEqual(read("list"), read('"list"'));
});

test("comments are ignored", () => {
  assert.equal(readAll("1 ; ignore me\n2").length, 2);
});

test("unbalanced input is a reader error", () => {
  assert.throws(() => read("(a b"), ReaderError);
  assert.throws(() => read(")"), ReaderError);
});

test("arithmetic", () => {
  assert.equal(run("(+ 1 2 3)"), 6);
  assert.equal(run("(+ )"), 0);
  assert.equal(run("(- 10 4)"), 6);
  assert.equal(run("(- 5)"), -5);
  assert.equal(run("(* 2 3 4)"), 24);
  assert.equal(run("(/ 12 3)"), 4);
  assert.equal(run("(mod 7 3)"), 1);
  assert.equal(run("(inc 41)"), 42);
  assert.equal(run("(dec 43)"), 42);
});

test("comparison", () => {
  assert.equal(run("(< 1 2)"), true);
  assert.equal(run("(> 1 2)"), false);
  assert.equal(run("(= 2 2)"), true);
  assert.equal(run('(= "a" "a")'), true);
  assert.equal(run("(= (list 1 2) (list 1 2))"), true);
  assert.equal(run("(>= 3 3)"), true);
});

test("if picks a branch and only evaluates the one it takes", () => {
  assert.equal(run('(if (< 1 2) "yes" "no")'), "yes");
  assert.equal(run('(if (> 1 2) "yes" "no")'), "no");
  assert.equal(run("(if #f 1)"), null);
  // The untaken branch would throw if it were evaluated.
  assert.equal(run("(if #t 1 (undefined-function))"), 1);
});

test("only nil and #f are false", () => {
  assert.equal(run("(if 0 1 2)"), 1);
  assert.equal(run('(if "" 1 2)'), 1);
  assert.equal(run("(if nil 1 2)"), 2);
  assert.equal(run("(if #f 1 2)"), 2);
});

test("def and lookup", () => {
  const restore = fresh();
  try {
    assert.equal(run("(def x 10)"), 10);
    assert.equal(run("(+ x 5)"), 15);
  } finally {
    restore();
  }
});

test("let binds locally and does not leak", () => {
  const restore = fresh();
  try {
    assert.equal(run("(def x 1)"), 1);
    assert.equal(run("(let ((x 2) (y 3)) (+ x y))"), 5);
    assert.equal(run("x"), 1);
  } finally {
    restore();
  }
});

test("let body is a sequence and returns the last value", () => {
  assert.equal(run("(let ((a 1)) (+ a 1) (+ a 2))"), 3);
});

test("do returns the last value", () => {
  assert.equal(run("(do 1 2 3)"), 3);
  assert.equal(run("(do)"), null);
});

test("closures capture their defining environment", () => {
  const restore = fresh();
  try {
    run("(def make-adder (fn (n) (fn (x) (+ x n))))");
    run("(def add5 (make-adder 5))");
    run("(def add9 (make-adder 9))");
    assert.equal(run("(add5 10)"), 15);
    assert.equal(run("(add9 10)"), 19);
  } finally {
    restore();
  }
});

test("recursion works", () => {
  const restore = fresh();
  try {
    run("(def fact (fn (n) (if (< n 2) 1 (* n (fact (dec n))))))");
    assert.equal(run("(fact 10)"), 3628800);
  } finally {
    restore();
  }
});

test("tail calls do not grow the stack", () => {
  const restore = fresh();
  try {
    run("(def count-down (fn (n) (if (= n 0) 0 (count-down (dec n)))))");
    // Without tail-call elimination this blows the JS stack.
    assert.equal(run("(count-down 100000)"), 0);
  } finally {
    restore();
  }
});

test("a tail call inside let is still a tail call", () => {
  const restore = fresh();
  try {
    run("(def loop (fn (n) (let ((m (dec n))) (if (= n 0) 0 (loop m)))))");
    assert.equal(run("(loop 50000)"), 0);
  } finally {
    restore();
  }
});

test("quote returns the form without evaluating it", () => {
  const quoted = run("(quote (a b))");
  assert.deepEqual(quoted.map(print), ["a", "b"]);
  assert.equal(print(run("(quote x)")), "x");
});

test("and and or short-circuit", () => {
  assert.equal(run("(and 1 2 3)"), 3);
  assert.equal(run("(and 1 #f 3)"), false);
  assert.equal(run("(or #f 2)"), 2);
  assert.equal(run("(or)"), null);
  // The second operand would throw, so it must not be evaluated.
  assert.equal(run("(and #f (undefined-function))"), false);
});

test("set! changes an existing binding", () => {
  const restore = fresh();
  try {
    run("(def counter 0)");
    run("(set! counter (+ counter 1))");
    assert.equal(run("counter"), 1);
  } finally {
    restore();
  }
});

test("list operations", () => {
  assert.equal(print(run("(list 1 2 3)")), "(1 2 3)");
  assert.equal(run("(first (list 1 2))"), 1);
  assert.equal(print(run("(rest (list 1 2 3))")), "(2 3)");
  assert.equal(print(run("(cons 0 (list 1))")), "(0 1)");
  assert.equal(run("(nth (list 10 20 30) 2)"), 30);
  assert.equal(run("(count (list 1 2 3))"), 3);
  assert.equal(run("(empty? (list))"), true);
  assert.equal(print(run("(reverse (list 1 2 3))")), "(3 2 1)");
  assert.equal(print(run("(append (list 1) (list 2))")), "(1 2)");
});

test("higher order functions", () => {
  const restore = fresh();
  try {
    run("(def square (fn (x) (* x x)))");
    assert.equal(print(run("(map square (list 1 2 3))")), "(1 4 9)");
    assert.equal(print(run("(filter (fn (x) (> x 2)) (list 1 2 3 4))")), "(3 4)");
    assert.equal(run("(reduce + 0 (list 1 2 3 4))"), 10);
    // A builtin is a value too.
    assert.equal(print(run("(map inc (list 1 2))")), "(2 3)");
  } finally {
    restore();
  }
});

test("strings and output", () => {
  assert.equal(run('(str "a" 1 "b")'), "a1b");
  assert.equal(run('(str "x" "y")'), "xy");
});

test("predicates", () => {
  assert.equal(run("(nil? nil)"), true);
  assert.equal(run("(number? 1)"), true);
  assert.equal(run('(string? "a")'), true);
  assert.equal(run("(symbol? (quote a))"), true);
  assert.equal(run("(list? (list 1))"), true);
  assert.equal(run("(not nil)"), true);
});

test("unbound symbols are an error", () => {
  assert.throws(() => run("nope"), /unbound symbol/);
});

test("calling a non-function is an error", () => {
  assert.throws(() => run("(1 2)"), /not a function/);
});

test("wrong argument count is an error", () => {
  const restore = fresh();
  try {
    run("(def one (fn (x) x))");
    assert.throws(() => run("(one 1 2)"), /expects 1 argument/);
  } finally {
    restore();
  }
});

test("malformed special forms are rejected", () => {
  assert.throws(() => run("(def)"), /def takes a name and a value/);
  assert.throws(() => run("(fn)"), /fn takes a parameter list/);
  assert.throws(() => run("(let (x) x)"), /each let binding/);
  assert.throws(() => run("(fn (1) 1)"), /parameters must be symbols/);
});

test("builtins check their argument types", () => {
  assert.throws(() => run('(+ 1 "a")'), /expects numbers/);
  assert.throws(() => run("(first 1)"), /expects a list/);
});

test("the same program produces the same result twice", () => {
  const program = "(def f (fn (n) (if (= n 0) 1 (* n (f (dec n)))))) (f 5)";
  assert.equal(run(program), 120);
  assert.equal(run(program), 120);
});
