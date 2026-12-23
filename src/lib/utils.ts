import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
export const cn = (...a: ClassValue[]) => twMerge(clsx(a));
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
