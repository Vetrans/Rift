import { Check, UserPlus, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { netClient, type PartyState } from '../game/netClient.js';
import { api } from '../lib/api.js';

export function FriendsDrawer({
  open,
  party,
  onClose
}: {
  open: boolean;
  party: PartyState | null;
  onClose: () => void;
}) {
  const [friends, setFriends] = useState<Array<{ id: string; username: string; online: boolean }>>([]);
  const [requests, setRequests] = useState<Array<{ fromId: string; username: string }>>([]);
  const [addName, setAddName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await api.getFriends();
      setFriends(res.friends);
      setRequests(res.requests);
    } catch {
      // ignore if offline or testing
    }
  };

  useEffect(() => {
    if (open) void load();
  }, [open]);

  if (!open) return null;

  const sendReq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addName.trim()) return;
    setMsg(null);
    try {
      await api.sendFriendRequest(addName.trim());
      setAddName('');
      setMsg('Invite sent');
    } catch (e2) {
      setMsg((e2 as Error).message);
    }
  };

  const respond = async (fromId: string, accept: boolean) => {
    await api.respondFriendRequest(fromId, accept);
    await load();
  };

  return (
    <div onClick={onClose} className="fixed inset-0 z-40 flex bg-black/75">
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-80 flex-col border-r border-[var(--rift-border-strong)] bg-[var(--rift-surface)] p-5 text-[var(--rift-text)]"
      >
      <div className="mb-4 flex items-center justify-between border-b border-[var(--rift-border)] pb-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[var(--rift-accent)]" />
          <h3 className="rift-display text-lg font-extrabold uppercase tracking-wider">Friends & Party</h3>
        </div>
        <button
          onClick={onClose}
          aria-label="Close"
          className="rift-btn inline-flex items-center gap-1 border border-[var(--rift-border)] bg-[var(--rift-surface-2)] px-2.5 py-1 text-[11px] font-bold uppercase text-[var(--rift-text-muted)] hover:border-[var(--rift-border-strong)] hover:text-[var(--rift-text)]"
        >
          <X className="h-3.5 w-3.5" />
          <span>Close</span>
        </button>
      </div>

      {/* Squad Join / Status */}
      <div className="rift-chamfer-sm mb-4 border border-[var(--rift-border)] bg-[var(--rift-bg)] p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--rift-accent)]">
            Squad ({party?.memberIds.length ?? 1}/4)
          </span>
          {party && (
            <span className="rift-mono text-[11px] text-[var(--rift-text-muted)]">
              CODE <strong className="text-[var(--rift-text)]">{party.code}</strong>
            </span>
          )}
        </div>
        <div className="mt-2.5 flex gap-1.5">
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            placeholder="Squad Code"
            className="rift-mono flex-1 border border-[var(--rift-border)] bg-[var(--rift-surface)] px-2.5 py-1.5 text-xs uppercase text-[var(--rift-text)] placeholder-[#4d586b] outline-none focus:border-[var(--rift-accent)]"
          />
          <button
            onClick={() => {
              if (joinCode.trim()) netClient.sendJson({ type: 'party_join', code: joinCode.trim().toUpperCase() });
            }}
            className="rift-btn bg-[var(--rift-accent)] px-3 py-1.5 text-[11px] font-extrabold uppercase text-[var(--rift-accent-ink)] hover:bg-[var(--rift-accent-hover)]"
          >
            Join
          </button>
        </div>
      </div>

      {/* Add Friend */}
      <form onSubmit={sendReq} className="mb-4 flex gap-1.5">
        <input
          value={addName}
          onChange={(e) => setAddName(e.target.value)}
          placeholder="Add by username"
          className="rift-mono flex-1 border border-[var(--rift-border)] bg-[var(--rift-bg)] px-2.5 py-1.5 text-xs text-[var(--rift-text)] placeholder-[#4d586b] outline-none focus:border-[var(--rift-accent)]"
        />
        <button
          type="submit"
          aria-label="Add"
          className="rift-btn inline-flex items-center gap-1 bg-[var(--rift-surface-2)] border border-[var(--rift-border)] px-3 text-xs font-extrabold uppercase text-[var(--rift-text)] hover:border-[var(--rift-accent)]"
        >
          <UserPlus className="h-3.5 w-3.5 text-[var(--rift-accent)]" />
        </button>
      </form>
      {msg && <div className="mb-3 text-[11px] font-semibold text-[var(--rift-accent)]">{msg}</div>}

      {/* Pending Requests */}
      {requests.length > 0 && (
        <div className="mb-4 space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--rift-text-muted)]">Incoming Requests</div>
          {requests.map((r) => (
            <div key={r.fromId} className="flex items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-bg)] px-2.5 py-1.5 text-xs">
              <span className="font-semibold">{r.username}</span>
              <div className="flex gap-1">
                <button
                  onClick={() => void respond(r.fromId, true)}
                  className="inline-flex items-center gap-1 bg-[var(--rift-ally)] px-2 py-0.5 text-[11px] font-bold text-[#080a0e]"
                >
                  <Check className="h-3 w-3" />
                  <span>Accept</span>
                </button>
                <button
                  onClick={() => void respond(r.fromId, false)}
                  className="border border-[var(--rift-border)] bg-[var(--rift-surface-2)] px-2 py-0.5 text-[11px] text-[var(--rift-text-muted)]"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1 space-y-1.5 overflow-y-auto text-xs">
        <div className="text-[10px] font-bold uppercase tracking-widest text-[var(--rift-text-muted)]">
          Friends ({friends.length})
        </div>
        {friends.map((f) => (
          <div key={f.id} className="flex items-center justify-between border border-[var(--rift-border)] bg-[var(--rift-bg)] px-3 py-2">
            <span className="font-semibold text-[var(--rift-text)]">{f.username}</span>
            <span className={`rift-mono text-[10px] font-bold uppercase ${f.online ? 'text-[var(--rift-ally)]' : 'text-[var(--rift-text-muted)]'}`}>
              {f.online ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}
