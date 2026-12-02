import { createRoot } from 'react-dom/client';
import './index.css';
import Show from './pages/Show';

// Game show chạy trên một màn hình: mọi đường dẫn (/, /screen…) đều mở cùng một trang.
createRoot(document.getElementById('root')!).render(<Show />);
