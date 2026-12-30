import { createRoot } from 'react-dom/client';
import '@fontsource-variable/outfit';
import '@fontsource-variable/jetbrains-mono';
import './styles/base.css';
import './styles/game.css';
import './styles/board.css';
import './styles/home.css';
import './styles/online.css';
import './styles/modals.css';
import App from './App';

createRoot(document.getElementById('root')!).render(<App />);
