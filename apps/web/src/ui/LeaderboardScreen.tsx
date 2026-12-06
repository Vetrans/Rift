import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

export function LeaderboardScreen() {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'all'>('all');
  const [metric, setMetric] = useState<'kills' | 'wins'>('kills');
  const [page, setPage] = useState(0);
  const [entries, setEntries] = useState<Array<{ rank: number; username: string; kills: number; wins: number }>>([]);

  useEffect(() => {
    void api
      .getLeaderboard(period, metric, page)
      .then((res) => setEntries(res.entries))
      .catch(() => setEntries([]));
  }, [period, metric, page]);

  return (
    <div className="mx-auto max-w-3xl rounded-xl border border-white/15 bg-slate-900/90 p-6 backdrop-blur-md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {(['daily', 'weekly', 'all'] as const).map((p) => (
            <button
              key={p}
              onClick={() => {
                setPage(0);
                setPeriod(p);
              }}
              className={`rounded px-3 py-1.5 text-xs font-bold uppercase ${
                period === p ? 'bg-sky-500 text-white' : 'bg-white/10 text-slate-300'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {(['kills', 'wins'] as const).map((m) => (
            <button
              key={m}
              onClick={() => {
                setPage(0);
                setMetric(m);
              }}
              className={`rounded px-3 py-1.5 text-xs font-bold uppercase ${
                metric === m ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-slate-950/60">
        {entries.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No ranked public match records yet for this period.</div>
        ) : (
          entries.map((row) => (
            <div key={row.rank} className="flex items-center justify-between px-4 py-2.5 text-sm">
              <div className="flex items-center gap-3">
                <span className="w-8 font-mono text-xs text-slate-400">#{row.rank}</span>
                <span className="font-bold text-white">{row.username}</span>
              </div>
              <span className="font-mono font-bold text-sky-300">
                {metric === 'kills' ? `${row.kills} kills` : `${row.wins} wins`}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="mt-3 flex justify-center gap-3">
        <button disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} className="rounded bg-white/10 p-1.5 text-white disabled:opacity-30">
          <ChevronUp className="h-4 w-4" />
        </button>
        <button disabled={entries.length < 20} onClick={() => setPage((p) => p + 1)} className="rounded bg-white/10 p-1.5 text-white disabled:opacity-30">
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
