import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

// one shell for user and server settings: side list on wide screens, a section picker on phones
export type SectionItem = readonly [key: string, label: string, icon: LucideIcon];
interface Props { items: readonly SectionItem[]; id: string; onSelect: (key: string) => void; attr: 'data-section' | 'data-server-section'; title: string; header?: ReactNode; onClose: () => void; children: ReactNode }
export default function SettingsDialog({ items, id, onSelect, attr, title, header, onClose, children }: Props) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-dvh max-w-full flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[85dvh] sm:max-w-3xl sm:flex-row sm:rounded-lg" aria-describedby={undefined}>
        <div className="shrink-0 border-b bg-sidebar p-2 pr-12 sm:hidden">
          <NativeSelect aria-label="Settings section" className="w-full" value={id} onChange={(e) => onSelect(e.target.value)}>{items.map(([key, label]) => <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}</NativeSelect>
        </div>
        <nav className="hidden w-52 shrink-0 flex-col gap-1 overflow-auto border-r bg-sidebar p-2 sm:flex">
          {header}
          {items.map(([key, label, Icon]) => <Button key={key} {...{ [attr]: key }} variant={id === key ? 'secondary' : 'ghost'} size="sm" className="shrink-0 justify-start" onClick={() => onSelect(key)}><Icon />{label}</Button>)}
        </nav>
        <div className="min-h-0 flex-1 space-y-4 overflow-auto p-5"><DialogTitle>{title}</DialogTitle>{children}</div>
      </DialogContent>
    </Dialog>
  );
}
