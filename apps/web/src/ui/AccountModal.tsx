import type { PublicUserDTO } from '@rift/shared';
import { Trash2, UserCheck, X } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api.js';

export function AccountModal({
  user,
  onClose,
  onUserUpdated,
  onDeleted
}: {
  user: PublicUserDTO;
  onClose: () => void;
  onUserUpdated: (u: PublicUserDTO) => void;
  onDeleted: () => void;
}) {
  const [username, setUsername] = useState(user.username ?? '');
  const [clanTag, setClanTag] = useState(user.clanTag ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      let nextUser = user;
      if (username.trim() !== (user.username ?? '')) {
        const res = await api.setUsername(username.trim());
        nextUser = res.user;
      }
      if (clanTag.trim() !== (user.clanTag ?? '')) {
        const res = await api.setClanTag(clanTag.trim());
        nextUser = res.user;
      }
      onUserUpdated(nextUser);
      onClose();
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteAccount();
      onDeleted();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  const kd = (user.stats.kills / Math.max(1, user.stats.deaths)).toFixed(2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="rift-chamfer-lg w-full max-w-md border border-[var(--rift-border-strong)] bg-[var(--rift-surface)] p-6 text-[var(--rift-text)]">
        <div className="mb-5 flex items-center justify-between border-b border-[var(--rift-border)] pb-3">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[var(--rift-accent)]" />
            <h2 className="rift-display text-xl font-extrabold uppercase tracking-wider">ACCOUNT PROFILE</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rift-btn inline-flex items-center gap-1 border border-[var(--rift-border)] bg-[var(--rift-surface-2)] px-2.5 py-1 text-xs font-bold uppercase text-[var(--rift-text-muted)] hover:border-[var(--rift-border-strong)] hover:text-[var(--rift-text)]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Close</span>
          </button>
        </div>

        <div className="mb-5 border border-[var(--rift-border)] bg-[var(--rift-bg)] p-3.5 text-xs">
          <div className="text-[11px] font-bold uppercase tracking-widest text-[var(--rift-accent)]">
            Stats for {user.username}
          </div>
          <div className="rift-mono mt-0.5 text-[11px] text-[var(--rift-text-muted)]">{user.email}</div>
          <div className="mt-3 grid grid-cols-4 gap-2 border-t border-[var(--rift-border)] pt-3">
            <StatCell label="Kills" value={user.stats.kills} />
            <StatCell label="Deaths" value={user.stats.deaths} />
            <StatCell label="K/D" value={kd} />
            <StatCell label="Wins" value={user.stats.wins} />
          </div>
        </div>

        <form onSubmit={save} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-[var(--rift-text-muted)]">
              Callsign
            </label>
            <input
              required
              minLength={3}
              maxLength={16}
              pattern="[a-zA-Z0-9_]+"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="rift-mono w-full border border-[var(--rift-border)] bg-[var(--rift-bg)] px-3 py-2 text-[var(--rift-text)] outline-none focus:border-[var(--rift-accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-[var(--rift-text-muted)]">
              Clan Tag
            </label>
            <input
              maxLength={4}
              value={clanTag}
              onChange={(e) => setClanTag(e.target.value.toUpperCase())}
              className="rift-mono w-full border border-[var(--rift-border)] bg-[var(--rift-bg)] px-3 py-2 uppercase text-[var(--rift-text)] outline-none focus:border-[var(--rift-accent)]"
            />
          </div>
          <button
            disabled={busy}
            className="rift-chamfer-sm rift-btn rift-display w-full bg-[var(--rift-accent)] py-2.5 text-sm font-extrabold uppercase tracking-[0.18em] text-[var(--rift-accent-ink)] hover:bg-[var(--rift-accent-hover)] disabled:opacity-50"
          >
            {busy ? 'SAVING...' : 'SAVE PROFILE'}
          </button>
        </form>

        {err && <p className="mt-3 text-xs font-semibold text-[var(--rift-danger)]">{err}</p>}

        <div className="mt-6 border-t border-[var(--rift-border)] pt-4">
          {!confirmDelete ? (
            <button
              onClick={() => setConfirmDelete(true)}
              className="rift-btn inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--rift-danger)] hover:opacity-80"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Account</span>
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 border border-[var(--rift-danger)] bg-[#240d10] p-2.5">
              <button
                onClick={remove}
                disabled={busy}
                className="rift-btn bg-[var(--rift-danger)] px-3 py-1.5 text-xs font-extrabold uppercase text-white hover:opacity-90"
              >
                Confirm Permanent Delete
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="border border-[var(--rift-border)] bg-[var(--rift-surface-2)] px-3 py-1.5 text-xs font-bold uppercase text-[var(--rift-text)] hover:border-[var(--rift-border-strong)]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCell({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--rift-text-muted)]">{label}</div>
      <div className="rift-display rift-num text-lg font-bold text-[var(--rift-text)]">{value}</div>
    </div>
  );
}
