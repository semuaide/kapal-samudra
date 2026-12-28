import * as THREE from "three";

// Procedural Canvas Textures
function createWoodTexture(baseHex: string, plankHex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = plankHex;
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = "rgba(255,235,200,0.06)";
    ctx.fillRect(0, y + 3, 256, 2);
    for (let g = 0; g < 6; g++) {
      ctx.fillStyle = "rgba(0,0,0,0.05)";
      ctx.fillRect(0, y + 6 + g * 4, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSailTexture(kind: "player" | "sloop" | "boss"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;

  if (kind === "player") {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#fff8e6");
    grad.addColorStop(1, "#ecd9b0");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = "rgba(130, 92, 46, 0.22)";
    ctx.lineWidth = 2;
    for (let x = 32; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }

    ctx.fillStyle = "#b82d2d";
    ctx.fillRect(0, 12, 256, 12);
    ctx.fillRect(0, 232, 256, 12);

    ctx.save();
    ctx.translate(128, 128);
    ctx.strokeStyle = "#b98427";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#d99d2b";
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.beginPath();
      ctx.moveTo(0, i % 2 === 0 ? -76 : -54);
      ctx.lineTo(8, -14);
      ctx.lineTo(-8, -14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = "#1b2029";
    ctx.beginPath();
    ctx.arc(0, -6, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-16, 14, 32, 16);

    ctx.fillStyle = "#fff6e0";
    ctx.beginPath();
    ctx.arc(-11, -8, 7, 0, Math.PI * 2);
    ctx.arc(11, -8, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(-5, 11);
    ctx.lineTo(5, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff6e0";
    ctx.fillRect(-9, 21, 3, 9);
    ctx.fillRect(-1.5, 21, 3, 9);
    ctx.fillRect(6, 21, 3, 9);
    ctx.restore();
  } else if (kind === "sloop") {
    ctx.fillStyle = "#2b1d24";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#9e2329";
    for (let y = 0; y < 256; y += 52) {
      ctx.fillRect(0, y, 256, 24);
    }
    ctx.strokeStyle = "#f2dec0";
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(74, 74);
    ctx.lineTo(182, 182);
    ctx.moveTo(182, 74);
    ctx.lineTo(74, 182);
    ctx.stroke();
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#102826");
    grad.addColorStop(1, "#09181a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = "#35f2b3";
    ctx.lineWidth = 6;
    ctx.strokeRect(16, 16, 224, 224);

    ctx.save();
    ctx.translate(128, 128);
    ctx.strokeStyle = "#48ffbe";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#f6c453";
    ctx.beginPath();
    ctx.moveTo(-42, 22);
    ctx.lineTo(-32, -26);
    ctx.lineTo(-10, 4);
    ctx.lineTo(0, -40);
    ctx.lineTo(10, 4);
    ctx.lineTo(32, -26);
    ctx.lineTo(42, 22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurvedSailGeo(width: number, height: number, curveDepth: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 10, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5);
    const ny = y / (height * 0.5);
    const z = -curveDepth * (1 - ny * ny * 0.85) * (1 - nx * nx * 0.35);
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const woodWarmTex = createWoodTexture("#7c4720", "#4d290e");
const woodDarkTex = createWoodTexture("#3e2618", "#23140b");
const woodObsidianTex = createWoodTexture("#1e1b26", "#0e0c14");
const playerSailTex = createSailTexture("player");
const sloopSailTex = createSailTexture("sloop");
const bossSailTex = createSailTexture("boss");

const matBrass = new THREE.MeshStandardMaterial({ color: 0xe6b647, metalness: 0.72, roughness: 0.28 });
const matDarkIron = new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.7, roughness: 0.38 });
const matDeck = new THREE.MeshStandardMaterial({ color: 0xb68149, roughness: 0.85 });
const matMast = new THREE.MeshStandardMaterial({ color: 0x5c3417, roughness: 0.82 });
const matGlowAmber = new THREE.MeshStandardMaterial({
  color: 0xffd275,
  emissive: 0xffa020,
  emissiveIntensity: 1.4,
  roughness: 0.2,
});

export interface PlayerShipRig {
  root: THREE.Group;
  pennant: THREE.Mesh;
  mainSail: THREE.Mesh;
  foreSail: THREE.Mesh;
  wheel: THREE.Group;
  captain: THREE.Group;
  bowFoam: THREE.Mesh;
}

export function buildPlayerGalleon(): PlayerShipRig {
  const root = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ map: woodWarmTex, roughness: 0.78 });

  const hullMid = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.35, 5.2), hullMat);
  hullMid.position.set(0, 0.52, 0.2);
  hullMid.castShadow = true;
  hullMid.receiveShadow = true;
  root.add(hullMid);

  const keel = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 5.6), hullMat);
  keel.position.set(0, 0.05, 0.1);
  root.add(keel);

  const bowGeo = new THREE.ConeGeometry(1.55, 2.5, 4);
  bowGeo.rotateY(Math.PI / 4);
  bowGeo.rotateX(-Math.PI / 2);
  bowGeo.scale(1.12, 0.62, 1);
  const bow = new THREE.Mesh(bowGeo, hullMat);
  bow.position.set(0, 0.62, -3.55);
  bow.castShadow = true;
  root.add(bow);

  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 2.9, 8), matMast);
  bowsprit.rotation.x = Math.PI / 2 - 0.34;
  bowsprit.position.set(0, 1.48, -4.6);
  root.add(bowsprit);

  const figurehead = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), matBrass);
  figurehead.position.set(0, 1.15, -4.55);
  root.add(figurehead);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 4.9), matDeck);
  deck.position.set(0, 1.18, 0.2);
  deck.receiveShadow = true;
  root.add(deck);

  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 5.1), matBrass);
    rail.position.set(side * 1.24, 1.32, 0.2);
    root.add(rail);
  }

  const sternCabin = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.25, 1.95), hullMat);
  sternCabin.position.set(0, 1.62, 2.05);
  sternCabin.castShadow = true;
  root.add(sternCabin);

  const sternDeck = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.18, 2.1), matDeck);
  sternDeck.position.set(0, 2.28, 2.05);
  root.add(sternDeck);

  for (const wx of [-0.68, 0, 0.68]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.08), matGlowAmber);
    win.position.set(wx, 1.62, 3.04);
    root.add(win);
  }
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 6), matBrass);
  lanternPost.position.set(0, 2.55, 3.05);
  root.add(lanternPost);
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), matGlowAmber);
  lantern.position.set(0, 2.86, 3.05);
  root.add(lantern);

  // Visible 3D Ship's Wheel & Captain at the Helm
  const wheel = new THREE.Group();
  wheel.position.set(0, 2.74, 1.48);
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 6, 12), matBrass);
  wheel.add(wheelRing);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 5), matMast);
    spoke.rotation.z = (i * Math.PI) / 4;
    wheel.add(spoke);
  }
  root.add(wheel);

  const captain = new THREE.Group();
  captain.position.set(0, 2.38, 1.88);
  const coatMat = new THREE.MeshStandardMaterial({ color: 0xb9262e, roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0be92, roughness: 0.75 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x1b202b, roughness: 0.65 });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.62, 8), coatMat);
  torso.position.y = 0.36;
  captain.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.1, 8), matBrass);
  belt.position.y = 0.24;
  captain.add(belt);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), skinMat);
  head.position.y = 0.8;
  captain.add(head);

  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.07, 3), hatMat);
  hatBrim.position.y = 0.94;
  hatBrim.rotation.y = Math.PI;
  captain.add(hatBrim);
  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.18, 8), hatMat);
  hatCrown.position.y = 1.03;
  captain.add(hatCrown);
  const hatTrim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 12), matBrass);
  hatTrim.rotation.x = Math.PI / 2;
  hatTrim.position.y = 0.98;
  captain.add(hatTrim);
  root.add(captain);

  // Side Brass Cannons (3 per side)
  for (const side of [-1, 1]) {
    for (const cz of [-1.25, -0.1, 1.05]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.82, 8), matBrass);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(side * 1.42, 1.02, cz);
      root.add(barrel);
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 8), matDarkIron);
      muzzle.rotation.z = Math.PI / 2;
      muzzle.position.set(side * 1.82, 1.02, cz);
      root.add(muzzle);
    }
  }

  // Main Mast & Crow's Nest
  const mainMast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 6.2, 10), matMast);
  mainMast.position.set(0, 4.15, -0.15);
  mainMast.castShadow = true;
  root.add(mainMast);

  const crowsNest = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.42, 10), hullMat);
  crowsNest.position.set(0, 6.0, -0.15);
  root.add(crowsNest);

  const mainYard = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.1, 8), matMast);
  mainYard.rotation.z = Math.PI / 2;
  mainYard.position.set(0, 5.3, -0.25);
  root.add(mainYard);

  const mainSailMat = new THREE.MeshStandardMaterial({
    map: playerSailTex,
    side: THREE.DoubleSide,
    roughness: 0.72,
  });
  const mainSail = new THREE.Mesh(createCurvedSailGeo(3.7, 2.75, 0.65), mainSailMat);
  mainSail.position.set(0, 3.88, -0.35);
  mainSail.castShadow = true;
  root.add(mainSail);

  const foreMast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 4.7, 8), matMast);
  foreMast.position.set(0, 3.4, -2.05);
  foreMast.castShadow = true;
  root.add(foreMast);

  const foreYard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 8), matMast);
  foreYard.rotation.z = Math.PI / 2;
  foreYard.position.set(0, 4.35, -2.15);
  root.add(foreYard);

  const foreSail = new THREE.Mesh(createCurvedSailGeo(2.55, 1.95, 0.48), mainSailMat);
  foreSail.position.set(0, 3.3, -2.25);
  foreSail.castShadow = true;
  root.add(foreSail);

  // Fluttering Red Pennant
  const pennantGeo = new THREE.PlaneGeometry(1.5, 0.42, 6, 1);
  pennantGeo.translate(0.75, 0, 0);
  const pennantMat = new THREE.MeshStandardMaterial({
    color: 0xe33034,
    emissive: 0x3b0608,
    side: THREE.DoubleSide,
    roughness: 0.6,
  });
  const pennant = new THREE.Mesh(pennantGeo, pennantMat);
  pennant.position.set(0, 7.12, -0.15);
  pennant.rotation.y = Math.PI / 2;
  root.add(pennant);

  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xeafcff,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const bowFoam = new THREE.Mesh(new THREE.RingGeometry(1.4, 2.15, 20), foamMat);
  bowFoam.rotation.x = -Math.PI / 2;
  bowFoam.scale.set(0.85, 1.65, 1);
  bowFoam.position.set(0, 0.08, -0.3);
  root.add(bowFoam);

  return { root, pennant, mainSail, foreSail, wheel, captain, bowFoam };
}

export function buildEnemySloop(): THREE.Group {
  const root = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ map: woodDarkTex, roughness: 0.8 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 3.9), hullMat);
  hull.position.set(0, 0.42, 0);
  hull.castShadow = true;
  root.add(hull);

  const bowGeo = new THREE.ConeGeometry(1.2, 1.8, 4);
  bowGeo.rotateY(Math.PI / 4);
  bowGeo.rotateX(-Math.PI / 2);
  bowGeo.scale(1.1, 0.6, 1);
  const bow = new THREE.Mesh(bowGeo, hullMat);
  bow.position.set(0, 0.48, -2.75);
  root.add(bow);

  const ram = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.95, 6), matDarkIron);
  ram.rotation.x = -Math.PI / 2;
  ram.position.set(0, 0.45, -3.7);
  root.add(ram);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 4.6, 8), matMast);
  mast.position.set(0, 2.9, -0.2);
  root.add(mast);

  const sailMat = new THREE.MeshStandardMaterial({
    map: sloopSailTex,
    side: THREE.DoubleSide,
    roughness: 0.78,
  });
  const sail = new THREE.Mesh(createCurvedSailGeo(2.8, 2.25, 0.5), sailMat);
  sail.position.set(0, 3.05, -0.35);
  sail.castShadow = true;
  root.add(sail);

  for (const side of [-1, 1]) {
    const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.65, 6), matDarkIron);
    c1.rotation.z = Math.PI / 2;
    c1.position.set(side * 1.15, 0.82, 0.1);
    root.add(c1);
  }

  return root;
}

export interface SeaSerpentRig {
  root: THREE.Group;
  segments: THREE.Mesh[];
  head: THREE.Group;
}

export function buildSeaSerpent(): SeaSerpentRig {
  const root = new THREE.Group();
  const scaleMat = new THREE.MeshStandardMaterial({
    color: 0x158f74,
    roughness: 0.36,
    metalness: 0.18,
  });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0x7be6be, roughness: 0.45 });
  const finMat = new THREE.MeshStandardMaterial({
    color: 0xe64949,
    emissive: 0x450b0b,
    roughness: 0.5,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffd754,
    emissive: 0xff9d00,
    emissiveIntensity: 1.5,
  });

  const head = new THREE.Group();
  const snout = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.88, 1.85), scaleMat);
  snout.castShadow = true;
  head.add(snout);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.32, 1.45), bellyMat);
  jaw.position.set(0, -0.45, -0.1);
  head.add(jaw);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), eyeMat);
    eye.position.set(side * 0.54, 0.18, -0.35);
    head.add(eye);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 6), finMat);
    horn.rotation.x = 0.65;
    horn.rotation.z = side * -0.32;
    horn.position.set(side * 0.42, 0.65, 0.35);
    head.add(horn);
  }
  head.position.set(0, 1.2, -2.2);
  root.add(head);

  const segments: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const radius = Math.max(0.32, 0.78 - i * 0.065);
    const seg = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 10), scaleMat);
    seg.scale.set(1, 0.95, 1.35);
    seg.position.set(0, 0.5, -1.0 + i * 1.05);
    seg.castShadow = true;

    const fin = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.35, radius * 1.3, 4), finMat);
    fin.position.set(0, radius * 0.95, 0);
    fin.rotation.x = 0.35;
    seg.add(fin);

    root.add(seg);
    segments.push(seg);
  }

  return { root, segments, head };
}

export interface FortTowerRig {
  root: THREE.Group;
  turret: THREE.Group;
}

export function buildFortTower(): FortTowerRig {
  const root = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.92, flatShading: true });
  const timberMat = new THREE.MeshStandardMaterial({ map: woodWarmTex, roughness: 0.84 });

  const shoal = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 1.5, 9), rockMat);
  shoal.position.y = 0.35;
  shoal.receiveShadow = true;
  root.add(shoal);

  const baseTower = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 2.4, 8), timberMat);
  baseTower.position.y = 2.1;
  baseTower.castShadow = true;
  root.add(baseTower);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.05, 0.55, 8), matDarkIron);
  crown.position.y = 3.45;
  root.add(crown);

  const turret = new THREE.Group();
  turret.position.set(0, 3.9, 0);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.7, 8), matDarkIron);
  turret.add(dome);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.2, 8), matBrass);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.15, -1.25);
  turret.add(barrel);
  root.add(turret);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.4, 6), matMast);
  pole.position.set(1.2, 4.7, 0.8);
  root.add(pole);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.65),
    new THREE.MeshStandardMaterial({ color: 0xd93038, side: THREE.DoubleSide })
  );
  flag.position.set(1.8, 5.55, 0.8);
  root.add(flag);

  return { root, turret };
}

export function buildBossFrigate(): THREE.Group {
  const root = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ map: woodObsidianTex, roughness: 0.65, metalness: 0.2 });
  const curseGlow = new THREE.MeshStandardMaterial({
    color: 0x4bffc3,
    emissive: 0x16d99a,
    emissiveIntensity: 1.5,
  });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.1, 8.2), hullMat);
  hull.position.set(0, 0.85, 0);
  hull.castShadow = true;
  root.add(hull);

  const bowGeo = new THREE.ConeGeometry(2.35, 3.6, 4);
  bowGeo.rotateY(Math.PI / 4);
  bowGeo.rotateX(-Math.PI / 2);
  bowGeo.scale(1.12, 0.62, 1);
  const bow = new THREE.Mesh(bowGeo, hullMat);
  bow.position.set(0, 0.95, -5.65);
  root.add(bow);

  const stern = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.0, 2.6), hullMat);
  stern.position.set(0, 2.4, 3.0);
  root.add(stern);

  for (const wx of [-1.0, 0, 1.0]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.1), curseGlow);
    win.position.set(wx, 2.45, 4.32);
    root.add(win);
  }

  for (const side of [-1, 1]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 8.2), matBrass);
    trim.position.set(side * 1.92, 1.92, 0);
    root.add(trim);
    for (const cz of [-2.4, -0.8, 0.8, 2.2]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.0, 8), matBrass);
      c.rotation.z = Math.PI / 2;
      c.position.set(side * 2.1, 1.35, cz);
      root.add(c);
    }
  }

  const bossSailMat = new THREE.MeshStandardMaterial({
    map: bossSailTex,
    side: THREE.DoubleSide,
    roughness: 0.68,
  });
  const mastConfigs = [
    { z: -2.8, h: 6.8, sw: 3.8, sh: 2.8, sy: 4.5 },
    { z: 0.0, h: 8.4, sw: 5.0, sh: 3.6, sy: 5.3 },
    { z: 2.4, h: 6.2, sw: 3.2, sh: 2.4, sy: 4.4 },
  ];
  for (const mc of mastConfigs) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, mc.h, 8), matDarkIron);
    m.position.set(0, mc.h * 0.5 + 1.2, mc.z);
    root.add(m);
    const sail = new THREE.Mesh(createCurvedSailGeo(mc.sw, mc.sh, 0.85), bossSailMat);
    sail.position.set(0, mc.sy, mc.z - 0.22);
    sail.castShadow = true;
    root.add(sail);
  }

  const aura = new THREE.Mesh(
    new THREE.RingGeometry(4.2, 5.1, 28),
    new THREE.MeshBasicMaterial({ color: 0x35f2b3, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
  );
  aura.rotation.x = -Math.PI / 2;
  aura.position.y = 0.12;
  root.add(aura);

  return root;
}

export function buildTropicalIsland(radius: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xf2d18c, roughness: 0.92, flatShading: true });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x2ca85c, roughness: 0.88, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x87562c, roughness: 0.88 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x24964c, roughness: 0.72, side: THREE.DoubleSide });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7c8287, roughness: 0.9, flatShading: true });

  const reef = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.95, radius * 1.38, 22),
    new THREE.MeshBasicMaterial({ color: 0x9ef7ff, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
  );
  reef.rotation.x = -Math.PI / 2;
  reef.position.y = 0.08;
  g.add(reef);

  const beach = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 1.05, 1.5, 11), sandMat);
  beach.position.y = 0.45;
  beach.receiveShadow = true;
  g.add(beach);

  const hill = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.64, radius * 0.62, 9), grassMat);
  hill.position.y = 1.2 + radius * 0.25;
  hill.castShadow = true;
  hill.receiveShadow = true;
  g.add(hill);

  const palmCount = radius > 6.5 ? 4 : 3;
  for (let i = 0; i < palmCount; i++) {
    const a = seed * 1.7 + (i * Math.PI * 2) / palmCount;
    const dist = radius * (0.28 + ((i + seed) % 3) * 0.11);
    const palm = new THREE.Group();
    palm.position.set(Math.cos(a) * dist, 1.25, Math.sin(a) * dist);
    palm.rotation.y = a;

    let ty = 0;
    let tz = 0;
    for (let s = 0; s < 3; s++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.16 - s * 0.03, 0.2 - s * 0.03, 1.35, 6), trunkMat);
      seg.position.set(0, ty + 0.62, tz + s * 0.18);
      seg.rotation.x = 0.14 * (s + 1);
      seg.castShadow = true;
      palm.add(seg);
      ty += 1.22;
      tz += 0.22 * (s + 1);
    }

    const crown = new THREE.Group();
    crown.position.set(0, ty + 0.1, tz + 0.35);
    for (let f = 0; f < 6; f++) {
      const fa = (f * Math.PI * 2) / 6;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.5, 4), frondMat);
      frond.scale.set(1, 1, 0.22);
      frond.rotation.z = Math.PI / 2 - 0.38;
      frond.rotation.y = fa;
      frond.position.set(Math.cos(fa) * 1.0, -0.15, Math.sin(fa) * 1.0);
      crown.add(frond);
    }
    palm.add(crown);
    g.add(palm);
  }

  for (let r = 0; r < 2; r++) {
    const ra = seed + r * 2.5 + 0.8;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.16, 0), rockMat);
    boulder.position.set(Math.cos(ra) * radius * 0.78, 0.75, Math.sin(ra) * radius * 0.78);
    boulder.scale.set(1.2, 0.8, 1);
    g.add(boulder);
  }

  return g;
}

export function buildSeaStack(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x627078, roughness: 0.9, flatShading: true });
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.1 * scale, 6.2 * scale, 7), rockMat);
  spire.position.y = 2.6 * scale;
  spire.castShadow = true;
  g.add(spire);

  const sideRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 * scale, 0), rockMat);
  sideRock.position.set(1.3 * scale, 0.9 * scale, 0.6 * scale);
  g.add(sideRock);

  const foam = new THREE.Mesh(
    new THREE.RingGeometry(2.0 * scale, 2.9 * scale, 16),
    new THREE.MeshBasicMaterial({ color: 0xe8fdff, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false })
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = 0.08;
  g.add(foam);
  return g;
}

export function buildPickupMesh(kind: "treasure" | "repair"): THREE.Group {
  const g = new THREE.Group();
  if (kind === "treasure") {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.92, 1.15),
      new THREE.MeshStandardMaterial({ map: woodWarmTex, roughness: 0.7 })
    );
    g.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.2, 1.22), matBrass);
    g.add(band);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.38, 18),
      new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.25;
    g.add(halo);
  } else {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 1.15, 10),
      new THREE.MeshStandardMaterial({ color: 0x29a36a, roughness: 0.6 })
    );
    barrel.rotation.z = Math.PI / 2;
    g.add(barrel);
    const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), matGlowAmber);
    cross1.position.y = 0.55;
    g.add(cross1);
    const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.24), matGlowAmber);
    cross2.position.y = 0.55;
    g.add(cross2);
  }
  return g;
}
