import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';

const akar = document.getElementById('akar');
if (!akar) throw new Error('Elemen #akar tidak ada.');
createRoot(akar).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
