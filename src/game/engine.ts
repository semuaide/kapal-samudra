import * as THREE from "three";
import {
  buildBossFrigate,
  buildEnemySloop,
  buildFortTower,
  buildPickupMesh,
  buildPlayerGalleon,
  buildSeaSerpent,
  buildSeaStack,
  buildTropicalIsland,
  type FortTowerRig,
  type PlayerShipRig,
  type SeaSerpentRig,
} from "./models";
import { getAdaptiveProfile, type AdaptiveProfile, type AdaptiveState } from "./adaptive";
import { audio } from "./audio";

export type GamePhase = "title" | "playing" | "ended";

export type SkillId = "twin" | "harpoon" | "tailwind" | "repair";

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  score: number;
  wave: number;
  maxWaves: number;
  enemiesLeft: number;
  sunkCount: number;
  surgeCooldown: number; // 0..1 (0 = ready)
  surgeActive: boolean;
  skills: SkillId[];
  toast: string | null;
  boss: { name: string; hp: number; maxHp: number } | null;
  tierLabel: string;
}

export interface RunSummary {
  won: boolean;
  score: number;
  wave: number;
  sunkCount: number;
  hpRatio: number;
}

interface Obstacle {
  x: number;
  z: number;
  radius: number;
}

type EnemyKind = "sloop" | "serpent" | "fort" | "boss";

interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  mesh: THREE.Group;
  serpentRig?: SeaSerpentRig;
  fortRig?: FortTowerRig;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  orbitDir: number;
  phaseOffset: number;
  hitFlash: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  fromPlayer: boolean;
  kind: "cannon" | "harpoon" | "serpent";
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
  targetId?: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  life: number;
  maxLife: number;
  grow: number;
  spin: number;
  kind: "wake" | "splash" | "splinter" | "fire" | "smoke";
}

interface Pickup {
  mesh: THREE.Group;
  kind: "treasure" | "repair";
  x: number;
  z: number;
  bobOffset: number;
  life: number;
}

const ARENA_LIMIT = 66;
const MAX_WAVES = 3;

const SKILL_ORDER: { id: SkillId; label: string; threshold: number }[] = [
  { id: "twin", label: "Meriam Kembar", threshold: 180 },
  { id: "harpoon", label: "Harpun Kraken", threshold: 420 },
  { id: "tailwind", label: "Angin Buritan", threshold: 720 },
  { id: "repair", label: "Kru Perbaikan", threshold: 1050 },
];

export function getWaveHeight(x: number, z: number, t: number): number {
  return (
    Math.sin(x * 0.18 + t * 1.75) * 0.52 +
    Math.cos(z * 0.15 - t * 1.4) * 0.42 +
    Math.sin((x + z) * 0.11 + t * 1.05) * 0.28
  );
}

export class SamudraEngine {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private oceanMesh!: THREE.Mesh;
  private oceanBasePos!: Float32Array;
  private clouds: THREE.Group[] = [];
  private playerRig!: PlayerShipRig;

  private obstacles: Obstacle[] = [];
  private enemies: EnemyEntity[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private pickups: Pickup[] = [];

  private phase: GamePhase = "title";
  private profile: AdaptiveProfile;
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;

  // Player state
  private px = 0;
  private pz = 14;
  private pyaw = 0; // 0 = facing -Z
  private pspeed = 0;
  private hp = 100;
  private maxHp = 100;
  private score = 0;
  private wave = 1;
  private sunkCount = 0;
  private nextEnemyId = 1;

  // Combat & Skills
  private cannonCd = 0;
  private surgeCd = 0;
  private surgeTimer = 0;
  private harpoonCd = 1.6;
  private wakeTimer = 0;
  private shakeTimer = 0;
  private shakeAmp = 0;
  private skills: SkillId[] = [];
  private toast: string | null = null;
  private toastTimer = 0;
  private waveBannerDelay = 0;

  // Input state
  private joyX = 0;
  private joyY = 0;
  private keys = new Set<string>();
  private fireHeld = false;

  // Camera smoothing
  private camPos = new THREE.Vector3(0, 12, 32);
  private camLook = new THREE.Vector3(0, 2, 10);

  // Shared particle geometries & materials
  private geoBall = new THREE.SphereGeometry(0.28, 8, 8);
  private geoHarpoon = new THREE.ConeGeometry(0.22, 1.8, 6);
  private geoDrop = new THREE.SphereGeometry(0.24, 6, 6);
  private geoSplinter = new THREE.BoxGeometry(0.18, 0.1, 0.72);
  private geoWake = new THREE.RingGeometry(0.45, 0.9, 14);

  private matCannonPlayer = new THREE.MeshStandardMaterial({ color: 0x262930, emissive: 0xff6a1a, emissiveIntensity: 0.7, roughness: 0.4 });
  private matCannonEnemy = new THREE.MeshStandardMaterial({ color: 0x2b1818, emissive: 0xe62e3d, emissiveIntensity: 0.85, roughness: 0.4 });
  private matSerpentBolt = new THREE.MeshStandardMaterial({ color: 0x45ffc2, emissive: 0x10d696, emissiveIntensity: 1.4 });
  private matHarpoon = new THREE.MeshStandardMaterial({ color: 0x7ef3ff, emissive: 0x25d4ff, emissiveIntensity: 1.3 });

  private onHud: (hud: HudSnapshot) => void;
  private onEnd: (summary: RunSummary) => void;
  private hudEmitAcc = 0;

  constructor(
    canvas: HTMLCanvasElement,
    adaptive: AdaptiveState,
    onHud: (hud: HudSnapshot) => void,
    onEnd: (summary: RunSummary) => void
  ) {
    this.canvas = canvas;
    this.profile = getAdaptiveProfile(adaptive);
    this.onHud = onHud;
    this.onEnd = onEnd;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x6ecceb);
    this.scene.fog = new THREE.FogExp2(0x7ad4ee, 0.0036);

    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.5, 280);
    this.camera.position.copy(this.camPos);

    this.setupLightsAndSky();
    this.setupOcean();
    this.setupArchipelago();

    this.playerRig = buildPlayerGalleon();
    this.scene.add(this.playerRig.root);
    this.playerRig.root.position.set(this.px, 0, this.pz);

    // Ambient scenic rival sloop on title screen
    this.spawnTitleShowcase();

    window.addEventListener("resize", this.handleResize);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);

    this.lastTime = performance.now();
    this.emitHud();
    this.loop(this.lastTime);
  }

  private setupLightsAndSky(): void {
    const hemi = new THREE.HemisphereLight(0xd9f7ff, 0x0b6c84, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4d4, 2.05);
    sun.position.set(42, 62, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 180;
    const d = 62;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);

    // Warm golden sun disc in the tropical sky
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(7.5, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff5c0, fog: false })
    );
    sunDisc.position.set(78, 72, -95);
    this.scene.add(sunDisc);

    // Fluffy tropical sunlit clouds
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
    for (let i = 0; i < 12; i++) {
      const cg = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2 + (p % 2) * 1.4, 0), cloudMat);
        puff.position.set((p - 1) * 3.1, (p % 2) * 0.9, (p % 3) * 0.8);
        puff.scale.set(1.3, 0.68, 1.0);
        cg.add(puff);
      }
      const ang = (i / 12) * Math.PI * 2;
      const dist = 58 + (i % 3) * 26;
      cg.position.set(Math.cos(ang) * dist, 28 + (i % 4) * 4, Math.sin(ang) * dist);
      this.scene.add(cg);
      this.clouds.push(cg);
    }
  }

  private setupOcean(): void {
    const geo = new THREE.PlaneGeometry(250, 250, 56, 56);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    this.oceanBasePos = new Float32Array(pos.array.length);
    this.oceanBasePos.set(pos.array as Float32Array);

    const colors = new Float32Array(pos.count * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.25,
      metalness: 0.14,
      flatShading: true,
    });
    this.oceanMesh = new THREE.Mesh(geo, mat);
    this.oceanMesh.receiveShadow = true;
    this.scene.add(this.oceanMesh);
    this.updateOceanWaves(0);
  }

  private updateOceanWaves(t: number): void {
    const geo = this.oceanMesh.geometry as THREE.PlaneGeometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = geo.attributes.color as THREE.BufferAttribute;

    for (let i = 0; i < pos.count; i++) {
      const bx = this.oceanBasePos[i * 3];
      const bz = this.oceanBasePos[i * 3 + 2];
      const y = getWaveHeight(bx, bz, t);
      pos.setY(i, y);

      // Rich Caribbean sunlit turquoise: deep sapphire troughs -> bright turquoise -> sparkling white foam crests
      const norm = Math.max(0, Math.min(1, (y + 1.15) / 2.3));
      const crest = norm > 0.76 ? (norm - 0.76) * 2.4 : 0;
      const r = 0.01 + norm * 0.11 + crest * 0.85;
      const g = 0.24 + norm * 0.44 + crest * 0.42;
      const b = 0.42 + norm * 0.42 + crest * 0.26;
      col.setXYZ(i, Math.min(1, r), Math.min(1, g), Math.min(1, b));
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    geo.computeVertexNormals();
  }

  private setupArchipelago(): void {
    const islandSpecs = [
      { x: -34, z: -26, r: 7.4, seed: 1 },
      { x: 38, z: -30, r: 8.2, seed: 2 },
      { x: -42, z: 24, r: 6.8, seed: 3 },
      { x: 36, z: 28, r: 7.2, seed: 4 },
      { x: 0, z: -50, r: 8.5, seed: 5 },
      { x: -6, z: 48, r: 6.4, seed: 6 },
    ];
    for (const sp of islandSpecs) {
      const island = buildTropicalIsland(sp.r, sp.seed);
      island.position.set(sp.x, -0.1, sp.z);
      this.scene.add(island);
      this.obstacles.push({ x: sp.x, z: sp.z, radius: sp.r * 0.95 });
    }

    const stackSpecs = [
      { x: -18, z: -12, s: 0.95 },
      { x: 22, z: -8, s: 1.1 },
      { x: 18, z: 18, s: 0.85 },
      { x: -24, z: 14, s: 1.0 },
      { x: 4, z: -26, s: 0.9 },
    ];
    for (const st of stackSpecs) {
      const stack = buildSeaStack(st.s);
      stack.position.set(st.x, -0.1, st.z);
      this.scene.add(stack);
      this.obstacles.push({ x: st.x, z: st.z, radius: 2.3 * st.s });
    }
  }

  private clearDynamicEntities(): void {
    for (const e of this.enemies) this.scene.remove(e.mesh);
    this.enemies = [];
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const pk of this.pickups) this.scene.remove(pk.mesh);
    this.pickups = [];
  }

  private spawnTitleShowcase(): void {
    this.clearDynamicEntities();
    // Put a couple of scenic floating treasure crates nearby
    this.spawnPickup("treasure", -8, 4);
    this.spawnPickup("treasure", 9, -4);
  }

  public updateAdaptive(state: AdaptiveState): void {
    this.profile = getAdaptiveProfile(state);
    this.emitHud();
  }

  public startNewRun(adaptive: AdaptiveState): void {
    this.profile = getAdaptiveProfile(adaptive);
    this.clearDynamicEntities();

    this.phase = "playing";
    this.px = 0;
    this.pz = 16;
    this.pyaw = 0;
    this.pspeed = 7.5;
    this.maxHp = 100;
    this.hp = 100;
    this.score = 0;
    this.wave = 1;
    this.sunkCount = 0;
    this.cannonCd = 0;
    this.surgeCd = 0;
    this.surgeTimer = 0;
    this.harpoonCd = 1.8;
    this.skills = [];
    this.showToast("Gelombang 1 — Teluk Karang!");

    this.spawnWave(1);
    this.spawnPickup("treasure", -9, 3);
    this.spawnPickup("treasure", 10, 0);
    this.spawnPickup("repair", 0, -10);

    audio.unlock();
    audio.startBgm();
    this.emitHud();
  }

  public returnToTitle(): void {
    this.phase = "title";
    this.px = 0;
    this.pz = 14;
    this.pyaw = 0;
    this.spawnTitleShowcase();
    audio.stopBgm();
    this.emitHud();
  }

  public setJoystick(x: number, y: number): void {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  public setFireHeld(held: boolean): void {
    this.fireHeld = held;
    if (held && this.phase === "playing") {
      this.tryFireBroadside();
    }
  }

  public triggerBroadside(): void {
    if (this.phase === "playing") {
      this.tryFireBroadside();
    }
  }

  public triggerWindSurge(): void {
    if (this.phase !== "playing" || this.surgeCd > 0) return;
    this.surgeTimer = 2.6;
    const hasTailwind = this.skills.includes("tailwind");
    this.surgeCd = hasTailwind ? 4.8 : 6.4;
    audio.boost();
    this.addShake(0.28, 0.25);
    // Burst of seafoam & golden wind sparks
    for (let i = 0; i < 12; i++) {
      this.spawnParticle("splash", this.px, 0.6, this.pz, (Math.random() - 0.5) * 9, 2 + Math.random() * 4, (Math.random() - 0.5) * 9);
    }
    this.emitHud();
  }

  private showToast(msg: string): void {
    this.toast = msg;
    this.toastTimer = 2.4;
  }

  private addShake(amp: number, duration: number): void {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnWave(waveNum: number): void {
    this.wave = waveNum;
    if (waveNum === 1) {
      // 3 Rival Pirate Sloops
      this.spawnEnemy("sloop", -18, -22);
      this.spawnEnemy("sloop", 16, -24);
      this.spawnEnemy("sloop", 0, -34);
    } else if (waveNum === 2) {
      // 2 Emerging Giant Sea Serpents + 1 Armored Wooden Fort Tower + 1 Rival Sloop
      this.spawnEnemy("serpent", -22, -16);
      this.spawnEnemy("serpent", 24, -14);
      this.spawnEnemy("fort", 0, -36);
      this.spawnEnemy("sloop", -10, -30);
    } else {
      // Wave 3: Cursed Admiral Frigate Boss + Escort Sloop + Sea Serpent!
      this.spawnEnemy("boss", 0, -32);
      this.spawnEnemy("sloop", -22, -20);
      this.spawnEnemy("serpent", 22, -18);
    }
  }

  private spawnEnemy(kind: EnemyKind, x: number, z: number): void {
    let mesh: THREE.Group;
    let serpentRig: SeaSerpentRig | undefined;
    let fortRig: FortTowerRig | undefined;
    let baseHp = 55;
    let radius = 2.5;

    if (kind === "sloop") {
      mesh = buildEnemySloop();
      baseHp = 52;
      radius = 2.4;
    } else if (kind === "serpent") {
      serpentRig = buildSeaSerpent();
      mesh = serpentRig.root;
      baseHp = 68;
      radius = 2.7;
    } else if (kind === "fort") {
      fortRig = buildFortTower();
      mesh = fortRig.root;
      baseHp = 105;
      radius = 3.4;
    } else {
      mesh = buildBossFrigate();
      baseHp = 230;
      radius = 4.6;
    }

    const scaledHp = Math.round(baseHp * this.profile.enemyHpMul);
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);

    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      mesh,
      serpentRig,
      fortRig,
      x,
      z,
      yaw: Math.atan2(this.px - x, this.pz - z) + Math.PI,
      radius,
      hp: scaledHp,
      maxHp: scaledHp,
      fireCd: 1.2 + Math.random() * 1.4,
      orbitDir: Math.random() < 0.5 ? -1 : 1,
      phaseOffset: Math.random() * Math.PI * 2,
      hitFlash: 0,
    });
  }

  private spawnPickup(kind: "treasure" | "repair", x: number, z: number): void {
    const mesh = buildPickupMesh(kind);
    mesh.position.set(x, 0.35, z);
    this.scene.add(mesh);
    this.pickups.push({
      mesh,
      kind,
      x,
      z,
      bobOffset: Math.random() * Math.PI * 2,
      life: 28,
    });
  }

  private tryFireBroadside(): void {
    if (this.cannonCd > 0) return;
    const hasTwin = this.skills.includes("twin");
    this.cannonCd = hasTwin ? 0.52 : 0.62;

    const fwdX = -Math.sin(this.pyaw);
    const fwdZ = -Math.cos(this.pyaw);
    const rightX = Math.cos(this.pyaw);
    const rightZ = -Math.sin(this.pyaw);

    // Fire port & starboard broadsides (double deck if Twin Broadside unlocked!)
    const offsets = hasTwin ? [-1.0, 0.25, 1.35] : [-0.65, 0.75];
    for (const side of [-1, 1]) {
      for (const zOff of offsets) {
        const sx = this.px + rightX * side * 1.65 + fwdX * zOff;
        const sz = this.pz + rightZ * side * 1.65 + fwdZ * zOff;
        const spread = (Math.random() - 0.5) * 0.14;
        const dirX = rightX * side + fwdX * spread;
        const dirZ = rightZ * side + fwdZ * spread;
        this.spawnProjectile("cannon", true, sx, 1.25, sz, dirX * 29, 5.2, dirZ * 29, hasTwin ? 22 : 20);
        this.spawnParticle("smoke", sx, 1.25, sz, dirX * 3.5, 1.8, dirZ * 3.5);
      }
    }

    // Smart bow chaser shot aimed at nearest enemy in front/mid range so mobile play feels super responsive!
    const nearest = this.findNearestEnemy(this.px, this.pz, 44);
    if (nearest) {
      const dx = nearest.x - this.px;
      const dz = nearest.z - this.pz;
      const dist = Math.hypot(dx, dz) || 1;
      const speed = 34;
      const flightT = Math.min(1.4, dist / speed);
      const vy = 0.5 * 14 * flightT + 1.2;
      this.spawnProjectile(
        "cannon",
        true,
        this.px + fwdX * 2.8,
        1.45,
        this.pz + fwdZ * 2.8,
        (dx / dist) * speed,
        vy,
        (dz / dist) * speed,
        hasTwin ? 26 : 24
      );
    }

    audio.cannon();
    this.addShake(0.24, 0.16);
  }

  private fireAutoHarpoon(): void {
    const target = this.findNearestEnemy(this.px, this.pz, 48);
    if (!target) return;
    const dx = target.x - this.px;
    const dz = target.z - this.pz;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = 36;
    this.spawnProjectile("harpoon", true, this.px, 2.1, this.pz, (dx / dist) * speed, 3.8, (dz / dist) * speed, 34, target.id);
    audio.skill();
  }

  private findNearestEnemy(x: number, z: number, maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxRange;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private spawnProjectile(
    kind: "cannon" | "harpoon" | "serpent",
    fromPlayer: boolean,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    damage: number,
    targetId?: number
  ): void {
    const geo = kind === "harpoon" ? this.geoHarpoon : this.geoBall;
    const mat =
      kind === "harpoon"
        ? this.matHarpoon
        : kind === "serpent"
        ? this.matSerpentBolt
        : fromPlayer
        ? this.matCannonPlayer
        : this.matCannonEnemy;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (kind === "harpoon") {
      mesh.rotation.x = Math.PI / 2;
    }
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      fromPlayer,
      kind,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      damage,
      life: 2.6,
      targetId,
    });
  }

  private spawnParticle(
    kind: Particle["kind"],
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number
  ): void {
    if (this.particles.length > 160) return;

    let geo: THREE.BufferGeometry = this.geoDrop;
    let color = 0xffffff;
    let maxLife = 0.7;
    let gravity = 12;
    let grow = 0;
    let opacity = 0.85;

    if (kind === "wake") {
      geo = this.geoWake;
      color = 0xe8fdff;
      maxLife = 1.05;
      gravity = 0;
      grow = 2.6;
      opacity = 0.45;
    } else if (kind === "splash") {
      geo = this.geoDrop;
      color = 0xdbfaff;
      maxLife = 0.65;
      gravity = 16;
      grow = 0.4;
      opacity = 0.9;
    } else if (kind === "splinter") {
      geo = this.geoSplinter;
      color = 0x995826;
      maxLife = 0.85;
      gravity = 15;
      grow = 0;
      opacity = 1;
    } else if (kind === "fire") {
      geo = this.geoDrop;
      color = 0xff9b26;
      maxLife = 0.45;
      gravity = -2;
      grow = 2.8;
      opacity = 0.95;
    } else {
      geo = this.geoDrop;
      color = 0xd9e3e8;
      maxLife = 0.55;
      gravity = -1.5;
      grow = 2.2;
      opacity = 0.55;
    }

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: kind === "wake" ? THREE.DoubleSide : THREE.FrontSide,
      depthWrite: kind === "splinter",
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (kind === "wake") {
      mesh.rotation.x = -Math.PI / 2;
    }
    this.scene.add(mesh);

    this.particles.push({
      mesh,
      vx,
      vy,
      vz,
      gravity,
      life: maxLife,
      maxLife,
      grow,
      spin: kind === "splinter" ? (Math.random() - 0.5) * 14 : 0,
      kind,
    });
  }

  private burstSplash(x: number, z: number, count = 8): void {
    this.spawnParticle("wake", x, 0.14, z, 0, 0, 0);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 4.2;
      this.spawnParticle("splash", x, 0.4, z, Math.cos(a) * spd, 4.2 + Math.random() * 4.5, Math.sin(a) * spd);
    }
  }

  private burstWoodImpact(x: number, y: number, z: number, big = false): void {
    const n = big ? 16 : 7;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 5 : 3) + Math.random() * (big ? 7 : 4);
      this.spawnParticle("splinter", x, y, z, Math.cos(a) * spd, 4 + Math.random() * 5, Math.sin(a) * spd);
    }
    for (let i = 0; i < (big ? 8 : 3); i++) {
      this.spawnParticle("fire", x + (Math.random() - 0.5) * 1.4, y + 0.5, z + (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 2.5, 2 + Math.random() * 2.5, (Math.random() - 0.5) * 2.5);
    }
  }

  private checkAutoSkills(): void {
    for (const sk of SKILL_ORDER) {
      if (!this.skills.includes(sk.id) && this.score >= sk.threshold) {
        this.skills.push(sk.id);
        this.showToast(`⚡ Skill Aktif: ${sk.label}!`);
        audio.skill();
      }
    }
  }

  private resolveObstacleCollision(x: number, z: number, entityRadius: number): { x: number; z: number } {
    let nx = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, x));
    let nz = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, z));
    for (const ob of this.obstacles) {
      const dx = nx - ob.x;
      const dz = nz - ob.z;
      const minD = ob.radius + entityRadius;
      const d = Math.hypot(dx, dz);
      if (d < minD && d > 0.001) {
        nx = ob.x + (dx / d) * minD;
        nz = ob.z + (dz / d) * minD;
      }
    }
    return { x: nx, z: nz };
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (this.phase === "playing") {
      if (k === " " || k === "j") {
        e.preventDefault();
        this.tryFireBroadside();
      } else if (k === "shift" || k === "k") {
        e.preventDefault();
        this.triggerWindSurge();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    this.updateOceanWaves(this.elapsed);
    this.updateClouds(dt);

    if (this.phase === "title") {
      this.updateTitleScene(dt);
    } else if (this.phase === "playing") {
      this.updateGameplay(dt);
    } else {
      this.updateParticles(dt);
      this.animatePlayerVisuals(dt, 0);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateClouds(dt: number): void {
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].rotation.y += dt * 0.015;
      this.clouds[i].position.x += Math.sin(this.elapsed * 0.08 + i) * dt * 0.4;
    }
  }

  private updateTitleScene(dt: number): void {
    // Heroic pirate galleon framed dead-center in upper half above the title card, with tropical islands behind!
    this.px = Math.sin(this.elapsed * 0.45) * 1.8;
    this.pz = 14 + Math.cos(this.elapsed * 0.35) * 1.2;
    this.pyaw = 0.55 + Math.sin(this.elapsed * 0.3) * 0.14;

    this.animatePlayerVisuals(dt, Math.cos(this.elapsed * 0.45) * 0.18);

    this.wakeTimer -= dt;
    if (this.wakeTimer <= 0) {
      this.wakeTimer = 0.15;
      const backX = this.px + Math.sin(this.pyaw) * 3.2;
      const backZ = this.pz + Math.cos(this.pyaw) * 3.2;
      this.spawnParticle("wake", backX, 0.12, backZ, 0, 0, 0);
    }
    this.updateParticles(dt);
    this.updatePickups(dt);

    const desiredPos = new THREE.Vector3(this.px + 10.5, 8.2, this.pz + 14.5);
    const desiredLook = new THREE.Vector3(this.px - 0.3, -1.6, this.pz - 1.5);
    this.camPos.lerp(desiredPos, 1 - Math.exp(-5.0 * dt));
    this.camLook.lerp(desiredLook, 1 - Math.exp(-5.0 * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private updateGameplay(dt: number): void {
    // Cooldowns & auto-skills
    if (this.cannonCd > 0) this.cannonCd = Math.max(0, this.cannonCd - dt);
    if (this.surgeCd > 0) this.surgeCd = Math.max(0, this.surgeCd - dt);
    if (this.surgeTimer > 0) this.surgeTimer = Math.max(0, this.surgeTimer - dt);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast = null;
    }
    if (this.fireHeld && this.cannonCd <= 0) {
      this.tryFireBroadside();
    }

    // Auto-Skill: Repair Crew
    if (this.skills.includes("repair") && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + 2.6 * dt);
    }

    // Auto-Skill: Kraken Harpoon
    if (this.skills.includes("harpoon")) {
      this.harpoonCd -= dt;
      if (this.harpoonCd <= 0) {
        this.harpoonCd = 3.1;
        this.fireAutoHarpoon();
      }
    }

    // Combine Joystick + Keyboard Steering
    let steer = this.joyX;
    let throttle = -this.joyY; // joystick up = negative Y = forward
    if (this.keys.has("a") || this.keys.has("arrowleft")) steer -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) steer += 1;
    if (this.keys.has("w") || this.keys.has("arrowup")) throttle += 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) throttle -= 0.7;
    steer = Math.max(-1, Math.min(1, steer));
    throttle = Math.max(-0.5, Math.min(1, throttle));

    const hasTailwind = this.skills.includes("tailwind");
    const baseMaxSpd = hasTailwind ? 17.5 : 14.2;
    const surgeBonus = this.surgeTimer > 0 ? 1.55 : 1.0;
    const targetSpeed = (6.2 + Math.max(0, throttle) * (baseMaxSpd - 6.2) + Math.min(0, throttle) * 4.5) * surgeBonus;
    this.pspeed += (targetSpeed - this.pspeed) * Math.min(1, dt * 5.2);

    const turnRate = (hasTailwind ? 2.45 : 2.15) * (this.surgeTimer > 0 ? 1.12 : 1);
    this.pyaw -= steer * turnRate * dt;

    const fwdX = -Math.sin(this.pyaw);
    const fwdZ = -Math.cos(this.pyaw);
    const nextPos = this.resolveObstacleCollision(this.px + fwdX * this.pspeed * dt, this.pz + fwdZ * this.pspeed * dt, 2.3);
    this.px = nextPos.x;
    this.pz = nextPos.z;

    this.animatePlayerVisuals(dt, steer);

    // Foam wake trail behind player galleon
    this.wakeTimer -= dt;
    if (this.wakeTimer <= 0) {
      this.wakeTimer = this.surgeTimer > 0 ? 0.06 : 0.11;
      const backX = this.px + Math.sin(this.pyaw) * 3.15;
      const backZ = this.pz + Math.cos(this.pyaw) * 3.15;
      this.spawnParticle("wake", backX, 0.12, backZ, 0, 0, 0);
    }

    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);

    // Wave progression
    if (this.enemies.length === 0) {
      if (this.wave < MAX_WAVES) {
        this.waveBannerDelay += dt;
        if (this.waveBannerDelay >= 1.1) {
          this.waveBannerDelay = 0;
          const nextWave = this.wave + 1;
          this.score += 150;
          this.checkAutoSkills();
          this.spawnWave(nextWave);
          this.spawnPickup("repair", this.px + 10, this.pz - 10);
          this.spawnPickup("treasure", this.px - 10, this.pz - 8);
          this.showToast(
            nextWave === 2 ? "Gelombang 2 — Selat Ular Laut!" : "Gelombang 3 — Laksamana Terkutuk!"
          );
          audio.skill();
        }
      } else {
        this.finishRun(true);
        return;
      }
    }

    // Dynamic 3D Third-Person Chase Camera
    const camBack = this.surgeTimer > 0 ? 19.2 : 16.8;
    const camHeight = this.surgeTimer > 0 ? 12.2 : 11.2;
    const desiredPos = new THREE.Vector3(
      this.px + Math.sin(this.pyaw) * camBack,
      camHeight,
      this.pz + Math.cos(this.pyaw) * camBack
    );
    const desiredLook = new THREE.Vector3(
      this.px + fwdX * 7.5,
      1.6,
      this.pz + fwdZ * 7.5
    );
    this.camPos.lerp(desiredPos, 1 - Math.exp(-5.4 * dt));
    this.camLook.lerp(desiredLook, 1 - Math.exp(-7.2 * dt));

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const s = this.shakeAmp * (this.shakeTimer / 0.25);
      this.camera.position.set(
        this.camPos.x + (Math.random() - 0.5) * s,
        this.camPos.y + (Math.random() - 0.5) * s,
        this.camPos.z + (Math.random() - 0.5) * s
      );
    } else {
      this.camera.position.copy(this.camPos);
    }
    this.camera.lookAt(this.camLook);

    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.08) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }
  }

  private animatePlayerVisuals(dt: number, steer: number): void {
    const waveY = getWaveHeight(this.px, this.pz, this.elapsed);
    this.playerRig.root.position.set(this.px, waveY * 0.72, this.pz);
    this.playerRig.root.rotation.y = this.pyaw;
    // Natural sea roll & turn bank
    const targetRoll = -steer * 0.16 + Math.sin(this.elapsed * 2.1) * 0.05;
    const targetPitch = Math.cos(this.elapsed * 1.7) * 0.045 + (this.surgeTimer > 0 ? -0.05 : 0);
    this.playerRig.root.rotation.z += (targetRoll - this.playerRig.root.rotation.z) * Math.min(1, dt * 6);
    this.playerRig.root.rotation.x += (targetPitch - this.playerRig.root.rotation.x) * Math.min(1, dt * 6);

    // Wheel spin & billowing sails
    this.playerRig.wheel.rotation.z -= steer * dt * 5;
    const sailScale = this.surgeTimer > 0 ? 1.18 : 1.0 + Math.sin(this.elapsed * 3.5) * 0.03;
    this.playerRig.mainSail.scale.z = sailScale;
    this.playerRig.foreSail.scale.z = sailScale;

    // Fluttering red pennant vertices
    const pGeo = this.playerRig.pennant.geometry as THREE.PlaneGeometry;
    const pPos = pGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      pPos.setZ(i, Math.sin(this.elapsed * 9 - px * 3.2) * 0.14 * px);
    }
    pPos.needsUpdate = true;

    this.playerRig.bowFoam.scale.set(
      0.85 + Math.sin(this.elapsed * 6) * 0.06,
      (this.surgeTimer > 0 ? 1.95 : 1.65) + Math.cos(this.elapsed * 5) * 0.08,
      1
    );
  }

  private updateEnemies(dt: number): void {
    for (const e of this.enemies) {
      const dx = this.px - e.x;
      const dz = this.pz - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const angleToPlayer = Math.atan2(-dx, -dz);

      if (e.kind === "sloop" || e.kind === "boss") {
        const desiredDist = e.kind === "boss" ? 22 : 16;
        const moveSpeed = (e.kind === "boss" ? 6.6 : 9.4) * this.profile.enemySpeedMul;
        let targetYaw = angleToPlayer;
        if (dist < desiredDist + 4) {
          // Circle player for broadsides
          targetYaw = angleToPlayer + e.orbitDir * (Math.PI * 0.44);
        }
        const diff = Math.atan2(Math.sin(targetYaw - e.yaw), Math.cos(targetYaw - e.yaw));
        e.yaw += diff * Math.min(1, dt * (e.kind === "boss" ? 1.3 : 2.3));

        const nx = e.x - Math.sin(e.yaw) * moveSpeed * dt;
        const nz = e.z - Math.cos(e.yaw) * moveSpeed * dt;
        const resolved = this.resolveObstacleCollision(nx, nz, e.radius);
        e.x = resolved.x;
        e.z = resolved.z;

        const wy = getWaveHeight(e.x, e.z, this.elapsed);
        e.mesh.position.set(e.x, wy * 0.65, e.z);
        e.mesh.rotation.y = e.yaw;
        e.mesh.rotation.z = Math.sin(this.elapsed * 2 + e.phaseOffset) * 0.06;

        // Fire cannonballs
        e.fireCd -= dt * this.profile.enemyFireRateMul;
        if (e.fireCd <= 0 && dist < 44) {
          e.fireCd = e.kind === "boss" ? 1.65 : 2.45;
          const pSpeed = (e.kind === "boss" ? 24 : 21) * this.profile.projectileSpeedMul;
          const shots = e.kind === "boss" ? [-0.2, 0, 0.2] : [0];
          for (const sp of shots) {
            const aimA = Math.atan2(dx, dz) + sp;
            this.spawnProjectile(
              "cannon",
              false,
              e.x,
              2.0,
              e.z,
              Math.sin(aimA) * pSpeed,
              5.4,
              Math.cos(aimA) * pSpeed,
              e.kind === "boss" ? 13 : 9
            );
          }
          audio.cannon();
        }
      } else if (e.kind === "serpent") {
        // Giant Sea Serpent weaves & charges through the waves!
        const speed = 10.6 * this.profile.enemySpeedMul;
        const weave = Math.sin(this.elapsed * 2.8 + e.phaseOffset) * 0.52;
        const targetYaw = angleToPlayer + weave;
        const diff = Math.atan2(Math.sin(targetYaw - e.yaw), Math.cos(targetYaw - e.yaw));
        e.yaw += diff * Math.min(1, dt * 3.0);

        const nx = e.x - Math.sin(e.yaw) * speed * dt;
        const nz = e.z - Math.cos(e.yaw) * speed * dt;
        const resolved = this.resolveObstacleCollision(nx, nz, e.radius);
        e.x = resolved.x;
        e.z = resolved.z;

        e.mesh.position.set(e.x, 0.1, e.z);
        e.mesh.rotation.y = e.yaw;

        if (e.serpentRig) {
          e.serpentRig.head.position.y = 1.25 + Math.sin(this.elapsed * 4.5 + e.phaseOffset) * 0.55;
          for (let i = 0; i < e.serpentRig.segments.length; i++) {
            const seg = e.serpentRig.segments[i];
            seg.position.y = 0.45 + Math.sin(this.elapsed * 4.5 + e.phaseOffset - i * 0.65) * 0.72;
            seg.position.x = Math.cos(this.elapsed * 3.4 + e.phaseOffset - i * 0.55) * 0.45;
          }
        }

        e.fireCd -= dt * this.profile.enemyFireRateMul;
        if (e.fireCd <= 0 && dist < 38) {
          e.fireCd = 2.6;
          const pSpeed = 22 * this.profile.projectileSpeedMul;
          this.spawnProjectile("serpent", false, e.x, 1.8, e.z, (dx / dist) * pSpeed, 4.4, (dz / dist) * pSpeed, 10);
        }
      } else if (e.kind === "fort") {
        // Stationary Armored Wooden Fort Tower with rotating turret
        if (e.fortRig) {
          e.fortRig.turret.rotation.y = angleToPlayer;
        }
        e.fireCd -= dt * this.profile.enemyFireRateMul;
        if (e.fireCd <= 0 && dist < 50) {
          e.fireCd = 2.3;
          const pSpeed = 22 * this.profile.projectileSpeedMul;
          this.spawnProjectile("cannon", false, e.x, 4.1, e.z, (dx / dist) * pSpeed, 6.2, (dz / dist) * pSpeed, 12);
          audio.cannon();
        }
      }

      // Ramming collision with player
      if (dist < e.radius + 2.2) {
        const push = (e.radius + 2.3 - dist) * 0.6;
        this.px += (dx / dist) * push;
        this.pz += (dz / dist) * push;
        this.damagePlayer(this.surgeTimer > 0 ? 4 : 9);
      }
    }
  }

  private damagePlayer(amount: number): void {
    if (this.phase !== "playing") return;
    const reduced = this.surgeTimer > 0 ? amount * 0.55 : amount;
    this.hp = Math.max(0, this.hp - reduced);
    audio.hurt();
    this.addShake(0.42, 0.22);
    this.burstWoodImpact(this.px, 1.3, this.pz, false);
    if (this.hp <= 0) {
      this.finishRun(false);
    }
  }

  private damageEnemy(enemy: EnemyEntity, amount: number): void {
    enemy.hp -= amount;
    audio.hit();
    this.burstWoodImpact(enemy.x, 1.6, enemy.z, false);

    if (enemy.hp <= 0) {
      this.scene.remove(enemy.mesh);
      this.enemies = this.enemies.filter((e) => e.id !== enemy.id);
      this.sunkCount += 1;
      const pts = enemy.kind === "boss" ? 500 : enemy.kind === "fort" ? 180 : enemy.kind === "serpent" ? 140 : 110;
      this.score += pts;
      this.checkAutoSkills();
      audio.sink();
      this.addShake(enemy.kind === "boss" ? 0.75 : 0.45, 0.3);
      this.burstWoodImpact(enemy.x, 1.8, enemy.z, true);
      this.burstSplash(enemy.x, enemy.z, 12);

      // Adaptive repair barrel or treasure crate drop
      if (Math.random() < this.profile.repairDropChance) {
        this.spawnPickup("repair", enemy.x, enemy.z);
      } else {
        this.spawnPickup("treasure", enemy.x, enemy.z);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;

      // Homing guidance for Kraken Harpoon
      if (p.kind === "harpoon" && p.targetId !== undefined) {
        const tgt = this.enemies.find((e) => e.id === p.targetId);
        if (tgt) {
          const dx = tgt.x - p.x;
          const dz = tgt.z - p.z;
          const d = Math.hypot(dx, dz) || 1;
          p.vx += ((dx / d) * 38 - p.vx) * Math.min(1, dt * 7);
          p.vz += ((dz / d) * 38 - p.vz) * Math.min(1, dt * 7);
        }
      }

      p.vy -= 14.0 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let remove = p.life <= 0;

      if (!remove && p.fromPlayer) {
        for (const e of this.enemies) {
          const d = Math.hypot(e.x - p.x, e.z - p.z);
          if (d < e.radius + 0.85 && p.y < (e.kind === "boss" ? 6.5 : 4.5)) {
            this.damageEnemy(e, p.damage);
            remove = true;
            break;
          }
        }
      } else if (!remove && !p.fromPlayer) {
        const d = Math.hypot(this.px - p.x, this.pz - p.z);
        if (d < 2.6 && p.y < 3.6) {
          this.damagePlayer(p.damage);
          remove = true;
        }
      }

      if (!remove && p.y <= 0.1) {
        this.burstSplash(p.x, p.z, 6);
        audio.splash();
        remove = true;
      }

      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      const wy = getWaveHeight(pk.x, pk.z, this.elapsed);
      pk.mesh.position.set(pk.x, wy * 0.65 + 0.42 + Math.sin(this.elapsed * 3 + pk.bobOffset) * 0.16, pk.z);
      pk.mesh.rotation.y += dt * 1.35;

      if (this.phase === "playing") {
        const d = Math.hypot(this.px - pk.x, this.pz - pk.z);
        if (d < 3.6) {
          if (pk.kind === "treasure") {
            this.score += 95;
            this.checkAutoSkills();
            audio.coin();
            this.showToast("💰 Peti Harta +95 Emas!");
          } else {
            this.hp = Math.min(this.maxHp, this.hp + 26);
            audio.coin();
            this.showToast("🛠 Lambung Diperbaiki +26 HP!");
          }
          this.scene.remove(pk.mesh);
          this.pickups.splice(i, 1);
          continue;
        }
      }

      if (pk.life <= 0 && this.phase === "playing") {
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      if (pt.grow > 0) {
        const s = 1 + (1 - pt.life / pt.maxLife) * pt.grow;
        pt.mesh.scale.set(s, s, s);
      }
      if (pt.spin !== 0) {
        pt.mesh.rotation.x += pt.spin * dt;
        pt.mesh.rotation.y += pt.spin * 0.7 * dt;
      }
      const mat = pt.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (pt.life / pt.maxLife) * (pt.kind === "wake" ? 0.45 : 0.9));
    }
  }

  private finishRun(won: boolean): void {
    if (this.phase === "ended") return;
    this.phase = "ended";
    audio.stopBgm();
    if (won) audio.win();
    else audio.lose();

    this.emitHud();
    this.onEnd({
      won,
      score: Math.round(this.score),
      wave: this.wave,
      sunkCount: this.sunkCount,
      hpRatio: Math.max(0, Math.min(1, this.hp / this.maxHp)),
    });
  }

  // Verification helper for automated testing
  public debugTriggerEnd(won: boolean): void {
    if (this.phase === "playing") {
      this.score = Math.max(this.score, won ? 1240 : 380);
      this.sunkCount = Math.max(this.sunkCount, won ? 9 : 3);
      this.finishRun(won);
    }
  }

  public emitHud(): void {
    const bossEntity = this.enemies.find((e) => e.kind === "boss");
    const hasTailwind = this.skills.includes("tailwind");
    const maxSurgeCd = hasTailwind ? 4.8 : 6.4;

    this.onHud({
      phase: this.phase,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      score: Math.round(this.score),
      wave: this.wave,
      maxWaves: MAX_WAVES,
      enemiesLeft: this.enemies.length,
      sunkCount: this.sunkCount,
      surgeCooldown: Math.min(1, this.surgeCd / maxSurgeCd),
      surgeActive: this.surgeTimer > 0,
      skills: [...this.skills],
      toast: this.toast,
      boss: bossEntity
        ? { name: "Laksamana Terkutuk", hp: Math.max(0, Math.ceil(bossEntity.hp)), maxHp: bossEntity.maxHp }
        : null,
      tierLabel: this.profile.tierLabel,
    });
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    this.renderer.dispose();
  }
}
