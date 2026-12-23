import 'react';

declare module 'react' {
  interface CSSProperties {
    [variable: `--${string}`]: string | number | undefined;
  }
}
declare global {
  interface Window {
    COMMONS_RELAYS?: string[]; // test hook: use your own Nostr relays
  }
}
