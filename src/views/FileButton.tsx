import { useRef, type ReactNode } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';

// a normal button in front of the browser's unstyled file input
interface Props { id: string; accept: string; onChange: (file: File) => unknown; children: ReactNode }
export default function FileButton({ id, accept, onChange, children }: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => input.current?.click()}><Upload />{children}</Button>
      <input ref={input} id={id} type="file" accept={accept} hidden onChange={async (e) => { const el = e.currentTarget, file = el.files?.[0]; if (file) await onChange(file); el.value = ''; }} />
    </>
  );
}
