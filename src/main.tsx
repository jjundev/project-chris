import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/global.css';
import { setCustomFetchTransport } from '@/core/network/httpClient';
import { mockFetchTransport } from '@/core/network/mockServer';
import { App } from '@/app/App';

// Use mock API transport in standalone frontend mode unless explicitly configured for live backend
if (import.meta.env.VITE_API_MODE !== 'live') {
  setCustomFetchTransport(mockFetchTransport);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
