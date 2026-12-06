import type { PublicUserDTO } from '@deadshot-oss/shared';
import { Canvas } from '@react-three/fiber';
import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BlurredArenaDiorama } from '../game/LobbyBackdrop.js';
import { api, setAuthToken } from '../lib/api.js';

interface AuthGateProps {
  user: PublicUserDTO | null;
  onAuthenticated: (user: PublicUserDTO) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; callback: (resp: { credential: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function AuthGate({ user, onAuthenticated }: AuthGateProps) {
  const btnRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [username, setUsername] = useState('');
  const clientId = (import.meta.env?.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
  const hasGoogleClientId = Boolean(clientId && !clientId.startsWith('your-google-client-id'));

  useEffect(() => {
    if (user || !hasGoogleClientId) return;
    let mounted = true;
    const tryInit = () => {
      const gsi = window.google?.accounts?.id;
      if (!gsi || !btnRef.current) return false;
      gsi.initialize({
        client_id: clientId,
        callback: async (resp) => {
          if (!mounted) return;
          setBusy(true);
          setError(null);
          try {
            const res = await api.googleLogin(resp.credential);
            setAuthToken(res.token);
            onAuthenticated(res.user);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Google authentication failed');
          } finally {
            setBusy(false);
          }
        }
      });
      gsi.renderButton(btnRef.current, {
        theme: 'filled_blue',
        size: 'large',
        width: 300,
        text: 'signin_with'
      });
      return true;
    };

    if (!tryInit()) {
      const id = setInterval(() => {
        if (tryInit()) clearInterval(id);
      }, 250);
      return () => {
        mounted = false;
        clearInterval(id);
      };
    }
    return () => {
      mounted = false;
    };
  }, [user, hasGoogleClientId, clientId, onAuthenticated]);

  const handleUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.setUsername(username.trim());
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save username');
    } finally {
      setBusy(false);
    }
  };

  const show3dBg = import.meta.env?.MODE !== 'test' && typeof WebGLRenderingContext !== 'undefined';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0e12]/40">
      {show3dBg && (
        <div className="pointer-events-none fixed inset-0 -z-10 blur-[6px] scale-105 opacity-90">
          <Canvas
            dpr={[1, 1.25]}
            gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
            camera={{ position: [0, 1.5, 2], fov: 62 }}
          >
            <BlurredArenaDiorama />
          </Canvas>
        </div>
      )}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-md overflow-hidden rounded-lg border border-white/10 bg-[#0b0e14]/90 p-8 text-center shadow-2xl backdrop-blur-xl ring-1 ring-white/5"
      >
        <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent" />
        <div className="mb-1.5 text-3xl font-black tracking-[0.22em] text-white">
          BLACK<span className="text-cyan-400">SITE</span>
        </div>
        <p className="mb-6 text-[11px] font-semibold uppercase tracking-[0.28em] text-slate-400">
          Tactical 3D Arena
        </p>

        {!user ? (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-400" />
              <span>Verified Google Email required to play (no guest mode).</span>
            </div>

            {hasGoogleClientId ? (
              <div className="flex justify-center py-2">
                <div ref={btnRef} />
              </div>
            ) : (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-left text-xs text-amber-200">
                <p className="font-semibold">Google OAuth Setup Required</p>
                <p className="mt-1 text-amber-100/80">
                  Set <code className="rounded bg-black/40 px-1">VITE_GOOGLE_CLIENT_ID</code> and{' '}
                  <code className="rounded bg-black/40 px-1">GOOGLE_CLIENT_ID</code> in <code className="rounded bg-black/40 px-1">.env</code> to enable Google Sign-In.
                </p>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleUsernameSubmit} className="space-y-4">
            <p className="text-sm text-slate-300">
              Signed in as <span className="font-semibold text-white">{user.email}</span>. Choose your callsign:
            </p>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username (3-20 chars)"
              minLength={3}
              maxLength={20}
              required
              className="w-full rounded-lg border border-white/20 bg-black/40 px-4 py-3 text-center text-lg font-bold text-white outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-sky-500 py-3 font-bold uppercase tracking-wider text-white transition hover:bg-sky-400 disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Enter Lobby'}
            </button>
          </form>
        )}

        {error && <p className="mt-4 text-xs font-medium text-rose-400">{error}</p>}
      </motion.div>
    </div>
  );
}
