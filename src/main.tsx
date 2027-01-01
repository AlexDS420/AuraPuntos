import {createRoot} from 'react-dom/client';
import { lazy, Suspense } from 'react';
import App from './App.tsx';
import './index.css';
import './dashboard.css';

const SuperadminView = lazy(() => import('./components/SuperadminView.tsx'));
const isSuperadmin = window.location.pathname.replace(/\/+$/, '') === '/superadmin';

createRoot(document.getElementById('root')!).render(isSuperadmin ? (
  <Suspense fallback={<p role="status" className="p-6">Cargando administración…</p>}><SuperadminView /></Suspense>
) : <App />);
