import type { InventoryItemDTO, PublicUserDTO, UserSettings } from '@rift/shared';

export const API_URL = (import.meta.env?.VITE_API_URL as string | undefined) ?? 'http://localhost:3001';
export const WS_URL = (import.meta.env?.VITE_WS_URL as string | undefined) ?? 'ws://localhost:3001';

const TOKEN_KEY = 'rift_jwt';
const LEGACY_TOKEN_KEY = 'ds_oss_jwt';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(LEGACY_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors in non-browser test envs
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string> | undefined)
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export interface ChallengeGroup {
  period: 'daily' | 'weekly';
  resetAt: string;
  tasks: Array<{
    id: string;
    title: string;
    metric: string;
    target: number;
    progress: number;
    rewardCoins: number;
    claimed: boolean;
  }>;
}

export const api = {
  googleLogin: (credential: string) =>
    request<{ token: string; user: PublicUserDTO }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential })
    }),

  setUsername: (username: string) =>
    request<{ user: PublicUserDTO }>('/api/auth/username', {
      method: 'POST',
      body: JSON.stringify({ username })
    }),

  getWsTicket: () => request<{ ticket: string }>('/api/auth/ws-ticket', { method: 'POST' }),

  getMe: () => request<{ user: PublicUserDTO; challenges: ChallengeGroup[] }>('/api/profile/me'),

  saveSettings: (settings: UserSettings) =>
    request<{ user: PublicUserDTO }>('/api/profile/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings)
    }),

  setClanTag: (clanTag: string) =>
    request<{ user: PublicUserDTO }>('/api/profile/clantag', {
      method: 'PATCH',
      body: JSON.stringify({ clanTag })
    }),

  deleteAccount: () => request<{ deleted: boolean }>('/api/profile/account', { method: 'DELETE' }),

  claimChallenge: (period: 'daily' | 'weekly', taskId: string) =>
    request<{ coins: number; tasks: ChallengeGroup['tasks'] }>('/api/profile/challenges/claim', {
      method: 'POST',
      body: JSON.stringify({ period, taskId })
    }),

  getLocker: () => request<{ items: InventoryItemDTO[] }>('/api/locker'),

  equipItem: (itemId: string) =>
    request<{ user: PublicUserDTO }>('/api/locker/equip', {
      method: 'POST',
      body: JSON.stringify({ itemId })
    }),

  tradeUp: (itemIds: string[]) =>
    request<{ item: InventoryItemDTO }>('/api/locker/trade-up', {
      method: 'POST',
      body: JSON.stringify({ itemIds })
    }),

  spinPrizeWheel: () => request<{ coins: number; item: InventoryItemDTO }>('/api/shop/prize-wheel', { method: 'POST' }),

  buyShopItem: (skinId: string) =>
    request<{ coins: number; items: InventoryItemDTO[] }>('/api/shop/buy', {
      method: 'POST',
      body: JSON.stringify({ skinId })
    }),

  getFriends: () =>
    request<{
      friends: Array<{ id: string; username: string; clanTag: string; avatarUrl: string | null; online: boolean }>;
      requests: Array<{ fromId: string; username: string; clanTag: string; createdAt: string }>;
    }>('/api/friends'),

  sendFriendRequest: (username: string) =>
    request<{ sent: boolean }>('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ username })
    }),

  respondFriendRequest: (fromId: string, accept: boolean) =>
    request<{ ok: boolean }>('/api/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ fromId, accept })
    }),

  getLeaderboard: (period: 'daily' | 'weekly' | 'all', metric: 'kills' | 'wins', page = 0) =>
    request<{
      entries: Array<{ rank: number; username: string; kills: number; wins: number }>;
    }>(`/api/leaderboard?period=${period}&metric=${metric}&page=${page}`),

  getPlayerCount: async () => {
    const res = await fetch(`${API_URL}/api/public/playercount`);
    if (!res.ok) return { online: 0 };
    return (await res.json()) as { online: number };
  },

  measureRtt: async (): Promise<number> => {
    const t0 = performance.now();
    await fetch(`${API_URL}/rp`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'hi' });
    return Math.round(performance.now() - t0);
  }
};
