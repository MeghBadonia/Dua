import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

export function Dialog({ open, onOpenChange, title, children }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <D.Content aria-describedby={undefined} className="fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[min(32rem,94vw)] -translate-x-1/2 -translate-y-1/2 space-y-3 overflow-auto rounded-xl border bg-card p-5">
          <D.Title className="text-lg font-semibold">{title}</D.Title>
          {children}
          <D.Close aria-label="Close" className="absolute right-4 top-3"><X className="size-4" /></D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
