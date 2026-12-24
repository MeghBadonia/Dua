/* Spreadsheet formulas and quick sums. A small parser, so nothing typed is ever run as code. */
export type Value = number | string;
type Token = { t: 'num' | 'str' | 'name' | 'op'; v: string };
export class FormulaError extends Error {}
const fail = (code: string): never => { throw new FormulaError(code); };

function tokens(src: string): Token[] {
  const out: Token[] = [], re = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|"([^"]*)"|([A-Za-z]+\d*)|(<=|>=|<>|[-+*/^%(),:<>=&]))/giy;
  let at = 0;
  while (at < src.length) {
    if (!src.slice(at).trim()) break;
    re.lastIndex = at;
    const m = re.exec(src);
    if (!m) return fail('#ERROR');
    out.push(m[1] !== undefined ? { t: 'num', v: m[1] } : m[2] !== undefined ? { t: 'str', v: m[2] } : m[3] !== undefined ? { t: 'name', v: m[3].toUpperCase() } : { t: 'op', v: m[4] ?? '' });
    at = re.lastIndex;
  }
  return out;
}
const toNum = (v: Value): number => (typeof v === 'number' ? v : v.trim() === '' ? 0 : Number.isFinite(Number(v)) ? Number(v) : fail('#VALUE'));
const nums = (list: Value[]) => list.filter((v) => v !== '' && Number.isFinite(Number(v))).map(Number);
const FUNCS: Record<string, (a: Value[]) => Value> = {
  SUM: (a) => nums(a).reduce((x, y) => x + y, 0),
  AVERAGE: (a) => { const n = nums(a); return n.length ? n.reduce((x, y) => x + y, 0) / n.length : fail('#DIV/0'); },
  MIN: (a) => nums(a).reduce((x, y) => Math.min(x, y), Infinity),
  MAX: (a) => nums(a).reduce((x, y) => Math.max(x, y), -Infinity),
  COUNT: (a) => nums(a).length,
  ROUND: ([v = 0, places = 0]) => { const k = 10 ** toNum(places); return Math.round(toNum(v) * k) / k; },
  ABS: ([v = 0]) => Math.abs(toNum(v)),
  SQRT: ([v = 0]) => (toNum(v) < 0 ? fail('#NUM') : Math.sqrt(toNum(v))),
  IF: ([test = 0, yes = 1, no = 0]) => (toNum(test) ? yes : no),
  LEN: ([v = '']) => String(v).length,
  UPPER: ([v = '']) => String(v).toUpperCase(),
  LOWER: ([v = '']) => String(v).toLowerCase(),
  PI: () => Math.PI,
};
FUNCS.AVG = FUNCS.AVERAGE ?? (() => 0);
export const FUNCTION_NAMES = Object.keys(FUNCS);

export const colName = (i: number) => String.fromCharCode(65 + i);
const ref = (name: string) => { const m = /^([A-Z])(\d+)$/.exec(name); return m ? { c: (m[1] ?? 'A').charCodeAt(0) - 65, r: Number(m[2]) } : null; };

export function evaluate(src: string, cell: (name: string) => Value): Value {
  const list = tokens(src);
  let i = 0;
  const peek = () => list[i], isOp = (...ops: string[]) => { const t = list[i]; return t?.t === 'op' && ops.includes(t.v); };
  const expect = (op: string) => { if (!isOp(op)) fail('#ERROR'); i++; };
  const args = (): Value[] => {
    const out: Value[] = [];
    if (isOp(')')) return out;
    for (;;) {
      const a = peek(), b = list[i + 2];
      if (a?.t === 'name' && list[i + 1]?.v === ':' && b?.t === 'name') {
        const from = ref(a.v), to = ref(b.v);
        if (!from || !to || Math.abs(to.r - from.r) > 1000) return fail('#REF');
        for (let r = Math.min(from.r, to.r); r <= Math.max(from.r, to.r); r++) for (let c = Math.min(from.c, to.c); c <= Math.max(from.c, to.c); c++) out.push(cell(colName(c) + r));
        i += 3;
      } else out.push(compare());
      if (!isOp(',')) return out;
      i++;
    }
  };
  const atom = (): Value => {
    const t = list[i++];
    if (!t) return fail('#ERROR');
    if (t.t === 'num') return Number(t.v);
    if (t.t === 'str') return t.v;
    if (t.t === 'name') {
      if (isOp('(')) {
        i++;
        const fn = Object.hasOwn(FUNCS, t.v) ? FUNCS[t.v] : undefined, a = args();
        expect(')');
        return fn ? fn(a) : fail('#NAME');
      }
      return ref(t.v) ? cell(t.v) : fail('#NAME');
    }
    if (t.v === '(') { const v = compare(); expect(')'); return v; }
    return fail('#ERROR');
  };
  const postfix = (): Value => { let v = atom(); while (isOp('%')) { i++; v = toNum(v) / 100; } return v; };
  const power = (): Value => { const base = postfix(); if (!isOp('^')) return base; i++; return toNum(base) ** toNum(unary()); };
  const unary = (): Value => { if (isOp('-')) { i++; return -toNum(unary()); } if (isOp('+')) { i++; return unary(); } return power(); };
  const product = (): Value => {
    let v = unary();
    while (isOp('*', '/')) { const op = list[i++]?.v, b = toNum(unary()); if (op === '/' && b === 0) fail('#DIV/0'); v = op === '*' ? toNum(v) * b : toNum(v) / b; }
    return v;
  };
  const sum = (): Value => {
    let v = product();
    while (isOp('+', '-', '&')) { const op = list[i++]?.v, b = product(); v = op === '&' ? String(v) + String(b) : op === '+' ? toNum(v) + toNum(b) : toNum(v) - toNum(b); }
    return v;
  };
  const compare = (): Value => {
    const a = sum();
    if (!isOp('<', '>', '<=', '>=', '=', '<>')) return a;
    const op = list[i++]?.v, b = sum(), n = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));
    return Number(op === '<' ? n < 0 : op === '>' ? n > 0 : op === '<=' ? n <= 0 : op === '>=' ? n >= 0 : op === '=' ? n === 0 : n !== 0);
  };
  const v = compare();
  if (i < list.length) fail('#ERROR');
  if (typeof v === 'number' && !Number.isFinite(v)) fail('#NUM');
  return v;
}

/* Works out every cell once, and reports a loop instead of hanging. */
export function sheetValues(raw: Map<string, string>) {
  const done = new Map<string, Value | FormulaError>(), busy = new Set<string>();
  const value = (name: string): Value => {
    const known = done.get(name);
    if (known instanceof FormulaError) throw known;
    if (known !== undefined) return known;
    if (busy.has(name)) return fail('#LOOP');
    busy.add(name);
    try {
      const text = raw.get(name) ?? '';
      const v = text.startsWith('=') ? evaluate(text.slice(1), value) : text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : text;
      done.set(name, v);
      return v;
    } catch (e) {
      const err = e instanceof FormulaError ? e : new FormulaError('#ERROR');
      done.set(name, err);
      throw err;
    } finally { busy.delete(name); }
  };
  return (name: string): Value => { try { return value(name); } catch (e) { return e instanceof Error ? e.message : '#ERROR'; } };
}
export const pretty = (v: Value) => (typeof v === 'number' ? String(Math.round(v * 1e10) / 1e10) : v);
export function quickSum(text: string): string | null {
  if (!/\d/.test(text) || !/[-+*/^%(]/.test(text) || /^\d{4}-\d/.test(text)) return null;
  try { return pretty(evaluate(text.replace(/×/g, '*').replace(/÷/g, '/'), () => fail('#NAME'))); } catch { return null; }
}

export const toCSV = (rows: string[][]) => rows.map((r) => r.map((v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')).join('\n');
export function fromCSV(text: string) {
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] ?? '';
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"' && !cell) quoted = true;
    else if (ch === ',') { rows.at(-1)?.push(cell); cell = ''; }
    else if (ch === '\n') { rows.at(-1)?.push(cell); cell = ''; rows.push([]); }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || rows.at(-1)?.length) rows.at(-1)?.push(cell); else rows.pop();
  return rows;
}
