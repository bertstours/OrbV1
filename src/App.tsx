import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage';
import { NanoDashboard } from './pages/NanoDashboard';
import { OrbitalDashboard } from './pages/OrbitalDashboard';
import { AdminControlPanel } from './pages/AdminControlPanel';
import { AssetManagementPanel } from './pages/AssetManagementPanel';
import { IntelligenceCenter } from './pages/IntelligenceCenter';
import { AuditExplorer } from './pages/AuditExplorer';
import { ResearchUnit } from './pages/ResearchUnit';
import { PriceSynthesizer } from './pages/MarketSynthesizer';
import { TradingStation } from './pages/TradingStation';
import { useAuth } from './contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';

function LoginWrapper() {
  const navigate = useNavigate();
  return (
    <LoginPage
      onBack={() => navigate('/')}
      onSuccess={() => navigate('/admin')}
    />
  );
}

function App() {
  const { user, isLoading } = useAuth();
  const [panicLoading, setPanicLoading] = useState(true);

  useEffect(() => {
    console.log('[App] Auth State:', { isLoading, hasUser: !!user });
    // Force a 500ms minimum display to stabilize layout
    const timer = setTimeout(() => setPanicLoading(false), 500);
    return () => clearTimeout(timer);
  }, [isLoading, user]);

  if (isLoading && panicLoading) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-4">
        <div className="w-12 h-12 border-4 border-cyan-500/30 border-t-cyan-500 rounded-full animate-spin" />
        <div className="text-cyan-500 text-xs font-black tracking-[0.5em] uppercase animate-pulse">
          Initializing Orbital Cluster...
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginWrapper />} />
        <Route path="/" element={<NanoDashboard />} />
        <Route path="/orbital" element={<OrbitalDashboard />} />
        <Route
          path="/admin"
          element={user ? <AdminControlPanel /> : <Navigate to="/login" />}
        />
        <Route
          path="/admin/assets"
          element={user ? <AssetManagementPanel /> : <Navigate to="/login" />}
        />
        <Route
          path="/admin/research"
          element={user ? <ResearchUnit /> : <Navigate to="/login" />}
        />
        <Route
          path="/admin/intelligence"
          element={user ? <IntelligenceCenter /> : <Navigate to="/login" />}
        />
        <Route
          path="/admin/audit"
          element={user ? <AuditExplorer /> : <Navigate to="/login" />}
        />
        <Route
          path="/admin/synth"
          element={user ? <PriceSynthesizer /> : <Navigate to="/login" />}
        />
        <Route
          path="/admin/terminal"
          element={user ? <TradingStation /> : <Navigate to="/login" />}
        />
        {/* Catch-all for accidental breaks */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
