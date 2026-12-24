/* Things you can type in the message box. */
import { toast } from 'sonner';
import { quickSum } from './formula';
import { putItem } from './engine';

export const COMMANDS = [
  { name: 'roll', does: 'Roll dice, like /roll 2d6' },
  { name: 'flip', does: 'Flip a coin' },
  { name: 'calc', does: 'Work out a sum, like /calc 15% * 2400' },
  { name: 'task', does: 'Add a task, like /task Book tickets' },
  { name: 'shrug', does: 'Add a ¯\\_(ツ)_/¯' },
];
/** The message to send, '' when there is nothing to send, or null for a command that doesn't exist. */
export function command(text: string, space: string): string | null {
  const m = /^\/([a-z]+)(?:\s+([\s\S]*))?$/i.exec(text);
  if (!m) return text;
  const name = (m[1] ?? '').toLowerCase(), rest = (m[2] ?? '').trim();
  if (name === 'roll') {
    const d = /^(\d{0,2})d(\d{1,4})$/i.exec(rest || '1d6');
    const count = Math.min(20, Math.max(1, Number(d?.[1] || 1))), sides = Math.max(2, Number(d?.[2] ?? 6));
    if (!d) { toast.error('Write it like /roll 2d6'); return ''; }
    const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
    return `🎲 Rolled ${count}d${sides}: **${rolls.reduce((a, b) => a + b, 0)}**${count > 1 ? ` (${rolls.join(', ')})` : ''}`;
  }
  if (name === 'flip') return `🪙 **${Math.random() < 0.5 ? 'Heads' : 'Tails'}**`;
  if (name === 'shrug') return `${rest} ¯\\_(ツ)_/¯`.trim();
  if (name === 'calc') { const v = quickSum(rest); if (v === null) { toast.error('That isn’t a sum Dua can work out'); return ''; } return `${rest} = **${v}**`; }
  if (name === 'task') { if (!rest) toast.error('Say what the task is'); else putItem(space, 'task', { title: rest.slice(0, 200), col: 'todo', ord: Date.now() }).then((id) => id && toast('Added to Tasks')); return ''; }
  return null;
}
