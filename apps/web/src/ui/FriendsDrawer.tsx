import { UserPlus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PartyState } from '../game/netClient.js';
import { netClient } from '../game/netClient.js';
import { api } from '../lib/api.js';

interface FriendsDrawerProps {
  open: boolean;
  party: PartyState | null;
  onClose: () => void;
}

export function FriendsDrawer({ open, party, onClose }: FriendsDrawerProps) {
  const [friends, setFriends] = useState<Array<{ id: string; username: string; online: boolean }>>([]);
  const [requests, setRequests] = useState<Array<{ fromId: string; username: string }>>([]);
  const [addName, setAddName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = () => {
    void api
      .getFriends()
      .then((res) => {
        setFriends(res.friends);
        setRequests(res.requests);
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (open) refresh();
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-y-0 left-0 z-50 flex w-80 flex-col border-r border-white/10 bg-[#070a12]/95 p-5 shadow-2xl backdrop-blur-xl">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-black text-white">Friends &amp; Party</h3>
        <button aria-label="Close" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white">
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Party Box */}
      <div className="mb-4 rounded-lg border border-violet-500/30 bg-violet-500/10 p-3 text-xs">
        <div className="flex items-center justify-between font-bold text-white">
          <span>Your Squad - {party?.memberIds.length ?? 1}/4</span>
          <span className="font-mono text-cyan-300">Code: {party?.code ?? '---'}</span>
        </div>
        <div className="mt-2 flex gap-1.5">
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Squad Code"
            className="flex-1 rounded border border-white/10 bg-black/45 px-2 py-1.5 text-white outline-none focus:border-cyan-400"
          />
          <button
            onClick={() => {
              if (joinCode.trim()) netClient.sendJson({ type: 'party_join', code: joinCode.trim() });
            }}
            className="rounded bg-gradient-to-r from-cyan-400 to-violet-500 px-3 py-1.5 font-black text-slate-950"
          >
            Join
          </button>
        </div>
      </div>

      {/* Add Friend */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setMsg(null);
          try {
            await api.sendFriendRequest(addName.trim());
            setAddName('');
            setMsg('Request sent!');
          } catch (err) {
            setMsg(err instanceof Error ? err.message : 'Failed');
          }
        }}
        className="mb-4 flex gap-1.5"
      >
        <input
          value={addName}
          onChange={(e) => setAddName(e.target.value)}
          placeholder="Add by username"
          className="flex-1 rounded border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white outline-none"
        />
        <button type="submit" className="rounded bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950">
          <UserPlus className="h-4 w-4" />
        </button>
      </form>

      {msg && <p className="mb-2 text-xs text-sky-300">{msg}</p>}

      {requests.length > 0 && (
        <div className="mb-3 space-y-1.5">
          <div className="text-[10px] font-bold uppercase text-amber-300">Incoming Requests</div>
          {requests.map((r) => (
            <div key={r.fromId} className="flex items-center justify-between rounded bg-white/5 px-3 py-1.5 text-xs">
              <span className="font-bold text-white">{r.username}</span>
              <div className="flex gap-1">
                <button
                  onClick={async () => {
                    await api.respondFriendRequest(r.fromId, true);
                    refresh();
                  }}
                  className="rounded bg-emerald-500 px-2 py-0.5 font-bold text-slate-950"
                >
                  Accept
                </button>
                <button
                  onClick={async () => {
                    await api.respondFriendRequest(r.fromId, false);
                    refresh();
                  }}
                  className="rounded bg-rose-500/40 px-2 py-0.5 text-white"
                >
                  X
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1 space-y-1.5 overflow-y-auto text-xs">
        <div className="text-[10px] font-bold uppercase text-slate-400">Friends ({friends.length})</div>
        {friends.map((f) => (
          <div key={f.id} className="flex items-center justify-between rounded bg-white/5 px-3 py-2">
            <span className="font-semibold text-white">{f.username}</span>
            <span className={f.online ? 'text-emerald-400' : 'text-slate-500'}>{f.online ? 'Online' : 'Offline'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
