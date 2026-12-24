import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './index.css';
const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
// lets Dua be installed and opened offline
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch((e) => console.error(e)); });
