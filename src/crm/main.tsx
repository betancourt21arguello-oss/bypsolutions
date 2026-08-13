import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import CrmApp from './App';
import { AuthProvider } from './hooks/useAuth';

createRoot(document.getElementById('crm-root')!).render(
  <StrictMode>
    <AuthProvider>
      <CrmApp />
    </AuthProvider>
  </StrictMode>
);
