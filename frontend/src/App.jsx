import { useEffect, useState } from 'react';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

export default function App() {
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    let active = true;

    async function checkHealth() {
      try {
        const res = await fetch(`${API_BASE_URL}/api/health`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (active) {
          setStatus(data?.status === 'ok' ? 'connected' : 'offline');
        }
      } catch {
        if (active) {
          setStatus('offline');
        }
      }
    }

    checkHealth();
    return () => {
      active = false;
    };
  }, []);

  const isConnected = status === 'connected';
  const label =
    status === 'checking'
      ? 'Checking backend...'
      : isConnected
        ? 'Backend Connected'
        : 'Backend Offline';

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm px-8 py-6 text-center space-y-3">
        <h1 className="text-xl font-semibold text-slate-900">Margaret Care Sim</h1>
        <p className="text-sm text-slate-500">Phase 0 Wireup</p>
        <div
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium ${
            status === 'checking'
              ? 'bg-slate-100 text-slate-600'
              : isConnected
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              status === 'checking'
                ? 'bg-slate-400'
                : isConnected
                  ? 'bg-emerald-500'
                  : 'bg-rose-500'
            }`}
          />
          {label}
        </div>
      </div>
    </main>
  );
}
