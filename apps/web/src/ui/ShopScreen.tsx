import { PRIZE_WHEEL_COST, PRIZE_WHEEL_ODDS, RARITY_COLORS, SHOP_BUNDLE_NEON_COST, SHOP_SINGLE_NEON_COST, SKINS, type InventoryItemDTO, type PublicUserDTO } from '@deadshot-oss/shared';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api.js';
import { soundEngine } from '../lib/audio.js';

interface ShopScreenProps {
  user: PublicUserDTO;
  onUserCoinsChanged: (coins: number) => void;
  onItemsWon: (items: InventoryItemDTO[]) => void;
}

export function ShopScreen({ user, onUserCoinsChanged, onItemsWon }: ShopScreenProps) {
  const [view, setView] = useState<'main' | 'bundle' | 'wheel'>('main');
  const [busy, setBusy] = useState(false);
  const [wonItem, setWonItem] = useState<InventoryItemDTO | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const neonSkins = SKINS.filter((s) => s.id.startsWith('neon_'));

  const handleSpin = async () => {
    setBusy(true);
    setMsg(null);
    soundEngine.playUiClick();
    try {
      const res = await api.spinPrizeWheel();
      onUserCoinsChanged(res.coins);
      onItemsWon([res.item]);
      setWonItem(res.item);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Spin failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBuy = async (skinId: string) => {
    setBusy(true);
    setMsg(null);
    soundEngine.playUiClick();
    try {
      const res = await api.buyShopItem(skinId);
      onUserCoinsChanged(res.coins);
      onItemsWon(res.items);
      setMsg(`Unlocked ${res.items.length} skin(s)!`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Purchase failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl rounded-xl border border-white/15 bg-slate-900/90 p-6 backdrop-blur-md">
      {view === 'main' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between rounded-xl border border-cyan-400/30 bg-gradient-to-r from-slate-950 via-purple-950/50 to-cyan-950/50 p-6">
            <div>
              <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-cyan-300">
                Featured Bundle (100% Free Coins)
              </span>
              <h2 className="mt-2 text-2xl font-black tracking-wide text-white">NEON SKIN SET</h2>
              <p className="mt-1 text-xs text-slate-300">Legendary Neon finishes for AR, SMG, Sniper, and Shotgun.</p>
              <button
                onClick={() => setView('bundle')}
                className="mt-4 rounded-lg bg-cyan-500 px-5 py-2 text-xs font-bold uppercase tracking-wider text-slate-950 hover:bg-cyan-400"
              >
                View Bundle
              </button>
            </div>
            <Sparkles className="h-16 w-16 text-cyan-400/70" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <button
              onClick={() => setView('wheel')}
              className="flex flex-col items-start rounded-xl border border-amber-400/30 bg-amber-500/10 p-5 text-left transition hover:bg-amber-500/20"
            >
              <span className="text-lg font-black text-amber-300">PRIZE WHEEL</span>
              <span className="mt-1 text-xs text-slate-300">Spin for {PRIZE_WHEEL_COST} Coins — Uncommon to Legendary drops</span>
            </button>

            <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-white/5 p-5">
              <span className="text-sm font-bold text-white">Earn Coins by Playing</span>
              <span className="mt-1 text-xs text-slate-400">
                Public FFA & TDM matches + Daily/Weekly Challenges award free Coins. No real-money paywalls.
              </span>
            </div>
          </div>
        </div>
      )}

      {view === 'bundle' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button onClick={() => setView('main')} className="rounded bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20">
              &lt; Back
            </button>
            <button
              disabled={busy || user.coins < SHOP_BUNDLE_NEON_COST}
              onClick={() => handleBuy('neon_bundle')}
              className="rounded-lg bg-amber-400 px-4 py-2 text-xs font-black uppercase text-slate-950 disabled:opacity-40"
            >
              Claim All 4 ({SHOP_BUNDLE_NEON_COST} Coins)
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {neonSkins.map((s) => (
              <div key={s.id} className="rounded-lg border border-amber-400/30 bg-slate-950/70 p-4 text-center">
                <div className="mx-auto mb-2 h-10 w-16 rounded" style={{ background: `linear-gradient(135deg, ${s.primaryColor}, ${s.accentColor})` }} />
                <div className="text-sm font-bold text-white">{s.name} {s.weaponId.toUpperCase()}</div>
                <button
                  disabled={busy || user.coins < SHOP_SINGLE_NEON_COST}
                  onClick={() => handleBuy(s.id)}
                  className="mt-3 w-full rounded bg-sky-500 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  {SHOP_SINGLE_NEON_COST} Coins
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {view === 'wheel' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <button onClick={() => setView('main')} className="rounded bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20">
              &lt; Back
            </button>
            <h3 className="text-lg font-black tracking-widest text-amber-300">PRIZE WHEEL</h3>
            <div className="text-xs font-bold text-amber-300">{user.coins} Coins</div>
          </div>

          <div className="rounded-xl border border-white/15 bg-slate-950/80 p-6 text-center">
            {wonItem ? (
              <div className="space-y-1">
                <div className="text-xs uppercase tracking-widest text-slate-400">You Unlocked</div>
                <div className="text-xl font-black" style={{ color: RARITY_COLORS[wonItem.rarity] }}>
                  {SKINS.find((s) => s.id === wonItem.skinId)?.name ?? wonItem.skinId} ({wonItem.weaponId.toUpperCase()})
                </div>
                <div className="text-xs capitalize text-slate-300">
                  {wonItem.rarity} · {wonItem.wear}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-300">Spin the wheel to unlock a random weapon skin & wear tier!</p>
            )}
            <button
              disabled={busy || user.coins < PRIZE_WHEEL_COST}
              onClick={handleSpin}
              className="mt-4 rounded-lg bg-amber-400 px-6 py-2.5 text-sm font-black uppercase text-slate-950 hover:bg-amber-300 disabled:opacity-40"
            >
              {busy ? 'Spinning...' : `Unlock Spin (${PRIZE_WHEEL_COST} Coins)`}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            {(Object.entries(PRIZE_WHEEL_ODDS) as Array<[keyof typeof PRIZE_WHEEL_ODDS, number]>).map(([r, pct]) => (
              <div key={r} className="rounded border border-white/10 bg-white/5 p-2">
                <div className="font-bold capitalize" style={{ color: RARITY_COLORS[r] }}>{r}</div>
                <div className="text-slate-300">{pct}%</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {msg && <p className="mt-4 text-center text-xs font-semibold text-sky-300">{msg}</p>}
    </div>
  );
}
