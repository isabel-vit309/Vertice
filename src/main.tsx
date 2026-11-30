import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { aplicarTema, temaSalvo } from './services/theme';

// Abre já com o tema escolhido (evita piscar claro antes de ficar escuro).
aplicarTema(temaSalvo());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
