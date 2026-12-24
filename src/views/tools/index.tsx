import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { S } from '@/lib/engine';
import { isTool, type ToolId } from './labels';
import type { ToolProps } from './shared';

/* Each tool loads the first time it is opened, so chat stays quick to start. */
const VIEWS: Record<ToolId, LazyExoticComponent<ComponentType<ToolProps>>> = {
  tasks: lazy(() => import('./Tasks')), docs: lazy(() => import('./Docs')), sheets: lazy(() => import('./Sheets')), calendar: lazy(() => import('./Calendar')),
  draw: lazy(() => import('./Draw')), split: lazy(() => import('./Split')), feed: lazy(() => import('./Feed')), games: lazy(() => import('./Games')),
  beats: lazy(() => import('./Beats')), code: lazy(() => import('./Code')), cards: lazy(() => import('./Cards')), habits: lazy(() => import('./Habits')),
  focus: lazy(() => import('./Focus')), files: lazy(() => import('./Files')), toolbox: lazy(() => import('./Toolbox')),
};
export default function Tool({ id }: { id: string }) {
  if (!isTool(id)) return null;
  const View = VIEWS[id];
  return <Suspense fallback={<p className="p-6 text-muted-foreground">Opening…</p>}><View key={id + S.tool.space} s={S.tool.space} /></Suspense>;
}
