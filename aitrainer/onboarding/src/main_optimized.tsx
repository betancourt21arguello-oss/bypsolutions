import React from 'react';
import { createRoot } from 'react-dom/client';
import AppOptimized from './App_optimized';
import './style_optimized.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppOptimized />
  </React.StrictMode>,
);