import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import CrmApp from './App';
import { CampaignProvider } from './hooks/useCampaign';

createRoot(document.getElementById('crm-root')!).render(
  <StrictMode>
    <CampaignProvider>
      <CrmApp />
    </CampaignProvider>
  </StrictMode>
);
