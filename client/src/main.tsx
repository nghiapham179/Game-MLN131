import { createRoot } from 'react-dom/client';
import './index.css';
import Host from './pages/Host';
import Play from './pages/Play';
import Screen from './pages/Screen';

const path = window.location.pathname.replace(/\/+$/, '');
const Page = path === '/screen' ? Screen : path === '/host' ? Host : Play;

createRoot(document.getElementById('root')!).render(<Page />);
