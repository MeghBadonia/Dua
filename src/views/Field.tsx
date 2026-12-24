import type { ReactNode } from 'react';

export default function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1.5"><span className="block text-sm leading-none font-medium">{label}</span>{children}</label>;
}
