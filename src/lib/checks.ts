/* Small runtime type checks for data that arrives from other people's devices. */
export type Check = (v: unknown) => boolean;
export const str = (max: number) => (v: unknown): v is string => typeof v === 'string' && v.length <= max;
export const num: Check = (v) => Number.isFinite(v);
export const between = (min: number, max: number): Check => (v) => typeof v === 'number' && v >= min && v <= max;
export const bool: Check = (v) => typeof v === 'boolean';
export const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const arr = (item: Check, max: number): Check => (v) => Array.isArray(v) && v.length <= max && v.every(item);
export const colour: Check = (v) => v === '' || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v));
export const oneOf = (...list: string[]): Check => (v) => typeof v === 'string' && list.includes(v);
export const day: Check = (v) => v === '' || (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v));
export const optional = (check: Check): Check => (v) => v === undefined || check(v);
