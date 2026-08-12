import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import CrmApp from './App';

createRoot(document.getElementById('crm-root')!).render(
  <StrictMode>
    <CrmApp />
  </StrictMode>
);
