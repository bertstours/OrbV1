import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        error: null
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('Uncaught error:', error, errorInfo);
    }

    public render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-black flex items-center justify-center p-8">
                    <div className="max-w-md w-full bg-rose-500/10 border-2 border-rose-500 rounded-2xl p-8 text-center">
                        <h1 className="text-2xl font-black text-rose-500 mb-4 uppercase">System Malfunction</h1>
                        <p className="text-sm text-rose-400 font-mono mb-6">
                            The Orbital UI encountered a fatal terminal error. Attempting stabilization...
                        </p>
                        <div className="p-4 bg-black/40 rounded border border-rose-500/30 mb-6 font-mono text-[10px] text-left text-rose-300 overflow-auto max-h-32">
                            {this.state.error?.message}
                        </div>
                        <button
                            onClick={() => window.location.reload()}
                            className="px-6 py-2 bg-rose-500 text-white font-black rounded-full hover:bg-rose-600 transition-colors uppercase text-sm"
                        >
                            Reboot Engine
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
