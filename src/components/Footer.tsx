import { Link } from 'react-router-dom';
import { Settings, Activity, Shield } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const ADMIN_EMAIL = 'babar.by@gmail.com';

export const Footer = () => {
  const { user } = useAuth();
  const isAdmin = user?.email === ADMIN_EMAIL;

  return (
    <footer className="mt-auto border-t border-white/10 bg-black/40 pt-8 pb-12">
      <div className="max-w-[1920px] mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex flex-wrap items-center justify-center md:justify-start gap-6 text-[11px] font-bold text-slate-500 uppercase tracking-widest">
          <span className="flex items-center gap-2 text-cyan-400">
            <Activity className="w-3.5 h-3.5" />
            ORBITAL AI
          </span>
          <span>Binance Real-Time Data</span>
          <span>NANO/MIDI/DEEP Hierarchy</span>
          <span>Self-Training Model</span>
        </div>

        <div className="flex items-center gap-6">
          <Link
            to="/admin"
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${isAdmin
              ? 'bg-amber-500/10 border border-amber-500/20 text-amber-500'
              : 'bg-white/5 border border-white/10 text-slate-500 hover:text-white'
              }`}
          >
            <Shield className="w-3.5 h-3.5" />
            {isAdmin ? 'Admin Panel' : 'Admin Auth'}
          </Link>
          <Link
            to="/orbital"
            className="flex items-center gap-2 text-slate-500 text-[10px] font-black uppercase tracking-widest hover:text-white transition-colors"
          >
            <Settings className="w-3.5 h-3.5" />
            Core Dashboard
          </Link>
        </div>
      </div>

      <div className="mt-8 border-t border-white/5 pt-6 px-4">
        <p className="text-[11px] text-center text-slate-500 font-bold tracking-[0.3em] uppercase max-w-4xl mx-auto leading-relaxed">
          Do Your Own Research. This application and its contents are not investment advice.
          The Orbital AI engine is a mathematical model and does not guarantee market performance.
        </p>
      </div>
    </footer>
  );
};
