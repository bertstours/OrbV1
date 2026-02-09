import { useEffect, useRef, useState } from 'react';

interface RhythmEvent {
    id: string;
    type: 'STRINGS' | 'BRASS' | 'WOODWINDS' | 'PERCUSSION' | 'HARMONY';
    x: number;
    value: number;
    color: string;
}

interface MarketRhythmStreamProps {
    price: number;
    phi: number;
    timeframePredictions: any;
    isHarmony: boolean;
}

export const MarketRhythmStream = ({ price, phi, timeframePredictions, isHarmony }: MarketRhythmStreamProps) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [events, setEvents] = useState<RhythmEvent[]>([]);
    const lastPriceRef = useRef(price);
    const historyRef = useRef<{ price: number, time: number }[]>([]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let animationFrame: number;
        const render = () => {
            const width = canvas.width;
            const height = canvas.height;
            ctx.clearRect(0, 0, width, height);

            // Draw Background Grid
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
            ctx.lineWidth = 1;
            for (let i = 0; i < width; i += 50) {
                ctx.beginPath();
                ctx.moveTo(i, 0);
                ctx.lineTo(i, height);
                ctx.stroke();
            }

            // Draw Price Flow (Running Ticker)
            if (historyRef.current.length > 1) {
                ctx.beginPath();
                ctx.strokeStyle = phi > 0 ? 'rgba(52, 211, 153, 0.6)' : phi < 0 ? 'rgba(251, 113, 133, 0.6)' : 'rgba(6, 182, 212, 0.5)';
                ctx.lineWidth = 2;

                const now = Date.now();
                const visibleWindow = 10000; // 10 seconds

                historyRef.current.forEach((point, i) => {
                    const elapsed = now - point.time;
                    const x = width - (elapsed / visibleWindow) * width;

                    // Normalize price to height
                    const y = height / 2 - (point.price - price) * 2;

                    if (i === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                });
                ctx.stroke();
            }

            // Draw Events (Activated Instruments)
            events.forEach(event => {
                const elapsed = Date.now() - Number(event.id);
                const x = width - (elapsed / 10000) * width;
                if (x < 0) return;

                ctx.fillStyle = event.color;
                ctx.shadowBlur = 10;
                ctx.shadowColor = event.color;

                if (event.type === 'HARMONY') {
                    ctx.beginPath();
                    ctx.arc(x, height / 2, 8, 0, Math.PI * 2);
                    ctx.fill();
                    // Draw harmony ring
                    ctx.strokeStyle = '#FFFFFF';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                } else {
                    const size = 4 + event.value * 10;
                    ctx.fillRect(x - size / 2, height / 2 + (event.type === 'BRASS' ? -40 : event.type === 'STRINGS' ? 40 : 0) - size / 2, size, size);
                }

                ctx.shadowBlur = 0;
            });

            animationFrame = requestAnimationFrame(render);
        };

        render();
        return () => cancelAnimationFrame(animationFrame);
    }, [price, events]);

    // Handle new price points and events
    useEffect(() => {
        const now = Date.now();
        historyRef.current.push({ price, time: now });
        if (historyRef.current.length > 200) historyRef.current.shift();

        // Trigger events based on concurrent logic
        const newEvents: RhythmEvent[] = [];

        // Percussion on every significant move
        if (Math.abs(price - lastPriceRef.current) > 2) {
            newEvents.push({
                id: now.toString(),
                type: 'PERCUSSION',
                x: 1,
                value: 0.5,
                color: '#94a3b8'
            });
        }

        // Brass on 1m tension
        if (timeframePredictions['1m']?.phi > 0.0005) {
            newEvents.push({
                id: (now + 1).toString(),
                type: 'BRASS',
                x: 1,
                value: timeframePredictions['1m'].phi * 2000,
                color: '#fb7185'
            });
        }

        // Harmony event
        if (isHarmony) {
            newEvents.push({
                id: (now + 2).toString(),
                type: 'HARMONY',
                x: 1,
                value: 1,
                color: '#FFD700'
            });
        }

        if (newEvents.length > 0) {
            setEvents(prev => [...prev, ...newEvents].slice(-50));
        }

        lastPriceRef.current = price;
    }, [price, timeframePredictions, isHarmony]);

    return (
        <div className="relative w-full h-40 bg-black/60 rounded-3xl border border-white/10 overflow-hidden group">
            <div className="absolute top-4 left-6 flex items-center gap-3 z-10">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">Vertical Veracity Stream</span>
            </div>

            <canvas
                ref={canvasRef}
                width={1200}
                height={160}
                className="w-full h-full"
            />

            {/* Labels for "Instruments" */}
            <div className="absolute inset-y-0 left-0 w-32 pointer-events-none flex flex-col justify-between py-4 px-6 text-[8px] font-black text-slate-700 uppercase tracking-widest bg-gradient-to-r from-black to-transparent">
                <div>Brass Logic</div>
                <div className="text-cyan-500/50">Price Pulse</div>
                <div>Strings Logic</div>
            </div>

            {/* Scanline Effect */}
            <div className="absolute inset-0 bg-scanline pointer-events-none opacity-10" />
        </div>
    );
};
