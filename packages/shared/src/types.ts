export type WeaponId = 'ar' | 'smg' | 'sniper' | 'shotgun';
export type ActiveSlot = 0 | 1 | 2 | 3; // 0 = Primary Gun, 1 = Knife, 2 = Frag Grenade, 3 = Secondary Pistol
export type MapId = 'factory' | 'vineyard';
export type GameMode = 'ffa' | 'tdm';
export type TeamId = 0 | 1; // 0 = Alpha (Blue / FFA), 1 = Bravo (Red)

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type WearTier = 'scuffed' | 'rugged' | 'worn' | 'clean' | 'flawless';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABBCollider {
  id: string;
  kind: 'box' | 'ramp';
  min: Vec3;
  max: Vec3;
  /** For ramps: axis the slope climbs along ('+x' | '-x' | '+z' | '-z') */
  rampDir?: '+x' | '-x' | '+z' | '-z';
  material: 'concrete' | 'metal' | 'crate' | 'sandstone' | 'wood' | 'brick' | 'hedge' | 'limestone' | 'tarp' | 'terracotta';
  color?: string;
}

export interface SpawnPoint {
  id: string;
  pos: Vec3;
  yaw: number;
}

export interface MapDef {
  id: MapId;
  name: string;
  description: string;
  size: { width: number; depth: number };
  maxPlayers: number;
  skyTop: string;
  skyBottom: string;
  floorMaterial: 'concrete' | 'sandstone' | 'limestone';
  colliders: AABBCollider[];
  spawns: {
    alpha: SpawnPoint[];
    bravo: SpawnPoint[];
    ffa: SpawnPoint[];
  };
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortLabel: string;
  rangeLabel: 'Close' | 'Medium' | 'Long';
  magSize: number;
  rpm: number;
  baseDamage: number;
  headshotMult: number;
  reloadSec: number;
  adsFov: number;
  moveSpeedMult: number;
  pellets: number;
  hipSpreadRad: number;
  adsSpreadRad: number;
  recoilPitchRad: number;
  recoilYawRad: number;
  maxRange: number;
}

export interface MatchModifiers {
  timeLimitMin: 5 | 10 | 20;
  damageMult: 'low' | 'normal' | 'high' | 'oneshot';
  fireRateMult: 'normal' | 'fast' | 'very_fast';
  headshotsOnly: boolean;
  jumpAccuracy: 'poor' | 'normal' | 'perfect';
  maxHealth: 'half' | 'normal' | 'double';
  healthRegen: 'none' | 'normal' | 'fast';
  healOnKill: 'off' | 'half' | 'full';
  respawnTime: 'instant' | 'normal' | 'long';
  jumpHeight: 'normal' | 'high' | 'moon';
  gravity: 'very_low' | 'low' | 'normal' | 'high';
  moveSpeed: 'slow' | 'normal' | 'fast' | 'turbo';
  slideDelay: 'none' | 'normal' | 'long' | 'no_slide';
  infiniteAmmo: boolean;
  reloadSpeed: 'normal' | 'fast' | 'instant';
}

export interface UserSettings {
  general: {
    region: string;
    language: 'en' | 'es' | 'hi' | 'zh';
    showFpsPing: boolean;
    leftHanded: boolean;
  };
  controls: {
    rawMouseInput: boolean;
    invertMouseY: boolean;
    sensitivity: number;
    zoomSensMultiplier: number;
    toggleAds: boolean;
  };
  keybinds: Record<string, string>;
  audio: {
    masterVolume: number;
    sfxVolume: number;
    ambientVolume: number;
  };
  video: {
    antiAliasing: boolean;
    lowLatencyRendering: boolean;
    fullscreen: boolean;
    fov: number;
    resolutionScale: number;
    fpBulletTracers: boolean;
    enemyOutline: 'red' | 'orange' | 'purple' | 'off';
    sightColor: string;
  };
  crosshair: {
    staticCrosshair: boolean;
    centerDot: boolean;
    color: string;
    alpha: number;
    thickness: number;
    length: number;
    spacing: number;
    outlineThickness: number;
    outlineAlpha: number;
  };
  controller: {
    enableGamepad: boolean;
    horizontalSens: number;
    verticalSens: number;
    adsMultiplier: number;
    aimAssistStrength: number;
    invertY: boolean;
    moveDeadzone: number;
    lookDeadzone: number;
  };
}

export interface PlayerSimState {
  id: string;
  idHash: number;
  team: TeamId;
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  pitch: number;
  grounded: boolean;
  crouching: boolean;
  sliding: boolean;
  slideTimer: number;
  slideCooldown: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  weaponId: WeaponId;
  activeSlot: ActiveSlot;
  ammo: number;
  pistolAmmo?: number;
  nadesLeft: number;
  reloadingUntil: number;
}

export interface PlayerInputFrame {
  seq: number;
  tick: number;
  yaw: number;
  pitch: number;
  forward: number; // -1, 0, 1
  strafe: number;  // -1, 0, 1
  jump: boolean;
  crouch: boolean;
  slide: boolean;
  ads: boolean;
  activeSlot: ActiveSlot;
}

export interface GrenadeSimState {
  id: number;
  ownerId: string;
  ownerHash: number;
  team: TeamId;
  pos: Vec3;
  vel: Vec3;
  fuseRemaining: number;
}

export interface PublicUserDTO {
  id: string;
  email: string;
  username: string | null;
  clanTag: string;
  avatarUrl: string | null;
  coins: number;
  stats: {
    gamesPlayed: number;
    wins: number;
    kills: number;
    deaths: number;
    headshots: number;
  };
  equippedSkins: {
    ar: string;
    smg: string;
    sniper: string;
    shotgun: string;
    spray: string;
  };
  settings: UserSettings;
  createdAt: string;
}

export interface InventoryItemDTO {
  id: string;
  itemType: 'skin' | 'spray';
  weaponId: WeaponId | 'any';
  skinId: string;
  rarity: Rarity;
  wear: WearTier;
  acquiredAt: string;
}
