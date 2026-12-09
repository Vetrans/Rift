import { z } from 'zod';
import type { MatchModifiers, UserSettings } from './types.js';

export const GoogleAuthSchema = z.object({
  credential: z.string().min(20)
});

export const UsernameSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(20, 'Username must be at most 20 characters')
    .regex(/^[A-Za-z0-9_]+$/, 'Letters, numbers, and underscores only')
});

export const ClanTagSchema = z.object({
  clanTag: z
    .string()
    .trim()
    .max(5)
    .regex(/^[A-Za-z0-9]*$/, 'Alphanumeric only')
});

export const TradeUpSchema = z.object({
  itemIds: z.array(z.string().min(1)).length(6)
});

export const FriendActionSchema = z.object({
  username: z.string().trim().min(3).max(20)
});

export const MatchModifiersSchema = z.object({
  timeLimitMin: z.union([z.literal(5), z.literal(10), z.literal(20)]).default(5),
  damageMult: z.enum(['low', 'normal', 'high', 'oneshot']).default('normal'),
  fireRateMult: z.enum(['normal', 'fast', 'very_fast']).default('normal'),
  headshotsOnly: z.boolean().default(false),
  jumpAccuracy: z.enum(['poor', 'normal', 'perfect']).default('normal'),
  maxHealth: z.enum(['half', 'normal', 'double']).default('normal'),
  healthRegen: z.enum(['none', 'normal', 'fast']).default('normal'),
  healOnKill: z.enum(['off', 'half', 'full']).default('off'),
  respawnTime: z.enum(['instant', 'normal', 'long']).default('normal'),
  jumpHeight: z.enum(['normal', 'high', 'moon']).default('normal'),
  gravity: z.enum(['very_low', 'low', 'normal', 'high']).default('normal'),
  moveSpeed: z.enum(['slow', 'normal', 'fast', 'turbo']).default('normal'),
  slideDelay: z.enum(['none', 'normal', 'long', 'no_slide']).default('normal'),
  infiniteAmmo: z.boolean().default(false),
  reloadSpeed: z.enum(['normal', 'fast', 'instant']).default('normal')
});

export const DEFAULT_MATCH_MODIFIERS: MatchModifiers = MatchModifiersSchema.parse({});

export const DEFAULT_KEYBINDS: Record<string, string> = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  crouch: 'ControlLeft',
  slide: 'ShiftLeft',
  reload: 'KeyR',
  weapon1: 'Digit1',
  pistol: 'Digit2',
  knife: 'Digit3',
  frag: 'Digit4',
  fragAlt: 'KeyG',
  switchWeapon: 'KeyQ',
  scoreboard: 'Tab',
  quickChat: 'KeyZ',
  spray: 'KeyT',
  inspect: 'KeyF',
  chat: 'Enter',
  partyChat: 'KeyP'
};

export const SettingsSchema = z.object({
  general: z.object({
    region: z.string().default('global'),
    language: z.enum(['en', 'es', 'hi', 'zh']).default('en'),
    showFpsPing: z.boolean().default(true),
    leftHanded: z.boolean().default(false)
  }).default({}),
  controls: z.object({
    rawMouseInput: z.boolean().default(true),
    invertMouseY: z.boolean().default(false),
    sensitivity: z.number().min(0.1).max(10).default(1.5),
    zoomSensMultiplier: z.number().min(0.1).max(3).default(0.7),
    toggleAds: z.boolean().default(false)
  }).default({}),
  keybinds: z.record(z.string()).default(DEFAULT_KEYBINDS),
  audio: z.object({
    masterVolume: z.number().min(0).max(100).default(60),
    sfxVolume: z.number().min(0).max(100).default(100),
    ambientVolume: z.number().min(0).max(100).default(100)
  }).default({}),
  video: z.object({
    antiAliasing: z.boolean().default(true),
    lowLatencyRendering: z.boolean().default(true),
    fullscreen: z.boolean().default(false),
    fov: z.number().min(60).max(120).default(90),
    resolutionScale: z.number().min(0.5).max(1.5).default(1.0),
    fpBulletTracers: z.boolean().default(true),
    enemyOutline: z.enum(['red', 'orange', 'purple', 'off']).default('red'),
    sightColor: z.string().default('#ff3333')
  }).default({}),
  crosshair: z.object({
    staticCrosshair: z.boolean().default(false),
    centerDot: z.boolean().default(true),
    color: z.string().default('#EEEEEE'),
    alpha: z.number().min(0).max(255).default(200),
    thickness: z.number().min(1).max(10).default(3),
    length: z.number().min(2).max(30).default(12),
    spacing: z.number().min(0).max(20).default(4),
    outlineThickness: z.number().min(0).max(5).default(1),
    outlineAlpha: z.number().min(0).max(255).default(180)
  }).default({}),
  controller: z.object({
    enableGamepad: z.boolean().default(true),
    horizontalSens: z.number().min(0.2).max(5).default(1.0),
    verticalSens: z.number().min(0.2).max(5).default(1.0),
    adsMultiplier: z.number().min(0.2).max(2).default(0.7),
    aimAssistStrength: z.number().min(0).max(1).default(0.5),
    invertY: z.boolean().default(false),
    moveDeadzone: z.number().min(0.02).max(0.5).default(0.1),
    lookDeadzone: z.number().min(0.02).max(0.5).default(0.1)
  }).default({})
});

export const DEFAULT_USER_SETTINGS: UserSettings = SettingsSchema.parse({});
