import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { allowed, GRACE, isLate, wellFormed, type Context } from './records';
import { evaluate, fromCSV, quickSum, sheetValues, toCSV } from './formula';
import { balances, settleUp } from './money';
import { computerMove, position } from './games';
import { streak } from './days';
import type { AnyRec } from './types';

const ranks: Record<string, number> = { owner: 3, admin: 2, mod: 1 };
const rec = (type: string, id: string, by: string, d: object, extra: object = {}) => ({ s: 's', id, type, by, d, u: 1000, del: false, pub: { x: '', y: '' }, sig: '', ...extra }) as unknown as AnyRec;
const context = (more: Partial<Context> = {}): Context => ({ owner: 'owner', rank: (u) => ranks[u] ?? 0, ban: () => null, config: null, channel: () => null, late: () => false, ...more });
const msg = (by: string, extra: object = {}) => rec('msg', `m.${by}.1`, by, { c: 'c.general', t: 1000, text: 'hi' }, extra);
const item = (app: string, id: string, by: string, data: object, extra: object = {}) => rec('item', id, by, { app, t: 1, data }, extra);

describe('permissions', () => {
  it('lets members write as themselves only', () => {
    expect(allowed(msg('ana'), undefined, context())).toBe(true);
    expect(allowed(rec('msg', 'm.ana.1', 'bob', { c: 'c', t: 1 }), undefined, context())).toBe(false);
  });
  it('keeps server, role and ban powers with the right people', () => {
    expect(allowed(rec('server', 'meta', 'admin', {}), undefined, context())).toBe(false);
    expect(allowed(rec('ban', 'ban.ana', 'mod', { user: 'ana' }), undefined, context())).toBe(false);
    expect(allowed(rec('ban', 'ban.ana', 'admin', { user: 'ana' }), undefined, context())).toBe(true);
    expect(allowed(rec('ban', 'ban.owner', 'admin', { user: 'owner' }), undefined, context())).toBe(false);
  });
  it('refuses a backdated message once a ban has been known for a while', () => {
    const ban = rec('ban', 'ban.ana', 'owner', { user: 'ana' }, { u: 5000 }) as unknown as ReturnType<Context['ban']>;
    expect(allowed(msg('ana', { u: 6000 }), undefined, context({ ban: () => ban }))).toBe(false);
    expect(allowed(msg('ana', { u: 1000 }), undefined, context({ ban: () => ban }))).toBe(true); // history for someone who just joined
    expect(allowed(msg('ana', { u: 1000 }), undefined, context({ ban: () => ban, late: () => true }))).toBe(false);
  });
  it('refuses backdated posts in announcement channels', () => {
    const channel = rec('channel', 'c.general', 'owner', { name: 'news', kind: 'text', readOnly: true }, { u: 5000 }) as unknown as ReturnType<Context['channel']>;
    expect(allowed(msg('ana'), undefined, context({ channel: () => channel, late: () => true }))).toBe(false);
    expect(allowed(msg('mod'), undefined, context({ channel: () => channel, late: () => true }))).toBe(true);
  });
  it('knows when a rule has settled', () => {
    expect(isLate({ seen: 0 }, GRACE + 1)).toBe(true);
    expect(isLate({ seen: 100 }, GRACE)).toBe(false);
    expect(isLate({}, Date.now())).toBe(true);
  });
});
describe('items', () => {
  const task = { title: 'x', col: 'todo', ord: 1 }, cost = { title: 'x', amt: 100, cur: 'INR', paid: 'ana', among: ['ana'] };
  it('checks the payload', () => {
    expect(wellFormed(item('task', 'i.task.ana.1', 'ana', task))).toBe(true);
    expect(wellFormed(item('task', 'i.task.ana.1', 'ana', { ...task, title: { evil: 1 } }))).toBe(false);
    expect(wellFormed(item('task', 'i.doc.ana.1', 'ana', task))).toBe(false);
    expect(wellFormed(item('nope', 'i.nope.ana.1', 'ana', {}))).toBe(false);
    expect(wellFormed(item('stroke', 'i.stroke.ana.1', 'ana', { board: 'b', c: 'url(x)', w: 4, p: [1, 2] }))).toBe(false);
    expect(wellFormed(item('expense', 'i.expense.ana.1', 'ana', { ...cost, amt: -5 }))).toBe(false);
  });
  it('shares tasks but protects expenses and posts', () => {
    expect(allowed(item('task', 'i.task.ana.1', 'bob', task), item('task', 'i.task.ana.1', 'ana', task), context())).toBe(true);
    expect(allowed(item('expense', 'i.expense.ana.1', 'bob', cost), item('expense', 'i.expense.ana.1', 'ana', cost), context())).toBe(false);
    expect(allowed(item('post', 'i.post.ana.1', 'bob', {}, { del: true }), undefined, context())).toBe(false);
    expect(allowed(item('post', 'i.post.ana.1', 'mod', {}, { del: true }), undefined, context())).toBe(true);
    expect(allowed(item('like', 'i.like.ana.p', 'bob', { post: 'p' }), undefined, context())).toBe(false);
  });
  it('makes players take turns and never rewrite moves', () => {
    const g = (by: string, players: string[], moves: string[]) => item('game', 'i.game.ana.1', by, { kind: 'three', players, moves });
    const open = g('ana', ['ana'], []), on = g('bob', ['ana', 'bob'], []), one = g('ana', ['ana', 'bob'], ['4']);
    expect(allowed(on, open, context())).toBe(true);
    expect(allowed(g('cat', ['ana', 'cat'], []), on, context())).toBe(false);
    expect(allowed(g('bob', ['ana', 'bob'], ['4']), on, context())).toBe(false);
    expect(allowed(one, on, context())).toBe(true);
    expect(allowed(g('bob', ['ana', 'bob'], ['0', '1']), one, context())).toBe(false);
    expect(allowed(g('bob', ['ana', 'bob'], ['4', '0']), one, context())).toBe(true);
  });
});
describe('formulas', () => {
  const none = () => 0;
  it('follows the usual order', () => {
    expect(evaluate('2+3*4^2', none)).toBe(50);
    expect(evaluate('-(2+3)*2', none)).toBe(-10);
    expect(evaluate('-2^2', none)).toBe(-4);
    expect(evaluate('10-4-3', none)).toBe(3);
    expect(evaluate('IF(3>2,"yes","no")', none)).toBe('yes');
  });
  it('works across cells', () => {
    const v = sheetValues(new Map([['A1', '10'], ['A2', '20'], ['A3', 'word'], ['B1', '=SUM(A1:A3)'], ['B2', '=B1/0'], ['B3', '=B3+1'], ['B4', '=AVG(A1:A2)'], ['B5', '=NOPE(1)'], ['B6', '=C9+1']]));
    expect(v('B1')).toBe(30); expect(v('B2')).toBe('#DIV/0'); expect(v('B3')).toBe('#LOOP'); expect(v('B4')).toBe(15); expect(v('B5')).toBe('#NAME'); expect(v('B6')).toBe(1);
  });
  it('answers quick sums only', () => {
    expect(quickSum('15% * 2400')).toBe('360'); expect(quickSum('0.1+0.2')).toBe('0.3'); expect(quickSum('hello')).toBe(null); expect(quickSum('2026-12-25')).toBe(null);
  });
  it('round-trips CSV', () => { const rows = [['a,b', 'say "hi"'], ['two\nlines', '4']]; expect(fromCSV(toCSV(rows))).toEqual(rows); });
});
describe('money', () => {
  it('splits without losing a paisa', () => {
    const b = balances([{ title: '', amt: 10000, cur: 'INR', paid: 'a', among: ['a', 'b', 'c'] }]);
    expect([...b.values()].reduce((x, y) => x + y, 0)).toBe(0); expect(b.get('a')).toBe(6666);
  });
  it('settles, and a payment clears it', () => {
    const cost = { title: '', amt: 900, cur: 'INR', paid: 'a', among: ['a', 'b', 'c'] };
    expect(settleUp(balances([cost]))).toEqual([{ from: 'b', to: 'a', amt: 300 }, { from: 'c', to: 'a', amt: 300 }]);
    expect(settleUp(balances([cost, { ...cost, amt: 300, paid: 'b', among: ['a'], settle: 'a' }]))).toEqual([{ from: 'c', to: 'a', amt: 300 }]);
  });
});
describe('games', () => {
  it('finds wins and ignores illegal moves', () => {
    expect(position('three', ['0', '3', '1', '4', '2']).winner).toBe(0);
    expect(position('three', ['0', '0', '1']).turn).toBe(1);
    expect(position('four', ['0', '1', '0', '1', '0', '1', '0']).winner).toBe(0);
    expect(position('chess', ['f2f3', 'e7e5', 'g2g4', 'd8h4']).winner).toBe(1);
    expect(position('reversi', []).legal.length).toBe(4);
    expect(position('chess', ['resign']).winner).toBe(1);
  });
  it('does not see wins across the board edge', () => { expect(position('four', ['4', '4', '5', '5', '6', '6', '0', '0']).winner).toBe(null); });
  it('plays to win and to block', () => {
    expect(computerMove('three', ['0', '3', '1', '4', '8'])).toBe('5');
    expect(computerMove('four', ['0', '6', '1', '6', '2'])).toBe('3');
    expect(position('chess', ['e2e4']).legal).toContain(computerMove('chess', ['e2e4']));
  });
  it('answers quickly', () => {
    for (const kind of ['three', 'four', 'reversi', 'chess'] as const) { const at = performance.now(); computerMove(kind, []); expect(performance.now() - at).toBeLessThan(3000); }
  });
  it('can finish a whole game of each kind', () => {
    for (const kind of ['three', 'four', 'reversi'] as const) {
      const moves: string[] = [];
      while (position(kind, moves).winner === null && moves.length < 130) moves.push(computerMove(kind, moves));
      expect(position(kind, moves).winner).not.toBe(null);
    }
  }, 60000);
});
it('counts a run that is still open today', () => {
  expect(streak(['2026-12-22', '2026-12-23', '2026-12-24'], '2026-12-25')).toBe(3);
  expect(streak(['2026-12-22'], '2026-12-25')).toBe(0);
});
it('merges documents written apart', () => {
  const a = new Y.Doc(), b = new Y.Doc();
  a.getText('t').insert(0, 'one'); Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  a.getText('t').insert(3, ' two'); b.getText('t').insert(0, 'zero ');
  const [x, y] = [Y.encodeStateAsUpdate(a), Y.encodeStateAsUpdate(b)];
  Y.applyUpdate(a, y); Y.applyUpdate(b, x);
  expect(a.getText('t').toJSON()).toBe('zero one two'); expect(b.getText('t').toJSON()).toBe('zero one two');
});
