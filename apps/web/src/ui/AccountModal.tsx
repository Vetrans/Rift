import type { PublicUserDTO } from '@rift/shared';
import { X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api.js';

interface AccountModalProps {
  user: PublicUserDTO;
  onClose: () => void;
  onUserUpdated: (user: PublicUserDTO) => void;
  onDeleted: () => void;
}

export function AccountModal({ user, onClose, onUserUpdated, onDeleted }: AccountModalProps) {
  const [clanTag, setClanTag] = useState(user.clanTag);
  const [username, setUsername] = useState(user.username ?? '');
  const [confirmDel, setConfirmDel] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const winRatio = user.stats.gamesPlayed > 0 ? ((user.stats.wins / user.stats.gamesPlayed) * 100).toFixed(2) : '0.00';
  const kd = user.stats.deaths > 0 ? (user.stats.kills / user.stats.deaths).toFixed(3) : user.stats.kills.toFixed(3);

  const saveTag = async () => {
    try {
      const res = await api.setClanTag(clanTag);
      onUserUpdated(res.user);
      setMsg('Clan tag updated');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    }
  };

  const saveName = async () => {
    try {
      const res = await api.setUsername(username);
      onUserUpdated(res.user);
      setMsg('Username updated');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-white/10 bg-[#080b14]/95 p-6 shadow-2xl ring-1 ring-white/5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-black text-white">Stats for {user.username ?? user.email}</h3>
          <button aria-label="Close" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-sm">
          {[
            ['Games Played', user.stats.gamesPlayed],
            ['Total Wins', user.stats.wins],
            ['Win Ratio', `${winRatio}%`],
            ['Total Kills', user.stats.kills],
            ['Total Deaths', user.stats.deaths],
            ['K/D Ratio', kd],
            ['Headshots', user.stats.headshots],
            ['Account Created', new Date(user.createdAt).toLocaleDateString()]
          ].map(([k, v]) => (
            <div key={String(k)} className="flex justify-between rounded bg-white/5 px-3 py-2">
              <span className="text-slate-400">{k}</span>
              <span className="font-mono font-bold text-white">{v}</span>
            </div>
          ))}
        </div>

        <div className="mt-5 space-y-3 border-t border-white/10 pt-4">
          <div className="flex gap-2">
            <input
              value={clanTag}
              onChange={(e) => setClanTag(e.target.value)}
              maxLength={5}
              placeholder="Clan Tag (max 5)"
              className="flex-1 rounded border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
            <button onClick={saveTag} className="rounded bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20">
              Change Clan Tag
            </button>
          </div>
          <div className="flex gap-2">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={20}
              placeholder="Username"
              className="flex-1 rounded border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
            />
            <button onClick={saveName} className="rounded bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20">
              Change Username
            </button>
          </div>

          {!confirmDel ? (
            <button onClick={() => setConfirmDel(true)} className="w-full rounded bg-rose-500/20 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/30">
              Delete Account
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  await api.deleteAccount();
                  onDeleted();
                }}
                className="flex-1 rounded bg-rose-600 py-2 text-xs font-bold text-white"
              >
                Confirm Permanent Delete
              </button>
              <button onClick={() => setConfirmDel(false)} className="rounded bg-white/10 px-4 py-2 text-xs text-white">
                Cancel
              </button>
            </div>
          )}
        </div>
        {msg && <p className="mt-3 text-center text-xs text-sky-300">{msg}</p>}
      </div>
    </div>
  );
}
