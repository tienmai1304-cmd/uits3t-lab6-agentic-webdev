import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

// React 19 root: ReactDOM.render was removed, createRoot is the only mount API.
const container = document.getElementById('root');
if (!container) throw new Error('Root container #root missing');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
