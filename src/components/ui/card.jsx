import { cn } from '@/lib/utils';
export const Card = ({ className, ...p }) => <div className={cn('min-w-0 rounded-xl border bg-card p-4 shadow-sm break-words', className)} {...p} />;
export const CardTitle = ({ className, ...p }) => <h3 className={cn('mb-3 font-semibold leading-none', className)} {...p} />;
