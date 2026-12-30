import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/app.css';
import './styles/quiz.css';
import './styles/learn.css';
import App from './App';
import { pinViewport } from './lib/pinViewport';
import { watchInputMode } from './utils/inputMode';

pinViewport();
watchInputMode();

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App />
    </StrictMode>,
);
