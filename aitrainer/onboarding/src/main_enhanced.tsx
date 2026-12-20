import React from 'react';
import { createRoot } from 'react-dom/client';
import AppEnhanced from './App_enhanced';
import './style_enhanced.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppEnhanced />
  </React.StrictMode>,
);