import { RARITY_COLORS, SKINS, SPRAYS, type InventoryItemDTO, type PublicUserDTO } from '@deadshot-oss/shared';
import { useState } from 'react';
import { api } from '../lib/api.js';
import { soundEngine } from '../lib/audio.js';

type FilterKind = 'all' | 'ar' | 'smg' | 'sniper' | 'shotgun' | 'spray';

interface LockerScreenProps {
  user: PublicUserDTO;
  items: InventoryItemDTO[];
  onUserUpdated: (user: PublicUserDTO) => void;
  onItemsUpdated: (items: InventoryItemDTO[]) => void;
}

export function LockerScreen({ user, items, onUserUpdated, onItemsUpdated }: LockerScreenProps) {
  const [filter, setFilter] = useState<FilterKind>('all');
  const [tradeMode, setTradeMode] = useState(false);
  const [selectedTradeIds, setSelectedTradeIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const visible = items.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'spray') return item.itemType === 'spray';
    return item.itemType === 'skin' && item.weaponId === filter;
  });

  const handleEquip = async (item: InventoryItemDTO) => {
    soundEngine.playUiClick();
    if (tradeMode) {
      if (item.itemType !== 'skin' || item.rarity === 'legendary') return;
      setSelectedTradeIds((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : prev.length < 6 ? [...prev, item.id] : prev
      );
      return;
    }
    try {
      const res = await api.equipItem(item.id);
      onUserUpdated(res.user);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to equip');
    }
  };

  const handleTradeUp = async () => {
    if (selectedTradeIds.length !== 6) return;
    setError(null);
    try {
      const res = await api.tradeUp(selectedTradeIds);
      const remaining = items.filter((i) => !selectedTradeIds.includes(i.id));
      onItemsUpdated([res.item, ...remaining]);
      setSelectedTradeIds([]);
      setTradeMode(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Trade Up failed');
    }
  };

  return (
    <div className="mx-auto flex h-[520px] max-w-5xl gap-4 rounded-xl border border-white/15 bg-slate-900/90 p-5 backdrop-blur-md">
      {/* Left Filters */}
      <div className="flex w-36 shrink-0 flex-col justify-between">
        <div className="space-y-1">
          <div className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">Filter By</div>
          {(['all', 'ar', 'smg', 'sniper', 'shotgun', 'spray'] as FilterKind[]).map((f) => (
            <button
              key={f}
              onClick={() => {
                soundEngine.playUiClick();
                setFilter(f);
              }}
              className={`w-full rounded px-3 py-1.5 text-left text-xs font-bold uppercase ${
                filter === f ? 'bg-white text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {f === 'spray' ? 'Sprays' : f}
            </button>
          ))}
        </div>

        {filter !== 'spray' && (
          <div className="space-y-2">
            <button
              onClick={() => {
                setTradeMode((v) => !v);
                setSelectedTradeIds([]);
                setError(null);
              }}
              className={`w-full rounded py-2 text-xs font-bold uppercase ${
                tradeMode ? 'bg-amber-400 text-slate-950' : 'bg-sky-500/20 text-sky-300 hover:bg-sky-500/30'
              }`}
            >
              {tradeMode ? 'Cancel Trade' : 'Trade Up'}
            </button>
            {tradeMode && (
              <button
                disabled={selectedTradeIds.length !== 6}
                onClick={handleTradeUp}
                className="w-full rounded bg-emerald-500 py-2 text-xs font-bold text-slate-950 disabled:opacity-40"
              >
                Trade ({selectedTradeIds.length}/6)
              </button>
            )}
          </div>
        )}
      </div>

      {/* Center Grid */}
      <div className="flex-1 overflow-y-auto pr-1">
        {error && <p className="mb-2 text-xs font-semibold text-rose-400">{error}</p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {visible.map((item) => {
            const skin = SKINS.find((s) => s.id === item.skinId);
            const spray = SPRAYS.find((s) => s.id === item.skinId);
            const label = skin?.name ?? spray?.name ?? item.skinId;
            const equipped =
              item.itemType === 'spray'
                ? user.equippedSkins.spray === item.skinId
                : user.equippedSkins[item.weaponId as keyof typeof user.equippedSkins] === item.skinId;
            const selected = selectedTradeIds.includes(item.id);

            return (
              <button
                key={item.id}
                onClick={() => handleEquip(item)}
                className={`flex flex-col items-center rounded-lg border p-3 text-center transition ${
                  selected
                    ? 'border-amber-400 bg-amber-500/20'
                    : equipped
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-white/10 bg-slate-950/70 hover:border-white/30'
                }`}
              >
                <div
                  className="mb-2 h-10 w-full rounded"
                  style={{
                    background: skin
                      ? `linear-gradient(135deg, ${skin.primaryColor}, ${skin.accentColor})`
                      : spray?.color ?? '#475569'
                  }}
                />
                <div className="text-xs font-bold text-white">{label}</div>
                <div className="text-[10px] uppercase text-slate-400">{item.weaponId}</div>
                <div className="mt-1 text-[10px] font-semibold capitalize" style={{ color: RARITY_COLORS[item.rarity] }}>
                  {item.rarity} · {item.wear}
                </div>
                {equipped && <span className="mt-1 text-[10px] font-bold text-sky-300">EQUIPPED</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Equipped Summary */}
      <div className="w-44 shrink-0 space-y-2 border-l border-white/10 pl-4">
        <div className="text-xs font-bold uppercase tracking-widest text-slate-400">Equipped</div>
        {(['ar', 'smg', 'sniper', 'shotgun', 'spray'] as const).map((slot) => {
          const id = user.equippedSkins[slot];
          const name = SKINS.find((s) => s.id === id)?.name ?? SPRAYS.find((s) => s.id === id)?.name ?? id;
          return (
            <div key={slot} className="rounded bg-white/5 px-3 py-2 text-xs">
              <div className="text-[10px] uppercase text-slate-400">{slot}</div>
              <div className="font-bold text-white">{name}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
