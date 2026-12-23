import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './index.css';
const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
