import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/global.css';
import { setCustomFetchTransport } from '@/core/network/httpClient';
import { createLiveFetchTransport } from '@/core/network/liveAdapter';
import { mockFetchTransport } from '@/core/network/mockServer';
import { App } from '@/app/App';

// Connect to live backend via adapter transport when VITE_API_MODE=live; otherwise stay in mock mode
if (import.meta.env.VITE_API_MODE === 'live') {
  setCustomFetchTransport(createLiveFetchTransport(), 'live');
} else {
  setCustomFetchTransport(mockFetchTransport, 'mock');
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
