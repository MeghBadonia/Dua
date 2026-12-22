import { cn } from '@/lib/utils';
const base = 'w-full min-w-0 rounded-md border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary';
export const Input = ({ className, ...p }) => <input className={cn(base, 'h-9', className)} {...p} />;
export const Textarea = ({ className, ...p }) => <textarea className={cn(base, 'py-2', className)} {...p} />;
export const Select = ({ className, ...p }) => <select className={cn(base, 'h-9 w-auto', className)} {...p} />;
