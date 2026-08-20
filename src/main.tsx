import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { SnakeGame } from './SnakeGame';

createRoot(document.getElementById('root')!).render(<StrictMode><SnakeGame /></StrictMode>);
