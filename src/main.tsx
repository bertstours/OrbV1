import React, { StrictMode, useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThirdwebProvider } from "@thirdweb-dev/react";
import App from './App.tsx';
import './index.css';
import { getAdminCredentials } from './lib/supabase';

// Using a placeholder client ID for now. User will need to provide their own in production.
const DEFAULT_CLIENT_ID = import.meta.env.VITE_THIRDWEB_CLIENT_ID || "orbital-placeholder-id";

const DynamicThirdwebProvider = ({ children }: { children: React.ReactNode }) => {
  const [clientId, setClientId] = useState(DEFAULT_CLIENT_ID);

  useEffect(() => {
    const fetchId = async () => {
      try {
        const creds = await getAdminCredentials();
        const savedId = creds.find(c => c.key_name === 'THIRDWEB_CLIENT_ID')?.key_value;
        if (savedId) setClientId(savedId);
      } catch (e) {
        console.warn('[Thirdweb] Failed to fetch dynamic client ID, using default.');
      }
    };
    fetchId();
  }, []);

  return (
    <ThirdwebProvider clientId={clientId}>
      {children}
    </ThirdwebProvider>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <DynamicThirdwebProvider>
          <App />
        </DynamicThirdwebProvider>
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>
);
