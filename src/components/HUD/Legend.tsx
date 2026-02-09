import { Info } from 'lucide-react';

export function Legend() {
  return (
    <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-4 shadow-2xl">
      <div className="flex items-center gap-2 mb-4">
        <Info className="w-4 h-4 text-white/40" />
        <span className="text-white/60 text-xs uppercase tracking-wider">Legend</span>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 rounded-full bg-gradient-to-br from-cyan-400 to-cyan-600 shadow-lg shadow-cyan-500/30" />
          <div>
            <p className="text-white/80 text-xs font-medium">Price Orb</p>
            <p className="text-white/40 text-[10px]">Live Bitcoin price</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-4 h-4 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 shadow-lg shadow-amber-500/30" />
          <div>
            <p className="text-white/80 text-xs font-medium">Equilibrium Orb</p>
            <p className="text-white/40 text-[10px]">Dynamic VWAP mean</p>
          </div>
        </div>

        <div className="border-t border-white/10 pt-3 mt-3">
          <p className="text-white/40 text-[10px] leading-relaxed">
            Orbs converge when price approaches equilibrium. Flash signals indicate high-probability mean reversion points for scalping.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="text-center">
            <div className="w-full h-1 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 mb-1" />
            <span className="text-white/40 text-[9px]">Low Dev</span>
          </div>
          <div className="text-center">
            <div className="w-full h-1 rounded-full bg-gradient-to-r from-amber-400 to-cyan-500 mb-1" />
            <span className="text-white/40 text-[9px]">Medium</span>
          </div>
          <div className="text-center">
            <div className="w-full h-1 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 mb-1" />
            <span className="text-white/40 text-[9px]">High Dev</span>
          </div>
        </div>
      </div>
    </div>
  );
}
