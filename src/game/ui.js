import { PITCH, STRIKERS } from './constants.js';
import { sound } from './audio.js';

export class UIController {
  constructor() {
    this.toastTimer = null;
    this.flashTimer = null;
    this.cutinTimer = null;
    this.minimapCanvas = document.getElementById('minimap');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;
  }

  buildStrikerCards(selectedId, onSelect) {
    const wrap = document.getElementById('striker-cards');
    if (!wrap) return;
    wrap.innerHTML = '';
    STRIKERS.forEach((s) => {
      const btn = document.createElement('button');
      btn.className = `striker-card${s.id === selectedId ? ' active' : ''}`;
      btn.id = `card-${s.id}`;
      btn.style.setProperty('--card-accent', s.accent);
      btn.innerHTML = `
        <img src="${s.cutin}" alt="${s.fullName}" loading="eager" />
        <div class="sc-meta">
          <span class="sc-num">#${s.num}</span>
          <span class="sc-name">${s.name}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        wrap.querySelectorAll('.striker-card').forEach((el) => el.classList.remove('active'));
        btn.classList.add('active');
        this.updateStrikerStats(s);
        onSelect(s.id);
      });
      wrap.appendChild(btn);
    });
    const init = STRIKERS.find((s) => s.id === selectedId) ?? STRIKERS[0];
    this.updateStrikerStats(init);
  }

  updateStrikerStats(s) {
    const weapon = document.getElementById('selected-weapon');
    if (weapon) weapon.textContent = s.weapon;
    ['pac', 'sho', 'dri', 'cur'].forEach((k) => {
      const fill = document.getElementById(`stat-${k}`);
      const val = document.getElementById(`val-${k}`);
      if (fill) fill.style.width = `${s.stats[k]}%`;
      if (val) val.textContent = String(s.stats[k]);
    });
  }

  showScreen(name) {
    document.getElementById('loading-screen')?.classList.remove('active');
    const title = document.getElementById('title-screen');
    const hud = document.getElementById('hud');
    if (name === 'title') {
      title?.classList.add('active');
      hud?.classList.add('hud-hidden');
    } else if (name === 'hud') {
      title?.classList.remove('active');
      hud?.classList.remove('hud-hidden');
    }
  }

  showModal(name) {
    document.getElementById('pause-screen')?.classList.toggle('active', name === 'pause');
    document.getElementById('results-screen')?.classList.toggle('active', name === 'results');
  }

  toast(text, warn = false, dur = 1.0) {
    const el = document.getElementById('event-toast');
    if (!el) return;
    el.textContent = text;
    el.className = warn ? 'show warn' : 'show';
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, dur * 1000);
  }

  triggerFlash(color = 'cyan') {
    const el = document.getElementById('fx-flash');
    if (!el) return;
    el.className = `fx-layer burst ${color}`;
    clearTimeout(this.flashTimer);
    requestAnimationFrame(() => {
      this.flashTimer = setTimeout(() => {
        el.className = `fx-layer ${color}`;
      }, 65);
    });
  }

  playCutin(spec) {
    const overlay = document.getElementById('cutin-overlay');
    if (!overlay) return;
    overlay.style.setProperty('--cutin-color', spec.accent);
    document.getElementById('cutin-img').src = spec.cutin;
    document.getElementById('cutin-sub').textContent = spec.sub ?? 'AWAKENED';
    document.getElementById('cutin-main').textContent = spec.weapon;
    document.getElementById('cutin-player').textContent = `${spec.fullName} // #${spec.num}`;
    overlay.classList.remove('active');
    void overlay.offsetWidth;
    overlay.classList.add('active');
    clearTimeout(this.cutinTimer);
    this.cutinTimer = setTimeout(() => {
      overlay.classList.remove('active');
    }, 960);
  }

  showGoal(team, scorerLine) {
    const ov = document.getElementById('goal-overlay');
    if (!ov) return;
    ov.classList.toggle('rival', team === 'rival');
    document.getElementById('goal-team-label').textContent = team === 'blue' ? 'BLUE XI' : 'NEO XI';
    document.getElementById('goal-scorer-line').textContent = scorerLine;
    ov.classList.add('active');
  }

  hideGoal() {
    document.getElementById('goal-overlay')?.classList.remove('active');
  }

  showResults(game) {
    const sb = game.score.blue;
    const sr = game.score.rival;
    const win = sb > sr;
    const draw = sb === sr;
    const rank = win && sb - sr >= 2 ? 'S+' : win ? 'S' : draw ? 'A' : 'B';

    document.getElementById('result-rank').textContent = rank;
    document.getElementById('result-verdict').textContent = win ? 'EGOIST VICTORY' : draw ? 'DEADLOCK' : 'DEFEATED';
    document.getElementById('final-score-blue').textContent = String(sb);
    document.getElementById('final-score-rival').textContent = String(sr);
    document.getElementById('res-shots').textContent = String(game.stats.shots);
    document.getElementById('res-egos').textContent = String(game.stats.egoGoals);
    document.getElementById('res-steals').textContent = String(game.stats.steals);
    const poss = game.stats.totalTime > 1
      ? Math.round((game.stats.bluePossTime / game.stats.totalTime) * 100)
      : 50;
    document.getElementById('res-poss').textContent = `${poss}%`;
    document.getElementById('result-portrait').src = game.selectedStriker.cutin;
    document.getElementById('result-mvp').textContent = `${game.selectedStriker.name} #${game.selectedStriker.num}`;
    this.showModal('results');
  }

  syncHUD(game) {
    const sb = document.getElementById('score-blue');
    const sr = document.getElementById('score-rival');
    if (sb) sb.textContent = String(game.score.blue);
    if (sr) sr.textContent = String(game.score.rival);

    const clk = document.getElementById('match-clock');
    const badge = document.getElementById('match-badge');
    if (clk) {
      if (game.modeKey === 'practice') {
        clk.textContent = 'DRILL';
        if (badge) badge.textContent = '∞';
      } else {
        const s = Math.ceil(game.matchTime);
        const m = Math.floor(s / 60);
        const rem = s % 60;
        clk.textContent = `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
        if (badge) badge.textContent = s <= 20 ? 'FINAL' : 'LIVE';
      }
    }

    const ctrl = game.controlled;
    if (ctrl) {
      const pName = document.getElementById('hud-player-name');
      const pNum = document.getElementById('hud-player-num');
      const pPort = document.getElementById('hud-portrait');
      if (pName) pName.textContent = ctrl.spec.name;
      if (pNum) pNum.textContent = `#${ctrl.spec.num}`;
      if (pPort) pPort.src = ctrl.spec.cutin || game.selectedStriker.cutin;

      const stam = document.getElementById('stamina-bar-fill');
      if (stam) stam.style.width = `${ctrl.stamina}%`;
    }

    const egoPctVal = Math.floor(game.egoGauge);
    const egoFill = document.getElementById('ego-bar-fill');
    const egoPct = document.getElementById('ego-pct');
    const stateTag = document.getElementById('hud-state-tag');
    const hintEgo = document.getElementById('hint-ego');
    const touchEgo = document.getElementById('touch-ego');
    const egoReady = egoPctVal >= 100 || game.modeKey === 'practice';

    if (egoFill) {
      egoFill.style.width = `${egoPctVal}%`;
      egoFill.classList.toggle('full', egoReady || game.egoActiveTimer > 0);
    }
    if (egoPct) egoPct.textContent = game.egoActiveTimer > 0 ? 'FLOW!' : `${egoPctVal}%`;
    if (stateTag) {
      stateTag.textContent = game.egoActiveTimer > 0 ? 'FLOW ACTIVE' : (egoReady ? 'EGO READY!' : 'CHARGING');
      stateTag.classList.toggle('ready', egoReady || game.egoActiveTimer > 0);
    }
    hintEgo?.classList.toggle('ready', egoReady);
    touchEgo?.classList.toggle('ready', egoReady);

    const pwr = document.getElementById('power-bar-fill');
    if (pwr) pwr.style.width = `${Math.round(game.chargePower * 100)}%`;

    const chargeCircle = document.querySelector('.t-charge-ring circle');
    if (chargeCircle) {
      chargeCircle.style.strokeDashoffset = String(226 - game.chargePower * 226);
    }

    const swLbl = document.getElementById('touch-switch-label');
    if (swLbl) {
      swLbl.textContent = game.ballOwner === ctrl ? 'SKILL' : 'TCKL';
    }

    this.drawMinimap(game);
  }

  drawMinimap(game) {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle pitch grid
    ctx.fillStyle = 'rgba(4, 24, 46, 0.8)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.beginPath();
    ctx.moveTo(w / 2, 4);
    ctx.lineTo(w / 2, h - 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 12, 0, Math.PI * 2);
    ctx.stroke();

    const mapX = (x) => 6 + ((x + PITCH.HALF_L) / PITCH.LENGTH) * (w - 12);
    const mapZ = (z) => 6 + ((z + PITCH.HALF_W) / PITCH.WIDTH) * (h - 12);

    // Players
    game.players.forEach((p) => {
      const px = mapX(p.pos.x);
      const pz = mapZ(p.pos.z);
      ctx.beginPath();
      ctx.arc(px, pz, p === game.controlled ? 4.4 : 3.1, 0, Math.PI * 2);
      ctx.fillStyle = p.team === 'blue' ? (p === game.controlled ? '#7df9ff' : '#00b4ff') : '#ff3355';
      ctx.fill();
    });

    // Ball
    ctx.beginPath();
    ctx.arc(mapX(game.ballPos.x), mapZ(game.ballPos.z), 2.8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  bindTouchControls(game) {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (isTouch) document.body.classList.add('is-touch');

    const zone = document.getElementById('joystick-zone');
    const knob = document.getElementById('joystick-knob');
    let joyId = null;
    let center = { x: 0, y: 0 };
    const maxR = 46;

    const resetJoy = () => {
      joyId = null;
      game.touchMove.x = 0;
      game.touchMove.y = 0;
      if (knob) knob.style.transform = 'translate(-50%, -50%)';
    };

    zone?.addEventListener('touchstart', (e) => {
      sound.unlock();
      if (joyId !== null) return;
      const t = e.changedTouches[0];
      joyId = t.identifier;
      const rect = zone.getBoundingClientRect();
      center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      updateJoy(t);
    }, { passive: true });

    const updateJoy = (t) => {
      const dx = t.clientX - center.x;
      const dy = t.clientY - center.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, dist);
      const ang = Math.atan2(dy, dx);
      const ox = Math.cos(ang) * clamped;
      const oy = Math.sin(ang) * clamped;
      game.touchMove.x = ox / maxR;
      game.touchMove.y = oy / maxR;
      if (knob) knob.style.transform = `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))`;
    };

    window.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) updateJoy(t);
      }
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) resetJoy();
      }
    }, { passive: true });
    window.addEventListener('touchcancel', resetJoy, { passive: true });

    // Shoot button hold-to-charge
    const shootBtn = document.getElementById('touch-shoot');
    shootBtn?.addEventListener('touchstart', (e) => {
      e.preventDefault();
      sound.unlock();
      game.isCharging = true;
      game.chargePower = 0.35;
      shootBtn.classList.add('pressed');
    });
    const releaseShoot = () => {
      if (game.isCharging) {
        game.isCharging = false;
        game.attemptShoot(game.chargePower);
        game.chargePower = 0;
      }
      shootBtn?.classList.remove('pressed');
    };
    shootBtn?.addEventListener('touchend', releaseShoot);
    shootBtn?.addEventListener('touchcancel', releaseShoot);

    document.getElementById('touch-pass')?.addEventListener('touchstart', (e) => {
      e.preventDefault(); sound.unlock(); game.attemptPass();
    });
    document.getElementById('touch-switch')?.addEventListener('touchstart', (e) => {
      e.preventDefault(); sound.unlock(); game.attemptTackleOrSwitch();
    });
    document.getElementById('touch-ego')?.addEventListener('touchstart', (e) => {
      e.preventDefault(); sound.unlock(); game.triggerEgoAwakening();
    });
    const sprintBtn = document.getElementById('touch-sprint');
    sprintBtn?.addEventListener('touchstart', (e) => {
      e.preventDefault(); game.touchSprint = true; sprintBtn.classList.add('pressed');
    });
    sprintBtn?.addEventListener('touchend', () => {
      game.touchSprint = false; sprintBtn?.classList.remove('pressed');
    });
    sprintBtn?.addEventListener('touchcancel', () => {
      game.touchSprint = false; sprintBtn?.classList.remove('pressed');
    });
  }
}
