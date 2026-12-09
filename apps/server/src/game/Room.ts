import {
  DEFAULT_MATCH_MODIFIERS,
  FRAG_SPEC,
  KNIFE_SPEC,
  MAPS,
  PISTOL_SPEC,
  WEAPONS,
  BIN_MSG,
  codeToWeapon,
  computeGrenadeDamage,
  decodeFire,
  decodeInput,
  encodeExplosion,
  encodeHitEvent,
  encodeKillEvent,
  encodeSnapshot,
  getPlayerEyeHeight,
  raycastMap,
  raycastMapAndPlayers,
  selectLogicalSpawn,
  stepGrenade,
  stepPlayerPhysics,
  weaponToCode,
  type GameMode,
  type GrenadeSimState,
  type MapDef,
  type MapId,
  type MatchModifiers,
  type PlayerInputFrame,
  type PlayerSimState,
  type TeamId,
  type Vec3,
  type WeaponId
} from '@rift/shared';

export interface RoomParticipant {
  userId: string;
  idHash: number;
  username: string;
  clanTag: string;
  team: TeamId;
  spectating: boolean;
  ready: boolean;
  kills: number;
  deaths: number;
  headshots: number;
  score: number;
  weaponKills: Partial<Record<WeaponId, number>>;
  lastSpawnId?: string;
  lastFireAt: number;
  respawnAllowedAt: number;
  lastAckSeq: number;
  lastInput?: PlayerInputFrame;
  inputWindowStart?: number;
  inputWindowCount?: number;
  equippedSkins: Record<WeaponId | 'spray', string>;
  state: PlayerSimState;
}

interface HistorySnapshot {
  ts: number;
  players: Map<string, PlayerSimState>;
}

export interface RoomEvent {
  kind: 'hit' | 'kill' | 'explosion' | 'tracer';
  binary?: ArrayBuffer;
  json?: Record<string, unknown>;
}

export interface MatchRoomConfig {
  id: string;
  code?: string;
  mapId: MapId;
  mode: GameMode;
  isRanked: boolean;
  isPublic: boolean;
  hostUserId?: string;
  modifiers?: MatchModifiers;
}

export function hashUserId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const DMG_MULT: Record<MatchModifiers['damageMult'], number> = {
  low: 0.65,
  normal: 1.0,
  high: 1.5,
  oneshot: 10.0
};

const FIRE_RATE_MULT: Record<MatchModifiers['fireRateMult'], number> = {
  normal: 1.0,
  fast: 1.35,
  very_fast: 1.8
};

const MAX_HP_VALUE: Record<MatchModifiers['maxHealth'], number> = {
  half: 50,
  normal: 100,
  double: 200
};

const RESPAWN_MS: Record<MatchModifiers['respawnTime'], number> = {
  instant: 300,
  normal: 2500,
  long: 5000
};

const RELOAD_MULT: Record<MatchModifiers['reloadSpeed'], number> = {
  normal: 1.0,
  fast: 0.55,
  instant: 0.05
};

export class MatchRoom {
  readonly id: string;
  readonly code: string;
  mapId: MapId;
  mode: GameMode;
  readonly isRanked: boolean;
  isPublic: boolean;
  hostUserId: string | null;
  modifiers: MatchModifiers;
  started = false;
  ended = false;
  serverTick = 0;
  matchRemainingSec: number;
  teamScores: [number, number] = [0, 0];
  botsEnabled = false;

  private readonly players = new Map<string, RoomParticipant>();
  private readonly history: HistorySnapshot[] = [];
  private grenades: GrenadeSimState[] = [];
  private nextNadeId = 1;
  private onMatchEndCallback?: (room: MatchRoom) => void;

  constructor(cfg: MatchRoomConfig, onMatchEnd?: (room: MatchRoom) => void) {
    this.id = cfg.id;
    this.code = cfg.code ?? cfg.id.slice(0, 6).toUpperCase();
    this.mapId = cfg.mapId;
    this.mode = cfg.mode;
    this.isRanked = cfg.isRanked;
    this.isPublic = cfg.isPublic;
    this.hostUserId = cfg.hostUserId ?? null;
    this.modifiers = cfg.modifiers ?? { ...DEFAULT_MATCH_MODIFIERS };
    this.matchRemainingSec = this.modifiers.timeLimitMin * 60;
    this.onMatchEndCallback = onMatchEnd;
  }

  get map(): MapDef {
    return MAPS[this.mapId];
  }

  get playerCount(): number {
    return this.players.size;
  }

  addPlayer(opts: {
    userId: string;
    username: string;
    clanTag?: string;
    team?: TeamId;
    equippedSkins?: Record<WeaponId | 'spray', string>;
  }): RoomParticipant {
    const existing = this.players.get(opts.userId);
    if (existing) return existing;

    const team = opts.team ?? this.pickBalancedTeam();
    const idHash = hashUserId(opts.userId);
    const maxHp = MAX_HP_VALUE[this.modifiers.maxHealth];
    const participant: RoomParticipant = {
      userId: opts.userId,
      idHash,
      username: opts.username,
      clanTag: opts.clanTag ?? '',
      team,
      spectating: false,
      ready: false,
      kills: 0,
      deaths: 0,
      headshots: 0,
      score: 0,
      weaponKills: {},
      lastFireAt: 0,
      respawnAllowedAt: 0,
      lastAckSeq: 0,
      equippedSkins: opts.equippedSkins ?? {
        ar: 'default_ar',
        smg: 'default_smg',
        sniper: 'default_sniper',
        shotgun: 'default_shotgun',
        spray: 'spray_ar'
      },
      state: {
        id: opts.userId,
        idHash,
        team,
        pos: { x: 0, y: 0, z: 0 },
        vel: { x: 0, y: 0, z: 0 },
        yaw: 0,
        pitch: 0,
        grounded: true,
        crouching: false,
        sliding: false,
        slideTimer: 0,
        slideCooldown: 0,
        hp: 0,
        maxHp,
        alive: false,
        weaponId: 'ar',
        activeSlot: 0,
        ammo: WEAPONS.ar.magSize,
        pistolAmmo: PISTOL_SPEC.magSize,
        nadesLeft: FRAG_SPEC.initialCount,
        reloadingUntil: 0
      }
    };
    this.players.set(opts.userId, participant);
    if (!this.isPublic && !this.hostUserId) this.hostUserId = opts.userId;
    return participant;
  }

  injectTestGrenade(nade: GrenadeSimState): void {
    this.grenades.push(nade);
  }

  resetForMatchStart(): void {
    this.started = true;
    this.ended = false;
    this.teamScores = [0, 0];
    this.matchRemainingSec = this.modifiers.timeLimitMin * 60;
    this.grenades = [];
    this.history.length = 0;
    for (const p of this.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.headshots = 0;
      p.score = 0;
      p.weaponKills = {};
      p.respawnAllowedAt = 0;
      p.state.alive = false;
      p.state.hp = 0;
      p.state.nadesLeft = FRAG_SPEC.initialCount;
    }
  }

  removePlayer(userId: string): void {
    this.players.delete(userId);
    if (this.hostUserId === userId) {
      this.hostUserId = this.players.keys().next().value ?? null;
    }
  }

  getPlayer(userId: string): PlayerSimState | undefined {
    return this.players.get(userId)?.state;
  }

  getParticipant(userId: string): RoomParticipant | undefined {
    return this.players.get(userId);
  }

  getAllParticipants(): RoomParticipant[] {
    return Array.from(this.players.values());
  }

  getDroppedItems(): never[] {
    // Explicit rule: no guns or items drop on death
    return [];
  }

  private pickBalancedTeam(): TeamId {
    if (this.mode === 'ffa') return 0;
    let alpha = 0;
    let bravo = 0;
    for (const p of this.players.values()) {
      if (p.spectating) continue;
      if (p.team === 0) alpha++;
      else bravo++;
    }
    return alpha <= bravo ? 0 : 1;
  }

  selectWeaponAndSpawn(userId: string, weaponId: WeaponId, now = Date.now()): boolean {
    const p = this.players.get(userId);
    if (!p || p.spectating) return false;
    if (p.state.alive) return false;
    if (now < p.respawnAllowedAt) return false;

    const allStates = Array.from(this.players.values()).map((x) => x.state);
    const sp = selectLogicalSpawn(this.map, this.mode, p.team, allStates, p.lastSpawnId);
    const maxHp = MAX_HP_VALUE[this.modifiers.maxHealth];
    const spec = WEAPONS[weaponId];

    p.lastSpawnId = sp.id;
    p.state = {
      ...p.state,
      team: p.team,
      pos: { ...sp.pos },
      vel: { x: 0, y: 0, z: 0 },
      yaw: sp.yaw,
      pitch: 0,
      grounded: true,
      crouching: false,
      sliding: false,
      slideTimer: 0,
      slideCooldown: 0,
      hp: maxHp,
      maxHp,
      alive: true,
      weaponId,
      activeSlot: 0,
      ammo: spec.magSize,
      pistolAmmo: PISTOL_SPEC.magSize,
      nadesLeft: FRAG_SPEC.initialCount,
      reloadingUntil: 0
    };
    return true;
  }

  startReload(userId: string, now = Date.now()): boolean {
    const p = this.players.get(userId);
    if (!p || !p.state.alive || (p.state.activeSlot !== 0 && p.state.activeSlot !== 3)) return false;
    if (p.state.activeSlot === 3) {
      const cur = p.state.pistolAmmo ?? PISTOL_SPEC.magSize;
      if (cur >= PISTOL_SPEC.magSize || p.state.reloadingUntil > now) return false;
      p.state.reloadingUntil = now + PISTOL_SPEC.reloadSec * RELOAD_MULT[this.modifiers.reloadSpeed] * 1000;
      return true;
    }
    const spec = WEAPONS[p.state.weaponId];
    if (p.state.ammo >= spec.magSize || p.state.reloadingUntil > now) return false;
    p.state.reloadingUntil = now + spec.reloadSec * RELOAD_MULT[this.modifiers.reloadSpeed] * 1000;
    return true;
  }

  throwFrag(userId: string): boolean {
    const p = this.players.get(userId);
    if (!p || !p.state.alive || p.state.nadesLeft <= 0) return false;
    p.state.nadesLeft -= 1;

    const eyeY = getPlayerEyeHeight(p.state);
    const dir = yawPitchToDir(p.state.yaw, p.state.pitch);
    const eyeOrigin = {
      x: p.state.pos.x,
      y: p.state.pos.y + eyeY,
      z: p.state.pos.z
    };
    const wallDist = raycastMap(eyeOrigin, dir, 0.6, this.map);
    const spawnOffset = Math.max(0, wallDist - 0.16);
    const nade: GrenadeSimState = {
      id: this.nextNadeId++,
      ownerId: p.userId,
      ownerHash: p.idHash,
      team: p.team,
      pos: {
        x: eyeOrigin.x + dir.x * spawnOffset,
        y: eyeOrigin.y + dir.y * spawnOffset,
        z: eyeOrigin.z + dir.z * spawnOffset
      },
      vel: {
        x: dir.x * FRAG_SPEC.throwSpeed + p.state.vel.x * 0.25,
        y: dir.y * FRAG_SPEC.throwSpeed + FRAG_SPEC.upwardBoost,
        z: dir.z * FRAG_SPEC.throwSpeed + p.state.vel.z * 0.25
      },
      fuseRemaining: FRAG_SPEC.fuseSec
    };
    this.grenades.push(nade);
    return true;
  }

  recordHistoryFrame(ts = Date.now()): void {
    const cloned = new Map<string, PlayerSimState>();
    for (const [id, p] of this.players) {
      cloned.set(id, { ...p.state, pos: { ...p.state.pos }, vel: { ...p.state.vel } });
    }
    this.history.push({ ts, players: cloned });
    if (this.history.length > 45) this.history.shift();
  }

  private getRewoundTargets(clientTime: number, now: number): PlayerSimState[] {
    const clampedTargetTs = Math.max(now - 250, Math.min(now, clientTime));
    if (this.history.length === 0) {
      return Array.from(this.players.values()).map((p) => p.state);
    }
    let best = this.history[this.history.length - 1];
    let bestDiff = Math.abs(best.ts - clampedTargetTs);
    for (let i = this.history.length - 2; i >= 0; i--) {
      const diff = Math.abs(this.history[i].ts - clampedTargetTs);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = this.history[i];
      }
    }
    return Array.from(best.players.values());
  }

  handleBinaryMessage(userId: string, bytes: Uint8Array, now = Date.now()): RoomEvent[] {
    if (bytes.byteLength === 0) return [];
    const type = bytes[0];
    const p = this.players.get(userId);
    if (!p) return [];

    if (type === BIN_MSG.C2S_INPUT) {
      const frame = decodeInput(bytes);
      p.lastInput = frame;
      p.lastAckSeq = frame.seq;
      if (!p.inputWindowStart || now - p.inputWindowStart >= 100) {
        p.inputWindowStart = now;
        p.inputWindowCount = 0;
      }
      if ((p.inputWindowCount ?? 0) >= 5) {
        return [];
      }
      p.inputWindowCount = (p.inputWindowCount ?? 0) + 1;
      if (p.state.alive) {
        p.state = stepPlayerPhysics(p.state, frame, this.map, this.modifiers, 1 / 60);
      }
      return [];
    }

    if (type === BIN_MSG.C2S_FIRE) {
      const fire = decodeFire(bytes);
      return this.processFire(p, fire.aimYaw, fire.aimPitch, fire.isAds, fire.clientTime, now);
    }

    return [];
  }

  private processFire(
    attacker: RoomParticipant,
    aimYaw: number,
    aimPitch: number,
    isAds: boolean,
    clientTime: number,
    now: number
  ): RoomEvent[] {
    if (!attacker.state.alive || this.ended) return [];
    const rawDYaw = Math.abs(aimYaw - attacker.state.yaw) % (Math.PI * 2);
    const dYaw = rawDYaw > Math.PI ? Math.PI * 2 - rawDYaw : rawDYaw;
    const dPitch = Math.abs(aimPitch - attacker.state.pitch);
    if (dYaw > 1.0 || dPitch > 1.0) return [];
    const events: RoomEvent[] = [];

    // Slot 1: Knife melee
    if (attacker.state.activeSlot === 1) {
      if (now - attacker.lastFireAt < KNIFE_SPEC.cooldownSec * 1000) return [];
      attacker.lastFireAt = now;
      const origin = {
        x: attacker.state.pos.x,
        y: attacker.state.pos.y + getPlayerEyeHeight(attacker.state),
        z: attacker.state.pos.z
      };
      const dir = yawPitchToDir(aimYaw, aimPitch);
      const targets = this.getRewoundTargets(clientTime, now).filter(
        (t) => this.mode === 'ffa' || t.team !== attacker.team
      );
      const hit = raycastMapAndPlayers(origin, dir, KNIFE_SPEC.range, this.map, targets, attacker.userId);
      if (hit.playerHit) {
        const victim = this.players.get(hit.playerHit.playerId);
        if (victim && victim.state.alive) {
          const victimFwd = yawPitchToDir(victim.state.yaw, 0);
          const dot = dir.x * victimFwd.x + dir.z * victimFwd.z;
          const dmg = Math.round((dot > 0.35 ? KNIFE_SPEC.backstabDamage : KNIFE_SPEC.frontDamage) * DMG_MULT[this.modifiers.damageMult]);
          this.applyDamage(attacker, victim, dmg, false, 4, now, events);
        }
      }
      return events;
    }

    const isPistol = attacker.state.activeSlot === 3;
    if (attacker.state.activeSlot !== 0 && !isPistol) return [];
    if (attacker.state.reloadingUntil > now) return [];

    const spec = isPistol ? PISTOL_SPEC : WEAPONS[attacker.state.weaponId];
    const minIntervalMs = (60_000 / spec.rpm) / FIRE_RATE_MULT[this.modifiers.fireRateMult];
    if (now - attacker.lastFireAt < minIntervalMs * 0.85) return [];
    const currentAmmo = isPistol ? (attacker.state.pistolAmmo ?? PISTOL_SPEC.magSize) : attacker.state.ammo;
    if (!this.modifiers.infiniteAmmo && currentAmmo <= 0) return [];

    attacker.lastFireAt = now;
    if (!this.modifiers.infiniteAmmo) {
      if (isPistol) {
        const nextAmmo = Math.max(0, currentAmmo - 1);
        attacker.state.pistolAmmo = nextAmmo;
        if (nextAmmo === 0) {
          attacker.state.reloadingUntil = now + spec.reloadSec * RELOAD_MULT[this.modifiers.reloadSpeed] * 1000;
        }
      } else {
        attacker.state.ammo = Math.max(0, attacker.state.ammo - 1);
        if (attacker.state.ammo === 0) {
          attacker.state.reloadingUntil = now + spec.reloadSec * RELOAD_MULT[this.modifiers.reloadSpeed] * 1000;
        }
      }
    }

    const origin = {
      x: attacker.state.pos.x,
      y: attacker.state.pos.y + getPlayerEyeHeight(attacker.state),
      z: attacker.state.pos.z
    };

    const spreadBase = isAds ? spec.adsSpreadRad : spec.hipSpreadRad;
    const airMult =
      attacker.state.grounded
        ? 1.0
        : this.modifiers.jumpAccuracy === 'perfect'
          ? 1.0
          : this.modifiers.jumpAccuracy === 'normal'
            ? 1.6
            : 3.0;
    const spread = spreadBase * airMult;

    const targets = this.getRewoundTargets(clientTime, now).filter(
      (t) => this.mode === 'ffa' || t.team !== attacker.team
    );

    const zeroSpread = isAds && (attacker.state.grounded || this.modifiers.jumpAccuracy === 'perfect');
    for (let i = 0; i < spec.pellets; i++) {
      const sy = aimYaw + (i === 0 && spec.pellets === 1 && zeroSpread ? 0 : (Math.random() - 0.5) * 2 * spread);
      const sp = aimPitch + (i === 0 && spec.pellets === 1 && zeroSpread ? 0 : (Math.random() - 0.5) * 2 * spread);
      const dir = yawPitchToDir(sy, sp);
      const hit = raycastMapAndPlayers(origin, dir, spec.maxRange, this.map, targets, attacker.userId);
      const endPos = hit.playerHit?.hitPos ?? hit.mapHitPos ?? {
        x: origin.x + dir.x * spec.maxRange,
        y: origin.y + dir.y * spec.maxRange,
        z: origin.z + dir.z * spec.maxRange
      };
      events.push({
        kind: 'tracer',
        json: { type: 'tracer', shooterId: attacker.userId, from: origin, to: endPos }
      });

      if (hit.playerHit) {
        if (this.modifiers.headshotsOnly && !hit.playerHit.isHeadshot) continue;
        const victim = this.players.get(hit.playerHit.playerId);
        if (!victim || !victim.state.alive) continue;
        const raw = spec.baseDamage * (hit.playerHit.isHeadshot ? spec.headshotMult : 1.0);
        const dmg = Math.round(raw * DMG_MULT[this.modifiers.damageMult]);
        this.applyDamage(attacker, victim, dmg, hit.playerHit.isHeadshot, isPistol ? 6 : weaponToCode(attacker.state.weaponId), now, events);
      }
    }

    return events;
  }

  private applyDamage(
    attacker: RoomParticipant | null,
    victim: RoomParticipant,
    damage: number,
    isHeadshot: boolean,
    weaponCode: number,
    now: number,
    events: RoomEvent[]
  ): void {
    if (!victim.state.alive || damage <= 0) return;
    victim.state.hp = Math.max(0, victim.state.hp - damage);
    events.push({
      kind: 'hit',
      binary: encodeHitEvent(attacker?.idHash ?? 0, damage, isHeadshot)
    });

    if (victim.state.hp === 0) {
      victim.state.alive = false;
      victim.deaths += 1;
      victim.respawnAllowedAt = now + RESPAWN_MS[this.modifiers.respawnTime];

      if (attacker && attacker.userId !== victim.userId) {
        attacker.kills += 1;
        attacker.score += isHeadshot ? 125 : 100;
        if (isHeadshot) attacker.headshots += 1;
        if (weaponCode >= 0 && weaponCode <= 3) {
          const w = codeToWeapon(weaponCode);
          attacker.weaponKills[w] = (attacker.weaponKills[w] ?? 0) + 1;
        }
        if (this.mode === 'tdm') {
          this.teamScores[attacker.team] += 1;
        }
        if (this.modifiers.healOnKill === 'half') {
          attacker.state.hp = Math.min(attacker.state.maxHp, attacker.state.hp + Math.round(attacker.state.maxHp * 0.5));
        } else if (this.modifiers.healOnKill === 'full') {
          attacker.state.hp = attacker.state.maxHp;
        }
      }

      events.push({
        kind: 'kill',
        binary: encodeKillEvent({
          killerHash: attacker?.idHash ?? victim.idHash,
          victimHash: victim.idHash,
          weaponCode,
          isHeadshot
        }),
        json: {
          type: 'killfeed',
          killer: attacker?.username ?? victim.username,
          victim: victim.username,
          weaponCode,
          isHeadshot
        }
      });

      this.checkWinCondition();
    }
  }

  stepTick(dt: number, now = Date.now()): RoomEvent[] {
    if (this.ended) return [];
    this.serverTick += 1;
    const events: RoomEvent[] = [];

    if (this.started) {
      this.matchRemainingSec = Math.max(0, this.matchRemainingSec - dt);
      if (this.matchRemainingSec <= 0) {
        this.finishMatch();
      }
    }

    // Complete reloads & health regen
    for (const p of this.players.values()) {
      if (p.state.alive && p.state.reloadingUntil > 0 && now >= p.state.reloadingUntil) {
        if (p.state.activeSlot === 3) {
          p.state.pistolAmmo = PISTOL_SPEC.magSize;
        } else {
          p.state.ammo = WEAPONS[p.state.weaponId].magSize;
        }
        p.state.reloadingUntil = 0;
      }
      if (p.state.alive && this.modifiers.healthRegen !== 'none' && p.state.hp < p.state.maxHp) {
        const rate = this.modifiers.healthRegen === 'fast' ? 12 : 4;
        p.state.hp = Math.min(p.state.maxHp, p.state.hp + rate * dt);
      }
    }

    // Step grenades
    const remaining: GrenadeSimState[] = [];
    for (const g of this.grenades) {
      const res = stepGrenade(g, this.map, dt);
      if (res.detonated) {
        events.push({ kind: 'explosion', binary: encodeExplosion(res.nade.pos) });
        const owner = this.players.get(res.nade.ownerId) ?? null;
        for (const v of this.players.values()) {
          if (!v.state.alive) continue;
          const isSelf = v.userId === res.nade.ownerId;
          if (!isSelf && this.mode === 'tdm' && v.team === res.nade.team) continue;
          const origin = { x: res.nade.pos.x, y: res.nade.pos.y + 0.1, z: res.nade.pos.z };
          const targetChest = { x: v.state.pos.x, y: v.state.pos.y + 0.9, z: v.state.pos.z };
          const dx = targetChest.x - origin.x;
          const dy = targetChest.y - origin.y;
          const dz = targetChest.z - origin.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist > 0.05) {
            const blockedAt = raycastMap(origin, { x: dx / dist, y: dy / dist, z: dz / dist }, dist, this.map);
            if (blockedAt < dist - 0.15) continue;
          }
          const dmg = computeGrenadeDamage(dist, isSelf);
          if (dmg > 0) {
            this.applyDamage(owner, v, dmg, false, 5, now, events);
          }
        }
      } else {
        remaining.push(res.nade);
      }
    }
    this.grenades = remaining;

    if (this.serverTick % 2 === 0) {
      this.recordHistoryFrame(now);
    }

    return events;
  }

  private checkWinCondition(): void {
    if (this.ended) return;
    if (this.mode === 'tdm' && (this.teamScores[0] >= 50 || this.teamScores[1] >= 50)) {
      this.finishMatch();
    } else if (this.mode === 'ffa') {
      for (const p of this.players.values()) {
        if (p.kills >= 25) {
          this.finishMatch();
          break;
        }
      }
    }
  }

  finishMatch(): void {
    if (this.ended) return;
    this.ended = true;
    this.onMatchEndCallback?.(this);
  }

  encodeSnapshotFor(userId: string, now = Date.now()): ArrayBuffer {
    const p = this.players.get(userId);
    return encodeSnapshot({
      serverTick: this.serverTick,
      ackSeq: p?.lastAckSeq ?? 0,
      matchRemainingSec: Math.ceil(this.matchRemainingSec),
      teamScores: this.teamScores,
      players: Array.from(this.players.values()).map((x) => ({
        idHash: x.idHash,
        pos: x.state.pos,
        vel: x.state.vel,
        yaw: x.state.yaw,
        pitch: x.state.pitch,
        hp: Math.round(x.state.hp),
        maxHp: Math.round(x.state.maxHp),
        flags:
          (x.state.alive ? 1 : 0) |
          (x.state.crouching ? 2 : 0) |
          (x.state.sliding ? 4 : 0) |
          (x.team === 1 ? 8 : 0) |
          (x.state.grounded ? 16 : 0) |
          (x.state.reloadingUntil > now ? 32 : 0),
        weaponId: x.state.weaponId,
        activeSlot: x.state.activeSlot,
        ammo: x.state.ammo,
        nadesLeft: x.state.nadesLeft
      })),
      grenades: this.grenades.map((g) => ({ id: g.id, pos: g.pos, vel: g.vel }))
    });
  }

  toLobbySummary() {
    return {
      id: this.id,
      code: this.code,
      mapId: this.mapId,
      mode: this.mode,
      isRanked: this.isRanked,
      isPublic: this.isPublic,
      hostUserId: this.hostUserId,
      started: this.started,
      ended: this.ended,
      matchRemainingSec: Math.ceil(this.matchRemainingSec),
      teamScores: this.teamScores,
      modifiers: this.modifiers,
      players: Array.from(this.players.values()).map((p) => ({
        userId: p.userId,
        idHash: p.idHash,
        username: p.username,
        clanTag: p.clanTag,
        team: p.team,
        spectating: p.spectating,
        ready: p.ready,
        kills: p.kills,
        deaths: p.deaths,
        score: p.score,
        equippedSkins: p.equippedSkins
      }))
    };
  }
}

function yawPitchToDir(yaw: number, pitch: number): Vec3 {
  const cosP = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cosP,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cosP
  };
}
