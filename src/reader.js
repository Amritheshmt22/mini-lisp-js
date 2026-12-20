// The reader: text to Lisp data.
//
// Values are represented with plain JavaScript where it fits and symbols where
// it does not:
//
//   number   -> JS number            nil     -> null
//   string   -> JS string            #t/#f   -> true / false
//   symbol   -> JS Symbol            list    -> Array
//
// Using a real JS Symbol for a Lisp symbol is the one choice that matters. A
// Lisp symbol named "list" and the string "list" are different things, and
// keeping them as different JS types means no string comparison can confuse
// them, and interning through Symbol.for gives equality for free.

const symbolTable = new Map();

/** Interns a symbol name so two reads of `foo` are the same value. */
export function symbol(name) {
  let s = symbolTable.get(name);
  if (s === undefined) {
    s = Symbol.for(`lisp:${name}`);
    symbolTable.set(name, s);
  }
  return s;
}

/** The name of a symbol, or null when the value is not a symbol. */
export function symbolName(value) {
  if (typeof value !== "symbol") return null;
  const key = Symbol.keyFor(value);
  if (key === undefined || !key.startsWith("lisp:")) return null;
  return key.slice("lisp:".length);
}

export class ReaderError extends Error {}

const TOKEN = /[\s,]*([()\[\]{}]|"(?:[^"\\]|\\.)*"|;.*|[^\s()\[\]{}"]+)/g;

/** Splits source text into tokens, dropping comments. */
export function tokenize(source) {
  const tokens = [];
  TOKEN.lastIndex = 0;
  let m;
  while ((m = TOKEN.exec(source)) !== null) {
    if (m[0].length === 0) break; // no progress; guards against a bad pattern
    const tok = m[1];
    if (tok.startsWith(";")) continue;
    tokens.push(tok);
  }
  return tokens;
}

/** Parses one form from the token list, advancing the cursor. */
function readForm(tokens, cursor) {
  if (cursor.i >= tokens.length) throw new ReaderError("unexpected end of input");
  const tok = tokens[cursor.i++];

  if (tok === "(" || tok === "[" || tok === "{") {
    const close = tok === "(" ? ")" : tok === "[" ? "]" : "}";
    const list = [];
    while (true) {
      if (cursor.i >= tokens.length) throw new ReaderError(`missing ${close}`);
      if (tokens[cursor.i] === close) {
        cursor.i++;
        return list;
      }
      list.push(readForm(tokens, cursor));
    }
  }
  if (tok === ")" || tok === "]" || tok === "}") {
    throw new ReaderError(`unexpected ${tok}`);
  }
  return readAtom(tok);
}

function readAtom(tok) {
  if (tok.startsWith('"')) {
    // Unescape the few sequences a Lisp string needs.
    const body = tok.slice(1, -1);
    return body.replace(/\\(.)/g, (_, c) => (c === "n" ? "\n" : c === "t" ? "\t" : c));
  }
  if (tok === "nil") return null;
  if (tok === "#t" || tok === "true") return true;
  if (tok === "#f" || tok === "false") return false;
  const num = Number(tok);
  if (tok !== "" && !Number.isNaN(num)) return num;
  return symbol(tok);
}

/** Reads every form in the source, in order. */
export function readAll(source) {
  const tokens = tokenize(source);
  const cursor = { i: 0 };
  const forms = [];
  while (cursor.i < tokens.length) forms.push(readForm(tokens, cursor));
  return forms;
}

/** Reads exactly one form, which is what the REPL and tests usually want. */
export function read(source) {
  const forms = readAll(source);
  if (forms.length === 0) throw new ReaderError("nothing to read");
  return forms[0];
}

/** Turns a value back into text, for printing. */
export function print(value) {
  if (value === null) return "nil";
  if (value === true) return "#t";
  if (value === false) return "#f";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") return String(value);
  const name = symbolName(value);
  if (name !== null) return name;
  if (Array.isArray(value)) return `(${value.map(print).join(" ")})`;
  if (typeof value === "function") return "#<builtin>";
  if (value && value.kind === "closure") return "#<fn>";
  return String(value);
}
