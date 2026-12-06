import { DEFAULT_KEYBINDS, DEFAULT_USER_SETTINGS, SettingsSchema, type UserSettings } from '@rift/shared';
import { create } from 'zustand';

const STORAGE_KEY = 'rift:settings:v1';
const LEGACY_STORAGE_KEY = 'dsio_oss:settings:v1';

function loadInitialSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_USER_SETTINGS);
    const parsed = SettingsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : structuredClone(DEFAULT_USER_SETTINGS);
  } catch {
    return structuredClone(DEFAULT_USER_SETTINGS);
  }
}

function persist(settings: UserSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore in SSR/tests
  }
}

interface SettingsStore {
  settings: UserSettings;
  setSettings: (next: UserSettings) => void;
  updateGeneral: (patch: Partial<UserSettings['general']>) => void;
  updateControls: (patch: Partial<UserSettings['controls']>) => void;
  updateKeybind: (action: string, code: string) => void;
  clearKeybind: (action: string) => void;
  updateAudio: (patch: Partial<UserSettings['audio']>) => void;
  updateVideo: (patch: Partial<UserSettings['video']>) => void;
  updateCrosshair: (patch: Partial<UserSettings['crosshair']>) => void;
  updateController: (patch: Partial<UserSettings['controller']>) => void;
  resetAll: () => void;
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  settings: loadInitialSettings(),
  setSettings: (next) => {
    const parsed = SettingsSchema.safeParse(next);
    const valid = parsed.success ? parsed.data : DEFAULT_USER_SETTINGS;
    persist(valid);
    set({ settings: valid });
  },
  updateGeneral: (patch) =>
    set((s) => {
      const settings = { ...s.settings, general: { ...s.settings.general, ...patch } };
      persist(settings);
      return { settings };
    }),
  updateControls: (patch) =>
    set((s) => {
      const settings = { ...s.settings, controls: { ...s.settings.controls, ...patch } };
      persist(settings);
      return { settings };
    }),
  updateKeybind: (action, code) =>
    set((s) => {
      const settings = { ...s.settings, keybinds: { ...s.settings.keybinds, [action]: code } };
      persist(settings);
      return { settings };
    }),
  clearKeybind: (action) =>
    set((s) => {
      const settings = { ...s.settings, keybinds: { ...s.settings.keybinds, [action]: '' } };
      persist(settings);
      return { settings };
    }),
  updateAudio: (patch) =>
    set((s) => {
      const settings = { ...s.settings, audio: { ...s.settings.audio, ...patch } };
      persist(settings);
      return { settings };
    }),
  updateVideo: (patch) =>
    set((s) => {
      const settings = { ...s.settings, video: { ...s.settings.video, ...patch } };
      persist(settings);
      return { settings };
    }),
  updateCrosshair: (patch) =>
    set((s) => {
      const settings = { ...s.settings, crosshair: { ...s.settings.crosshair, ...patch } };
      persist(settings);
      return { settings };
    }),
  updateController: (patch) =>
    set((s) => {
      const settings = { ...s.settings, controller: { ...s.settings.controller, ...patch } };
      persist(settings);
      return { settings };
    }),
  resetAll: () => {
    const settings = { ...structuredClone(DEFAULT_USER_SETTINGS), keybinds: { ...DEFAULT_KEYBINDS } };
    persist(settings);
    set({ settings });
  }
}));
