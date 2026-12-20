# mini-lisp-js

A Lisp interpreter written from scratch in JavaScript: reader, environments,
closures, special forms, a tail-call loop, a REPL and a script runner. 31 tests
with Node's built-in test runner. No dependencies.

Lisp is the smallest language that still has everything worth understanding:
symbols that are not strings, functions as values, closures that capture their
environment, and recursion without a loop. Every one of those is implemented
here rather than borrowed from JavaScript.

## Real session

```
$ node src/cli.js
mini-lisp-js - type expressions, Ctrl-D to leave
lisp> (+ 1 2 3)
6
lisp> (def square (fn (x) (* x x)))
#<fn>
lisp> (square 12)
144
lisp> (map square (list 1 2 3))
(1 4 9)
lisp> (quote (a b c))
(a b c)
lisp> (if (> 3 2) "bigger" "smaller")
"bigger"
```

A whole program, from `examples/demo.lisp`:

```
$ node src/cli.js examples/demo.lisp
square of 7 is 49
10! = 3628800
count-down 200000 -> done
add5 of 37 -> 42
squares of 1..5 -> (1 4 9 16 25)
evens -> (2 4 6)
sum -> 15
```

That third line is the interesting one: `count-down` is a recursive function
with 200,000 calls in tail position, and it runs in constant stack.

```
$ node --test test/*.test.js
# tests 31
# pass 31
# fail 0
```

## What it does

- **Reads Lisp**: numbers, strings with escapes, `nil`, `#t`/`#f`, symbols,
  nested lists, comments, and `[` `]` as alternative parentheses.
- **Evaluates**: `def`, `fn`, `if`, `let`, `do`, `quote`, `set!`, `and`, `or`,
  and function application.
- **Closures** capture the frame they were defined in, so `make-adder` returns a
  function that remembers its `n`.
- **Tail-call elimination**: a call in tail position reuses the current
  evaluation instead of pushing a stack frame.
- **Builtins**: arithmetic, comparison, list operations (`list`, `first`,
  `rest`, `cons`, `nth`, `count`, `empty?`, `reverse`, `append`), higher-order
  (`map`, `filter`, `reduce`), predicates, `str`, `print`, `println`.
- **Two ways to run**: a REPL, or `node src/cli.js file.lisp`.

## How it works

### Data is JavaScript where it fits

| Lisp | JavaScript |
| --- | --- |
| number | `number` |
| string | `string` |
| symbol | `Symbol` |
| list | `Array` |
| `nil` | `null` |
| `#t` / `#f` | `true` / `false` |

Symbols are real JS symbols, interned through `Symbol.for`, and that single
choice removes a whole class of bug: a symbol named `list` and the string
`"list"` are different types, so no comparison can confuse them, and two reads
of the same name are `===`.

### The evaluator is a loop

```js
for (;;) {
  if (symbol) return env.get(sym);
  if (not a list) return form;
  ...special forms...
  const fn = evaluate(form[0], env);
  const args = form.slice(1).map(a => evaluate(a, env));
  if (fn is a closure) {
    env = fn.env.extend(fn.params, args);   // new frame
    form = fn.body[fn.body.length - 1];     // continue with the body
    continue;                               // no stack frame pushed
  }
  return fn(...args);
}
```

A naive evaluator calls itself for the body of a function, so `(count-down
200000)` overflows the stack at whatever depth JavaScript allows. Because the
last thing a tail call does is return another function's result, the interpreter
can throw away the current frame and continue the loop with the new environment
and the new body. That is tail-call elimination, and it is the difference
between a toy and something that can run a loop written in the language.

`if`, `let` and `do` all put their last expression back into the loop for the
same reason, which is why a tail call nested inside a `let` is still a tail call.

### Environments are a chain

A closure keeps the environment it was created in. Calling it extends that
environment with a frame binding the parameters, and lookup walks up the chain
until it finds the symbol. That is the whole implementation of lexical scope:

```lisp
(def make-adder (fn (n) (fn (x) (+ x n))))
(def add5 (make-adder 5))
(add5 10)   ; 15, because the inner fn remembers n = 5
```

### Only nil and #f are false

`0`, `""` and the empty list are all true. That is a Lisp convention, not a
JavaScript one, and getting it wrong is the kind of thing that silently breaks
`(if (count items) ...)`.

## Key files

| File | What is inside |
| --- | --- |
| `src/reader.js` | Tokeniser, parser, symbol interning, and the printer. |
| `src/env.js` | The environment chain: extend, define, lookup, set. |
| `src/eval.js` | The evaluator loop, special forms, closures, tail calls. |
| `src/builtins.js` | Every builtin, plus `apply` for calling closures from builtins. |
| `src/cli.js` | REPL and script runner. |
| `examples/demo.lisp` | The program in the output above. |
| `test/interp.test.js` | 31 tests: reader, printing, every special form, closures, tail calls, errors. |

## How to run

Needs Node 20 or newer. No dependencies, no install step.

```bash
npm test                              # 31 tests
node src/cli.js                       # REPL
node src/cli.js examples/demo.lisp    # run a file
```

## What I learned

- **Symbols must be their own type.** Representing a Lisp symbol as a JS string
  works until the moment a program uses a string as a key or a name, and then
  the two quietly merge. Interning through `Symbol.for` gives identity and
  equality in one move.
- **Tail-call elimination is a loop, not a compiler trick.** There is nothing
  clever in the implementation: when the body's last form is a call, rebind the
  environment and continue instead of recursing. Writing `count-down 200000` and
  watching it return instead of throwing `RangeError` is the proof.
- **Every special form that evaluates a sequence has to hand its last expression
  back to the loop.** `let` and `do` are not just sugar for readability; if they
  evaluate their body recursively they silently break tail calls nested inside
  them. There is a test for exactly that.
- **Truthiness is a language decision, not a JavaScript one.** `(if 0 ...)` must
  take the true branch, and the evaluator cannot rely on JS truthiness anywhere.
- **Builtins that take functions need the evaluator.** `map` cannot call a
  closure itself; it needs `apply`, which builds a frame and evaluates the body.
  Keeping that in one function stopped the same three lines appearing in `map`,
  `filter` and `reduce`.
- **Errors are part of the interface.** "unbound symbol: nope", "expects 1
  argument(s), got 2" and "not a function: 1" are the messages that make the
  interpreter usable, and they are tested.

## Limits and next steps

- No macros. `defmacro` needs quoting and quasiquote, which is the natural next
  step and the biggest missing piece.
- No vectors or hash maps; lists only.
- Numbers are JS doubles, so integer arithmetic is exact only up to 2^53.
- No `let*`, `cond`, `when`, or `case`; they are a few lines each in the
  language itself but not in the interpreter.
- No garbage collection of its own: the host's GC does that job.
- Errors are JS exceptions with messages, not Lisp condition objects, so there
  is no `try`/`catch` in the language.
- Next steps: `defmacro` with quasiquote, a `cond` written in Lisp as a macro,
  vectors, and a bytecode compiler behind the same reader.

## AI assistance

Built with an AI pair programmer (Instinct) writing code, tests, examples and
this README alongside me. The design decisions (interned JS symbols, the
evaluation loop for tail calls, `apply` as the single closure-call path), the
test suite and the REPL session in this README were done in the same session.
Treat it as AI-assisted work, not purely hand-written code.
