import { useRef } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';

// a normal button in front of the browser's unstyled file input
export default function FileButton({ id, accept, onChange, children }) {
  const input = useRef(null);
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => input.current.click()}><Upload />{children}</Button>
      <input ref={input} id={id} type="file" accept={accept} hidden onChange={async (e) => { const el = e.currentTarget; if (el.files[0]) await onChange(e); el.value = ''; }} />
    </>
  );
}
