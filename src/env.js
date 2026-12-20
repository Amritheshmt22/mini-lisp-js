// Environments: a chain of frames, each mapping symbols to values.
//
// Closures capture the environment they were created in. Lookup walks up the
// chain, so a function can see its own parameters first, then the frame it was
// defined in, then that frame's parent, and so on to the globals.

export class Env {
  constructor(parent = null) {
    this.parent = parent;
    this.vars = new Map();
  }

  /** Returns a new frame with the given symbols bound, parented to this one. */
  extend(symbols, values) {
    const child = new Env(this);
    for (let i = 0; i < symbols.length; i++) {
      child.vars.set(symbols[i], values[i]);
    }
    return child;
  }

  /** Binds a symbol in this frame. */
  define(sym, value) {
    this.vars.set(sym, value);
    return value;
  }

  /** Finds the frame that holds a symbol, or null. */
  find(sym) {
    for (let env = this; env !== null; env = env.parent) {
      if (env.vars.has(sym)) return env;
    }
    return null;
  }

  get(sym) {
    const frame = this.find(sym);
    if (frame === null) {
      throw new Error(`unbound symbol: ${String(sym).replace("Symbol(lisp:", "").replace(")", "")}`);
    }
    return frame.vars.get(sym);
  }

  set(sym, value) {
    const frame = this.find(sym);
    if (frame === null) throw new Error("set! of an unbound symbol");
    frame.vars.set(sym, value);
    return value;
  }
}
