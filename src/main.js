import './style.css';
import { Capacitor } from '@capacitor/core';
import { StatusBar } from '@capacitor/status-bar';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { EgoXIGame } from './game/game.js';
import { UIController } from './game/ui.js';
import { sound } from './game/audio.js';

async function initNativeShell() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.hide();
    await StatusBar.setOverlaysWebView({ overlay: true });
    await ScreenOrientation.lock({ orientation: 'landscape' });
  } catch {
    // Native AndroidMainActivity also enforces sticky immersive landscape
  }
}

async function preloadImages(urls, onProgress) {
  let done = 0;
  await Promise.all(
    urls.map(
      (url) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = img.onerror = () => {
            done++;
            onProgress(done / urls.length);
            resolve();
          };
          img.src = url;
        })
    )
  );
}

async function boot() {
  initNativeShell();

  const bar = document.getElementById('loading-bar-fill');
  const status = document.getElementById('loading-status');
  const assets = [
    './assets/bluelock_wall.jpg',
    './assets/jumbotron_screen.jpg',
    './assets/pitch_turf.jpg',
    './assets/crowd_banner.jpg',
    './assets/ball_texture.jpg',
    './assets/isagi_cutin.jpg',
    './assets/rin_cutin.jpg',
    './assets/nagi_cutin.jpg',
    './assets/barou_cutin.jpg',
    './assets/chigiri_cutin.jpg',
    './assets/goal_cutin.jpg',
    './assets/app_icon.png',
  ];

  await preloadImages(assets, (pct) => {
    if (bar) bar.style.width = `${Math.round(pct * 100)}%`;
    if (status) status.textContent = pct < 1 ? `LOADING ARENA ${Math.round(pct * 100)}%` : 'ARENA READY';
  });

  const ui = new UIController();
  const canvas = document.getElementById('game-canvas');
  const game = new EgoXIGame(canvas, ui);
  window.__EGO_XI__ = game; // convenient hook for visual checks

  ui.buildStrikerCards(game.selectedStriker.id, (id) => game.selectStriker(id));
  ui.bindTouchControls(game);

  // Mode selector pills
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      game.setMode(btn.dataset.mode);
    });
  });

  // Main buttons
  document.getElementById('btn-kickoff')?.addEventListener('click', () => game.startMatch());
  document.getElementById('btn-title-demo')?.addEventListener('click', () => {
    sound.unlock();
    sound.playEgoAwaken();
    ui.playCutin(game.selectedStriker);
    const burstPos = game.controlled.pos.clone();
    burstPos.y += 1.2;
    game.vfx.spawnPuzzleBurst(burstPos, 26, game.selectedStriker.accentHex, 10, 5);
  });

  document.getElementById('btn-camera')?.addEventListener('click', () => game.cycleCameraMode());
  document.getElementById('btn-metavision')?.addEventListener('click', () => game.toggleMetaVision());
  document.getElementById('btn-pause')?.addEventListener('click', () => game.togglePause());
  document.getElementById('btn-resume')?.addEventListener('click', () => game.togglePause());
  document.getElementById('btn-restart')?.addEventListener('click', () => {
    ui.showModal(null);
    game.startMatch();
  });
  document.getElementById('btn-quit')?.addEventListener('click', () => game.returnToMenu());
  document.getElementById('btn-rematch')?.addEventListener('click', () => {
    ui.showModal(null);
    game.startMatch();
  });
  document.getElementById('btn-menu')?.addEventListener('click', () => game.returnToMenu());

  let muted = false;
  document.getElementById('btn-mute')?.addEventListener('click', () => {
    muted = !muted;
    sound.setMuted(muted);
    document.getElementById('icon-sound-on').style.display = muted ? 'none' : 'block';
    document.getElementById('icon-sound-off').style.display = muted ? 'block' : 'none';
  });

  // Smooth fade into live 3D title screen
  setTimeout(() => ui.showScreen('title'), 220);
}

boot();
