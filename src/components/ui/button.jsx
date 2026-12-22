import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const variants = cva('inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50 disabled:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0', {
  variants: {
    variant: { default: 'bg-primary text-primary-foreground hover:opacity-90', outline: 'border bg-background hover:bg-muted', secondary: 'bg-muted hover:opacity-80', ghost: 'hover:bg-muted', destructive: 'border text-destructive hover:bg-muted' },
    size: { default: 'h-9 px-4', sm: 'h-8 px-3', icon: 'size-9' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});

export function Button({ className, variant, size, asChild, ...props }) {
  const Comp = asChild ? Slot : 'button';
  return <Comp type={asChild ? undefined : 'button'} className={cn(variants({ variant, size }), className)} {...props} />;
}
