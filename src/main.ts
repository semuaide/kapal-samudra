import "./styles.css";
import { loadAdaptive, recordRunResult, type AdaptiveState } from "./game/adaptive";
import { audio } from "./game/audio";
import { SamudraEngine, type HudSnapshot, type RunSummary, type SkillId } from "./game/engine";
import { BOOKS, coverHTML, esc, loadUnlocked, readerHTML, unlockNext, type Book } from "./ui/books";

const SKILL_LABELS: Record<SkillId, string> = {
  twin: "🔥 Meriam Kembar",
  harpoon: "🔱 Harpun Kraken",
  tailwind: "💨 Angin Buritan",
  repair: "🛠 Kru Perbaikan",
};

const base = import.meta.env.BASE_URL;
const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
const ui = document.getElementById("ui") as HTMLDivElement;

let adaptive: AdaptiveState = loadAdaptive();
let unlockedIds: number[] = loadUnlocked();
let lastHud: HudSnapshot | null = null;
let lastRun: { summary: RunSummary; rewardBook: Book } | null = null;
let showVault = false;
let readerState: { book: Book; chapter: number } | null = null;
let renderedScreen: "none" | "title" | "playing" | "ended" = "none";

let hudHpText: HTMLElement | null = null;
let hudHpFill: HTMLElement | null = null;
let hudWaveText: HTMLElement | null = null;
let hudScoreText: HTMLElement | null = null;
let hudSkillStrip: HTMLElement | null = null;
let hudBossWrap: HTMLElement | null = null;
let hudToastWrap: HTMLElement | null = null;
let hudSurgeBtn: HTMLButtonElement | null = null;
let hudMuteBtn: HTMLButtonElement | null = null;
let hudBgmBtn: HTMLButtonElement | null = null;

const engine = new SamudraEngine(
  canvas,
  adaptive,
  (hud) => {
    lastHud = hud;
    if (hud.phase === "playing" && renderedScreen === "playing") {
      patchHud(hud);
    } else if (hud.phase !== renderedScreen) {
      renderScreen();
    }
  },
  (summary) => {
    adaptive = recordRunResult(adaptive, {
      won: summary.won,
      score: summary.score,
      wave: summary.wave,
      hpRatio: summary.hpRatio,
    });
    engine.updateAdaptive(adaptive);
    const { books, allIds } = unlockNext(unlockedIds, 1);
    unlockedIds = allIds;
    lastRun = { summary, rewardBook: books[0] || BOOKS[0] };
    renderScreen();
  }
);

(window as unknown as { __KAPTEN_ENGINE__?: SamudraEngine }).__KAPTEN_ENGINE__ = engine;

function audioButtonsHTML(): string {
  const muted = audio.isMuted();
  const bgmOn = audio.isBgmEnabled();
  return (
    `<button class="icon-btn${bgmOn && !muted ? "" : " is-off"}" data-toggle-bgm title="Musik BGM" aria-label="Toggle Musik">🎵</button>` +
    `<button class="icon-btn${muted ? " is-off" : ""}" data-toggle-mute title="Suara SFX" aria-label="Toggle Suara">${muted ? "🔇" : "🔊"}</button>`
  );
}

function renderScreen(): void {
  const phase = lastHud?.phase ?? "title";
  renderedScreen = phase;

  if (phase === "title") {
    ui.innerHTML = [
      `<div class="top-bar">`,
      `  <div class="brand-pill"><span class="brand-dot"></span>SEMUAIDE GITHUB</div>`,
      `  <div class="icon-row">${audioButtonsHTML()}</div>`,
      `</div>`,
      `<div class="title-screen">`,
      `  <div class="title-card">`,
      `    <div class="title-eyebrow">Aksi Kapal 3D · Third-Person</div>`,
      `    <h1>KAPTEN SAMUDRA</h1>`,
      `    <p class="title-sub">Kendalikan galleon bajak laut melintasi kepulauan tropis 3D, tembakkan meriam lambung, dan taklukkan Laksamana Terkutuk!</p>`,
      `    <div class="title-stats">`,
      `      <div class="stat-chip"><small>Peringkat Adaptif</small><b>${esc(lastHud?.tierLabel ?? "Nakhoda Tangguh")}</b></div>`,
      `      <div class="stat-chip"><small>Pustaka Maritim</small><b>${unlockedIds.length} / ${BOOKS.length} Buku</b></div>`,
      `    </div>`,
      `    <button class="btn-primary" data-start-game>⛵ Berlayar Sekarang</button>`,
      `    <button class="btn-secondary" data-open-vault>📚 Pustaka Maritim (${unlockedIds.length}/${BOOKS.length})</button>`,
      `    <div class="controls-hint">Kemudi: Joystick / WASD · Meriam: Tombol / Spasi · Angin: Shift</div>`,
      `  </div>`,
      `</div>`,
      `<div id="overlay-layer"></div>`,
    ].join("");
  } else if (phase === "playing") {
    ui.innerHTML = [
      `<div class="hud-top">`,
      `  <div class="hud-row">`,
      `    <div class="hud-hp-box">`,
      `      <div class="hud-hp-label"><span>LAMBUNG</span><span id="hud-hp-text">100/100</span></div>`,
      `      <div class="hp-track"><div class="hp-fill" id="hud-hp-fill" style="width:100%"></div></div>`,
      `    </div>`,
      `    <div class="hud-pills">`,
      `      <div class="hud-pill">GEL <span id="hud-wave">1/3</span></div>`,
      `      <div class="hud-pill">🪙 <span id="hud-score">0</span></div>`,
      `      <button class="icon-btn" id="hud-bgm-btn" data-toggle-bgm aria-label="Toggle Musik">🎵</button>`,
      `      <button class="icon-btn" id="hud-mute-btn" data-toggle-mute aria-label="Toggle Suara">🔊</button>`,
      `    </div>`,
      `  </div>`,
      `  <div class="skill-strip" id="hud-skills"></div>`,
      `  <div id="hud-boss"></div>`,
      `  <div id="hud-toast"></div>`,
      `</div>`,
      `<div class="hud-controls">`,
      `  <div class="joystick-zone" id="helm-joystick" aria-label="Kemudi Kapal">`,
      `    <div class="joystick-ring"></div>`,
      `    <div class="joystick-knob" id="helm-knob">☸️</div>`,
      `    <div class="joystick-label">KEMUDI</div>`,
      `  </div>`,
      `  <div class="action-pad">`,
      `    <button class="act-btn surge" id="btn-surge" aria-label="Lonjakan Angin"><span class="act-ico">💨</span><span class="act-txt">ANGIN</span></button>`,
      `    <button class="act-btn cannon" id="btn-cannon" aria-label="Tembak Meriam Lambung"><span class="act-ico">💣</span><span class="act-txt">MERIAM</span></button>`,
      `  </div>`,
      `</div>`,
      `<div id="overlay-layer"></div>`,
    ].join("");

    hudHpText = document.getElementById("hud-hp-text");
    hudHpFill = document.getElementById("hud-hp-fill");
    hudWaveText = document.getElementById("hud-wave");
    hudScoreText = document.getElementById("hud-score");
    hudSkillStrip = document.getElementById("hud-skills");
    hudBossWrap = document.getElementById("hud-boss");
    hudToastWrap = document.getElementById("hud-toast");
    hudSurgeBtn = document.getElementById("btn-surge") as HTMLButtonElement | null;
    hudMuteBtn = document.getElementById("hud-mute-btn") as HTMLButtonElement | null;
    hudBgmBtn = document.getElementById("hud-bgm-btn") as HTMLButtonElement | null;

    bindGameplayControls();
    if (lastHud) patchHud(lastHud);
  } else if (phase === "ended" && lastRun) {
    const { summary, rewardBook } = lastRun;
    const isWin = summary.won;
    ui.innerHTML = [
      `<div class="top-bar">`,
      `  <div class="brand-pill"><span class="brand-dot"></span>SEMUAIDE GITHUB</div>`,
      `  <div class="icon-row">${audioButtonsHTML()}</div>`,
      `</div>`,
      `<div class="modal-backdrop">`,
      `  <div class="result-card">`,
      `    <div class="result-badge ${isWin ? "win" : "loss"}">${isWin ? "🏆 Kemenangan Maritim" : "🧭 Buku Hiburan Pelaut"}</div>`,
      `    <h2${isWin ? "" : ' class="result-title-loss"'}>${isWin ? "Samudra Ditaklukkan!" : "Kapal Karam di Gelombang&nbsp;" + summary.wave}</h2>`,
      `    <p class="result-sub">${isWin ? "Armada Laksamana Terkutuk telah karam! Satu buku penjelajahan maritim baru terbuka untuk pustakamu." : "Badai kali ini terlalu ganas, namun 1 buku sinopsis hiburan tetap terbuka untuk menemani pelayaranmu berikutnya."}</p>`,
      `    <div class="result-grid">`,
      `      <div class="result-stat"><small>Skor Emas</small><b>${summary.score}</b></div>`,
      `      <div class="result-stat"><small>Musuh Karam</small><b>${summary.sunkCount}</b></div>`,
      `      <div class="result-stat"><small>Peringkat</small><b>${esc(lastHud?.tierLabel.split(" ")[0] ?? "Nakhoda")}</b></div>`,
      `    </div>`,
      `    <div class="reward-book-box">`,
      `      <img class="reward-cover" src="${base}covers/${String(rewardBook.id).padStart(2, "0")}.jpg" alt="Sampul ${esc(rewardBook.title)}" />`,
      `      <div class="reward-info">`,
      `        <div class="reward-tag">${isWin ? "✨ Buku Terbuka" : "🎁 Kartu Sinopsis Hiburan"} · ${esc(rewardBook.genre)}</div>`,
      `        <h3>${esc(rewardBook.title)}</h3>`,
      `        <div class="reward-author">${esc(rewardBook.author)} (${rewardBook.year})</div>`,
      `        <p class="reward-summary">${esc(rewardBook.summary)}</p>`,
      `        <button class="btn-read-mini" data-open-book="${rewardBook.id}">📖 Baca 6 Bab</button>`,
      `      </div>`,
      `    </div>`,
      `    <div class="result-actions">`,
      `      <button class="btn-primary" data-start-game>⛵ Berlayar Lagi</button>`,
      `      <button class="btn-secondary" data-open-vault>📚 Pustaka (${unlockedIds.length}/20)</button>`,
      `    </div>`,
      `  </div>`,
      `</div>`,
      `<div id="overlay-layer"></div>`,
    ].join("");
  }

  renderOverlay();
}

function patchHud(hud: HudSnapshot): void {
  if (hudHpText) hudHpText.textContent = `${hud.hp}/${hud.maxHp}`;
  if (hudHpFill) {
    const pct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
    hudHpFill.style.width = `${pct}%`;
    hudHpFill.classList.toggle("low", pct <= 30);
  }
  if (hudWaveText) hudWaveText.textContent = `${hud.wave}/${hud.maxWaves}`;
  if (hudScoreText) hudScoreText.textContent = String(hud.score);

  if (hudSkillStrip) {
    const html = hud.skills.map((s) => `<span class="skill-badge">${SKILL_LABELS[s]}</span>`).join("");
    if (hudSkillStrip.innerHTML !== html) hudSkillStrip.innerHTML = html;
  }

  if (hudBossWrap) {
    if (hud.boss) {
      const pct = Math.max(0, Math.min(100, (hud.boss.hp / hud.boss.maxHp) * 100));
      hudBossWrap.innerHTML = `<div class="boss-bar"><div class="boss-bar-head"><span>☠️ ${esc(hud.boss.name)}</span><span>${hud.boss.hp}/${hud.boss.maxHp}</span></div><div class="hp-track"><div class="boss-fill" style="width:${pct}%"></div></div></div>`;
    } else if (hudBossWrap.innerHTML !== "") {
      hudBossWrap.innerHTML = "";
    }
  }

  if (hudToastWrap) {
    const nextToast = hud.toast ? `<div class="skill-toast">${esc(hud.toast)}</div>` : "";
    if (hudToastWrap.innerHTML !== nextToast) hudToastWrap.innerHTML = nextToast;
  }

  if (hudSurgeBtn) hudSurgeBtn.classList.toggle("cooling", hud.surgeCooldown > 0);
  if (hudMuteBtn) {
    hudMuteBtn.textContent = audio.isMuted() ? "🔇" : "🔊";
    hudMuteBtn.classList.toggle("is-off", audio.isMuted());
  }
  if (hudBgmBtn) {
    hudBgmBtn.classList.toggle("is-off", !audio.isBgmEnabled() || audio.isMuted());
  }
}

function renderOverlay(): void {
  const layer = document.getElementById("overlay-layer");
  if (!layer) return;

  let html = "";
  if (showVault) {
    html += [
      `<div class="modal-backdrop" data-close-vault>`,
      `  <div class="vault-card" role="dialog" aria-label="Pustaka Maritim">`,
      `    <div class="vault-head">`,
      `      <div><h2>📚 Pustaka Maritim</h2><small>${unlockedIds.length} dari ${BOOKS.length} buku penjelajahan terbuka</small></div>`,
      `      <button class="px-icon-btn" data-close-vault aria-label="Tutup">✕</button>`,
      `    </div>`,
      `    <div class="vault-grid">${BOOKS.map((b) => coverHTML(b, !unlockedIds.includes(b.id))).join("")}</div>`,
      `  </div>`,
      `</div>`,
    ].join("");
  }
  if (readerState) {
    html += readerHTML(readerState.book, readerState.chapter);
  }
  layer.innerHTML = html;
}

function bindGameplayControls(): void {
  const zone = document.getElementById("helm-joystick");
  const knob = document.getElementById("helm-knob");
  const cannonBtn = document.getElementById("btn-cannon");
  const surgeBtn = document.getElementById("btn-surge");

  if (zone && knob) {
    let activePtr: number | null = null;
    const maxR = 36;
    const updateJoy = (clientX: number, clientY: number) => {
      const rect = zone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      engine.setJoystick(dx / maxR, dy / maxR);
    };
    const resetJoy = () => {
      activePtr = null;
      knob.style.transform = "translate(0px, 0px)";
      engine.setJoystick(0, 0);
    };
    zone.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      activePtr = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    zone.addEventListener("pointermove", (e) => {
      if (activePtr !== e.pointerId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });
    zone.addEventListener("pointerup", (e) => { if (activePtr === e.pointerId) resetJoy(); });
    zone.addEventListener("pointercancel", (e) => { if (activePtr === e.pointerId) resetJoy(); });
  }

  if (cannonBtn) {
    cannonBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cannonBtn.classList.add("pressed");
      engine.setFireHeld(true);
    });
    const endFire = () => {
      cannonBtn.classList.remove("pressed");
      engine.setFireHeld(false);
    };
    cannonBtn.addEventListener("pointerup", endFire);
    cannonBtn.addEventListener("pointercancel", endFire);
    cannonBtn.addEventListener("pointerleave", endFire);
  }

  if (surgeBtn) {
    surgeBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      surgeBtn.classList.add("pressed");
      engine.triggerWindSurge();
    });
    const endSurge = () => surgeBtn.classList.remove("pressed");
    surgeBtn.addEventListener("pointerup", endSurge);
    surgeBtn.addEventListener("pointercancel", endSurge);
  }
}

ui.addEventListener("click", (e) => {
  const target = e.target as HTMLElement;
  if (target.closest("[data-start-game]")) {
    showVault = false;
    readerState = null;
    engine.startNewRun(adaptive);
    return;
  }
  if (target.closest("[data-open-vault]")) {
    showVault = true;
    renderOverlay();
    return;
  }
  if (target.hasAttribute("data-close-vault") || target.closest("button[data-close-vault]")) {
    showVault = false;
    renderOverlay();
    return;
  }
  const openBookBtn = target.closest("[data-open-book]") as HTMLElement | null;
  if (openBookBtn) {
    const id = Number(openBookBtn.getAttribute("data-open-book"));
    const book = BOOKS.find((b) => b.id === id);
    if (book) {
      readerState = { book, chapter: 0 };
      renderOverlay();
    }
    return;
  }
  const chBtn = target.closest("[data-book-ch]") as HTMLElement | null;
  if (chBtn) {
    const [idStr, chStr] = (chBtn.getAttribute("data-book-ch") || "").split(":");
    const book = BOOKS.find((b) => b.id === Number(idStr));
    if (book) {
      readerState = { book, chapter: Number(chStr) || 0 };
      renderOverlay();
    }
    return;
  }
  if (target.hasAttribute("data-close-reader") || target.closest("button[data-close-reader]")) {
    readerState = null;
    renderOverlay();
    return;
  }
  if (target.closest("[data-toggle-mute]")) {
    audio.toggleMute();
    if (renderedScreen === "playing" && lastHud) patchHud(lastHud);
    else renderScreen();
    return;
  }
  if (target.closest("[data-toggle-bgm]")) {
    audio.toggleBgm();
    if (renderedScreen === "playing" && lastHud) patchHud(lastHud);
    else renderScreen();
    return;
  }
});

renderScreen();
