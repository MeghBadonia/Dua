/* Who owes whom. Amounts are whole minor units (paise, cents), so nothing is lost to rounding. */
import type { ItemMap } from './items';
type Expense = ItemMap['expense'];
export interface Payment { from: string; to: string; amt: number }

/** Positive: this person is owed money. */
export function balances(expenses: Expense[]) {
  const out = new Map<string, number>(), add = (u: string, n: number) => out.set(u, (out.get(u) ?? 0) + n);
  for (const e of expenses) {
    add(e.paid, e.amt);
    if (e.settle) { add(e.settle, -e.amt); continue; }
    const people = [...new Set(e.among)].sort(), share = Math.floor(e.amt / people.length), extra = e.amt - share * people.length;
    people.forEach((u, i) => add(u, -(share + (i < extra ? 1 : 0))));
  }
  return out;
}
/** Biggest debtor pays biggest creditor until everyone is at zero. */
export function settleUp(balance: Map<string, number>): Payment[] {
  const left = [...balance].filter(([, n]) => n !== 0).sort(([a], [b]) => (a < b ? -1 : 1)), out: Payment[] = [];
  for (;;) {
    left.sort((a, b) => a[1] - b[1]);
    const owes = left[0], owed = left.at(-1);
    if (!owes || !owed || owes[1] >= 0 || owed[1] <= 0) return out;
    const amt = Math.min(-owes[1], owed[1]);
    out.push({ from: owes[0], to: owed[0], amt });
    owes[1] += amt; owed[1] -= amt;
  }
}
const digits = (cur: string) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
export const toMinor = (text: string, cur: string) => Math.round(Number(text) * 10 ** digits(cur));
export const money = (amt: number, cur: string) => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(amt / 10 ** digits(cur)); } catch { return `${amt / 100} ${cur}`; } };
