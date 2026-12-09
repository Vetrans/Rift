import type { PublicUserDTO } from '@rift/shared';
import { Canvas } from '@react-three/fiber';
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BlurredArenaDiorama } from '../game/LobbyBackdrop.js';
import { api, setAuthToken } from '../lib/api.js';
import { RiftWordmark } from './RiftLogo.js';

interface AuthGateProps {
  user: PublicUserDTO | null;
  onAuthenticated: (user: PublicUserDTO) => void;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (cfg: { client_id: string; callback: (r: { credential: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function AuthGate({ user, onAuthenticated }: AuthGateProps) {
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState(user?.username ?? '');
  const [clanTag, setClanTag] = useState(user?.clanTag ?? '');

  useEffect(() => {
    if (user) return;
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;

    let cancelled = false;
    const init = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return false;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          setBusy(true);
          setError(null);
          try {
            const res = await api.googleLogin(credential);
            setAuthToken(res.token);
            onAuthenticated(res.user);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        width: 320,
        text: 'signin_with',
        shape: 'rectangular'
      });
      return true;
    };

    if (!init()) {
      const id = setInterval(() => {
        if (init()) clearInterval(id);
      }, 250);
      return () => {
        cancelled = true;
        clearInterval(id);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [user, onAuthenticated]);

  const submitUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let res = await api.setUsername(username.trim());
      if (clanTag.trim()) {
        res = await api.setClanTag(clanTag.trim());
      }
      onAuthenticated(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-[var(--rift-bg)] text-[var(--rift-text)]">
      {/* Full-bleed 3D hangar background */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <Canvas
          shadows
          dpr={[1, 1.5]}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05
          }}
          camera={{ position: [-0.9, 1.18, 3.35], fov: 42 }}
        >
          <BlurredArenaDiorama lookY={1.35} lookZ={-10} />
        </Canvas>
      </div>

      {/* Left-to-right solid dark vignette scrim — no blur */}
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background: 'linear-gradient(90deg, rgba(8,10,14,0.96) 0%, rgba(8,10,14,0.82) 38%, rgba(8,10,14,0.22) 100%)'
        }}
      />

      {/* Left-aligned Tactical Entry Rail */}
      <aside className="relative z-10 flex h-full w-full max-w-[440px] flex-col justify-between border-r border-[var(--rift-border)] bg-[var(--rift-bg-overlay)] px-8 py-9">
        <div>
          <div className="mb-8 flex items-center justify-between border-b border-[var(--rift-border)] pb-5">
            <RiftWordmark size="lg" />
            <span className="rift-mono border border-[var(--rift-border)] bg-[var(--rift-surface)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--rift-text-muted)]">
              BUILD 1.0
            </span>
          </div>

          <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--rift-accent)]">
            3D Tactical Arena FPS
          </div>
          <h1 className="rift-display text-3xl font-extrabold uppercase tracking-wider text-[var(--rift-text)]">
            {user ? 'Callsign Assignment' : 'Operator Sign-In'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--rift-text-muted)]">
            {user
              ? 'Lock your permanent combat callsign before entering the match briefing.'
              : 'Verified Google Email required to deploy. Your stats, loadout, and keybinds sync automatically.'}
          </p>

          <div className="mt-7">
            {!user ? (
              <div className="space-y-4">
                <div className="rift-chamfer-sm border border-[var(--rift-border)] bg-[var(--rift-surface)] p-4">
                  <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--rift-text)]">
                    <Lock className="h-3.5 w-3.5 text-[var(--rift-accent)]" />
                    <span>Google Identity Gate</span>
                  </div>
                  <div ref={googleBtnRef} className="min-h-[44px] flex items-center" />
                </div>

                {!import.meta.env.VITE_GOOGLE_CLIENT_ID && (
                  <p className="border border-[var(--rift-border)] bg-[var(--rift-surface)] px-3 py-2 text-[11px] text-[var(--rift-text-muted)]">
                    Set <span className="rift-mono text-[var(--rift-accent)]">VITE_GOOGLE_CLIENT_ID</span> in env to enable Google Sign-In.
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2 pt-2 text-[10px] uppercase tracking-wider text-[var(--rift-text-muted)]">
                  <div className="border border-[var(--rift-border)] bg-[var(--rift-surface)] px-2.5 py-2">
                    <div className="font-bold text-[var(--rift-text)]">60Hz</div>
                    <div>Authoritative</div>
                  </div>
                  <div className="border border-[var(--rift-border)] bg-[var(--rift-surface)] px-2.5 py-2">
                    <div className="font-bold text-[var(--rift-text)]">2 Maps</div>
                    <div>Factory / Yard</div>
                  </div>
                  <div className="border border-[var(--rift-border)] bg-[var(--rift-surface)] px-2.5 py-2">
                    <div className="font-bold text-[var(--rift-text)]">4 Classes</div>
                    <div className="whitespace-nowrap">AR · SMG · AWP</div>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={submitUsername} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-[var(--rift-text-muted)]">
                    Callsign (3–16 chars)
                  </label>
                  <input
                    required
                    minLength={3}
                    maxLength={16}
                    pattern="[a-zA-Z0-9_]+"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="OPERATOR_TAG"
                    className="rift-mono w-full border border-[var(--rift-border-strong)] bg-[var(--rift-surface)] px-3.5 py-2.5 text-sm font-semibold text-[var(--rift-text)] placeholder-[#4d586b] outline-none transition-colors focus:border-[var(--rift-accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-[var(--rift-text-muted)]">
                    Clan Tag (Optional, 2–4 chars)
                  </label>
                  <input
                    maxLength={4}
                    value={clanTag}
                    onChange={(e) => setClanTag(e.target.value.toUpperCase())}
                    placeholder="RFT"
                    className="rift-mono w-full border border-[var(--rift-border)] bg-[var(--rift-surface)] px-3.5 py-2.5 text-sm uppercase text-[var(--rift-text)] placeholder-[#4d586b] outline-none transition-colors focus:border-[var(--rift-accent)]"
                  />
                </div>
                <button
                  disabled={busy}
                  className="rift-chamfer rift-btn rift-display w-full bg-[var(--rift-accent)] py-3 text-base font-extrabold uppercase tracking-[0.2em] text-[var(--rift-accent-ink)] hover:bg-[var(--rift-accent-hover)] disabled:opacity-50"
                >
                  {busy ? 'DEPLOYING...' : 'CONFIRM CALLSIGN'}
                </button>
              </form>
            )}

            {error && (
              <div className="mt-4 flex items-start gap-2 border border-[var(--rift-danger)] bg-[#260d10] px-3.5 py-2.5 text-xs font-medium text-[#fecaca]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rift-danger)]" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--rift-border)] pt-4 text-[11px] text-[var(--rift-text-muted)]">
          <span className="flex items-center gap-1.5">
            {user ? <CheckCircle2 className="h-3.5 w-3.5 text-[var(--rift-ally)]" /> : <ShieldCheck className="h-3.5 w-3.5 text-[var(--rift-accent)]" />}
            <span>{user ? `Signed in: ${user.email}` : 'Anti-cheat server validation active'}</span>
          </span>
        </div>
      </aside>
    </div>
  );
}
