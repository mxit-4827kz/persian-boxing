/**
 * game.js — Main 60 FPS Game Controller, 2.5D Cinematic Camera, Touch/Gesture Input,
 * RTL Persian HUD, Campaign/Quick/Training Modes, Shop UI, and Lifecycle Management.
 */
(function () {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: false, // Half-res Bloom + pixelRatio cap keeps 60 FPS smooth on mobile
    powerPreference: 'high-performance',
    alpha: false
  });
  // Principle #12: ACESFilmicToneMapping + sRGB Output
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputEncoding = THREE.sRGBEncoding;
  // Principle #5: PCFSoftShadowMap
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 60 FPS Guarantee: cap pixelRatio at 1.25
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.2, 65);
  camera.position.set(0, 1.68, 4.35);
  camera.lookAt(0, 1.22, 0);

  const postfx = window.PBPostFX.createPostFX(renderer);

  let currentArena = null;
  let currentCombat = null;
  let activeMode = 'menu'; // 'menu' | 'campaign' | 'quick' | 'training'
  let currentStageIdx = 0;
  let paused = false;
  let rafId = null;
  let lastTime = performance.now();
  let calloutTimer = 0;

  // UI Elements
  const elMenu = document.getElementById('menu-screen');
  const elCampaign = document.getElementById('campaign-screen');
  const elShop = document.getElementById('shop-screen');
  const elHud = document.getElementById('hud-overlay');
  const elPause = document.getElementById('pause-overlay');
  const elResult = document.getElementById('result-overlay');
  const elCallout = document.getElementById('combat-callout');

  const elPlayerHp = document.getElementById('player-hp-fill');
  const elEnemyHp = document.getElementById('enemy-hp-fill');
  const elPlayerStam = document.getElementById('player-stam-fill');
  const elPlayerRage = document.getElementById('player-rage-fill');
  const elEnemyName = document.getElementById('enemy-name');
  const elStageLabel = document.getElementById('stage-label');
  const elRoundTimer = document.getElementById('round-timer');
  const elRoundNum = document.getElementById('round-num');
  const elHudScore = document.getElementById('hud-score');
  const elHudDarics = document.getElementById('hud-darics');
  const elSpecialBtn = document.getElementById('btn-special');
  const elMuteBtn = document.getElementById('btn-mute');

  function showCallout(text, style) {
    elCallout.textContent = text;
    elCallout.className = 'callout show ' + (style || 'info');
    calloutTimer = 1.15;
  }

  function updateGlobalCurrencyUI() {
    const d = window.PBShop.getState().darics;
    document.querySelectorAll('.daric-count').forEach(function (el) {
      el.textContent = d.toLocaleString('fa-IR');
    });
    if (elHudDarics) elHudDarics.textContent = d;
  }

  function startMatch(mode, stageIndex) {
    activeMode = mode;
    currentStageIdx = stageIndex || 0;
    paused = false;

    if (currentCombat) { currentCombat.dispose(); currentCombat = null; }
    if (currentArena) { currentArena.dispose(); currentArena = null; }

    currentArena = window.PBArenas.buildArena(scene, renderer, currentStageIdx, mode === 'training');
    currentCombat = window.PBCombat.createMatch({
      mode: mode,
      opponentIndex: currentStageIdx,
      scene: scene,
      arena: currentArena,
      callbacks: {
        onCallout: showCallout,
        onMatchOver: showResultScreen
      }
    });

    elMenu.classList.add('hidden');
    elCampaign.classList.add('hidden');
    elShop.classList.add('hidden');
    elPause.classList.add('hidden');
    elResult.classList.add('hidden');
    elHud.classList.remove('hidden');

    const opp = currentCombat.match.oppSpec;
    elEnemyName.textContent = mode === 'training' ? 'کیسه بوکس زورخانه' : opp.name;
    elStageLabel.textContent = currentArena.stage.name;
    document.getElementById('enemy-hp-box').style.opacity = mode === 'training' ? '0.35' : '1';

    window.PBAudio.startMusic();
    window.PBAudio.playBell(1);
    showCallout(mode === 'training' ? 'تمرین کیسه بوکس!' : ('راند ۱ — ' + opp.name), 'info');
  }

  function returnToMenu() {
    activeMode = 'menu';
    paused = false;
    window.PBAudio.stopMusic();
    if (currentCombat) { currentCombat.dispose(); currentCombat = null; }
    if (currentArena) { currentArena.dispose(); currentArena = null; }
    // Showcase Zurkhaneh background in Menu
    currentArena = window.PBArenas.buildArena(scene, renderer, 0, false);
    const previewFighter = window.PBFighter.createFighter(window.PBShop.getPlayerConfig());
    previewFighter.root.position.set(0, 0, 0.25);
    currentArena.group.add(previewFighter.root);
    currentArena._previewFighter = previewFighter;

    elHud.classList.add('hidden');
    elPause.classList.add('hidden');
    elResult.classList.add('hidden');
    elCampaign.classList.add('hidden');
    elShop.classList.add('hidden');
    elMenu.classList.remove('hidden');
    updateGlobalCurrencyUI();
  }

  function showResultScreen(res) {
    elResult.classList.remove('hidden');
    document.getElementById('result-title').textContent = res.won ? 'پیروزی پهلوانی!' : 'شکست در گود';
    document.getElementById('result-reason').textContent = res.reason;
    document.getElementById('result-score').textContent = res.score;
    document.getElementById('result-darics').textContent = '+' + res.darics + ' دریک';
    const nextBtn = document.getElementById('btn-next-stage');
    if (activeMode === 'campaign' && res.won && currentStageIdx < 4) {
      nextBtn.classList.remove('hidden');
    } else {
      nextBtn.classList.add('hidden');
    }
    updateGlobalCurrencyUI();
  }

  /**
   * Build Campaign 5-Stage Selection Grid
   */
  function renderCampaignGrid() {
    const grid = document.getElementById('campaign-grid');
    grid.innerHTML = '';
    const unlocked = window.PBShop.getState().unlockedStage;
    window.PBCombat.OPPONENTS.forEach(function (opp, idx) {
      const stage = window.PBArenas.STAGES[idx];
      const locked = idx > unlocked;
      const card = document.createElement('button');
      card.className = 'stage-card' + (locked ? ' locked' : '') + (idx === 4 ? ' boss' : '');
      card.disabled = locked;
      card.innerHTML =
        '<div class="stage-num">مرحله ' + (idx + 1) + (idx === 4 ? ' • باس نهایی' : '') + '</div>' +
        '<div class="stage-title">' + opp.name + '</div>' +
        '<div class="stage-sub">' + stage.name + '</div>' +
        '<div class="stage-meta">' + (locked ? '🔒 قفل' : ('جایزه: ' + opp.reward + ' دریک')) + '</div>';
      card.addEventListener('click', function () {
        if (!locked) startMatch('campaign', idx);
      });
      grid.appendChild(card);
    });
  }

  /**
   * Build RTL Persian Shop UI
   */
  function renderShopUI() {
    const container = document.getElementById('shop-items');
    container.innerHTML = '';
    const st = window.PBShop.getState();
    const cat = window._activeShopTab || 'upgrades';
    const items = window.PBShop.CATALOG[cat] || [];

    items.forEach(function (item) {
      const card = document.createElement('div');
      card.className = 'shop-card';
      let btnLabel = '';
      let isEquipped = false;
      let priceText = '';

      if (cat === 'upgrades') {
        const lvl = st.upgrades[item.id] || 1;
        const cost = item.basePrice * lvl;
        priceText = lvl >= item.maxLevel ? 'حداکثر سطح' : (cost + ' دریک');
        btnLabel = lvl >= item.maxLevel ? 'تکمیل شد' : ('ارتقا به سطح ' + (lvl + 1));
        card.innerHTML =
          '<div class="shop-name">' + item.name + ' <span class="lvl-badge">سطح ' + lvl + '/' + item.maxLevel + '</span></div>' +
          '<div class="shop-desc">' + item.desc + '</div>' +
          '<div class="shop-footer"><span class="shop-price">' + priceText + '</span><button class="btn-buy">' + btnLabel + '</button></div>';
      } else {
        const ownedKey = cat === 'skins' ? 'ownedSkins' : (cat === 'gloves' ? 'ownedGloves' : 'ownedShorts');
        const eqKey = cat === 'skins' ? 'equippedSkin' : (cat === 'gloves' ? 'equippedGlove' : 'equippedShorts');
        const owned = st[ownedKey].indexOf(item.id) !== -1;
        isEquipped = st[eqKey] === item.id;
        priceText = owned ? (isEquipped ? 'مجهز' : 'خریداری شده') : (item.price + ' دریک');
        btnLabel = isEquipped ? 'فعال ✓' : (owned ? 'استفاده' : 'خرید');
        card.innerHTML =
          '<div class="shop-name">' + item.name + '</div>' +
          '<div class="shop-footer"><span class="shop-price">' + priceText + '</span><button class="btn-buy' + (isEquipped ? ' equipped' : '') + '">' + btnLabel + '</button></div>';
      }

      const btn = card.querySelector('.btn-buy');
      btn.addEventListener('click', function () {
        const res = window.PBShop.buyOrEquip(cat, item.id);
        updateGlobalCurrencyUI();
        renderShopUI();
        const toast = document.getElementById('shop-toast');
        toast.textContent = res.msg;
        toast.classList.add('show');
        setTimeout(function () { toast.classList.remove('show'); }, 1200);
      });
      container.appendChild(card);
    });
  }

  // Bind Menu & Overlay Buttons
  document.getElementById('btn-campaign').addEventListener('click', function () {
    elMenu.classList.add('hidden');
    elCampaign.classList.remove('hidden');
    renderCampaignGrid();
  });
  document.getElementById('btn-quick').addEventListener('click', function () {
    const randStage = Math.floor(Math.random() * 5);
    startMatch('quick', randStage);
  });
  document.getElementById('btn-training').addEventListener('click', function () {
    startMatch('training', 0);
  });
  document.getElementById('btn-shop').addEventListener('click', function () {
    elMenu.classList.add('hidden');
    elShop.classList.remove('hidden');
    window._activeShopTab = 'upgrades';
    renderShopUI();
  });
  document.getElementById('btn-campaign-back').addEventListener('click', function () {
    elCampaign.classList.add('hidden');
    elMenu.classList.remove('hidden');
  });
  document.getElementById('btn-shop-back').addEventListener('click', function () {
    elShop.classList.add('hidden');
    returnToMenu();
  });

  document.querySelectorAll('.shop-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      document.querySelectorAll('.shop-tab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      window._activeShopTab = tab.getAttribute('data-tab');
      renderShopUI();
    });
  });

  document.getElementById('btn-pause').addEventListener('click', function () {
    if (activeMode === 'menu') return;
    paused = true;
    elPause.classList.remove('hidden');
    window.PBAudio.pauseAll();
  });
  document.getElementById('btn-resume').addEventListener('click', function () {
    paused = false;
    elPause.classList.add('hidden');
    lastTime = performance.now();
    window.PBAudio.resumeAll();
    if (!window.PBAudio.isMuted()) window.PBAudio.startMusic();
  });
  document.getElementById('btn-quit').addEventListener('click', returnToMenu);
  document.getElementById('btn-rematch').addEventListener('click', function () {
    startMatch(activeMode, currentStageIdx);
  });
  document.getElementById('btn-next-stage').addEventListener('click', function () {
    startMatch('campaign', Math.min(4, currentStageIdx + 1));
  });
  document.getElementById('btn-result-menu').addEventListener('click', returnToMenu);

  function syncMuteUI() {
    elMuteBtn.textContent = window.PBAudio.isMuted() ? '🔇' : '🔊';
  }
  elMuteBtn.addEventListener('click', function () {
    window.PBAudio.toggleMute();
    syncMuteUI();
  });
  syncMuteUI();

  /**
   * Large Snappy Touch Controls:
   *  - Right Zone: Tap = Jab | Hold (>=220ms) = Hook | Swipe Up = Uppercut | Swipe L/R = Dodge
   *  - Left Zone: Hold = Block | Swipe L/R = Dodge
   *  - Special Button: ضربه پوریایی (when Rage == 100%)
   */
  const touchLeft = document.getElementById('touch-left');
  const touchRight = document.getElementById('touch-right');

  let leftStartX = 0, leftStartY = 0;
  touchLeft.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (!currentCombat || paused) return;
    leftStartX = e.clientX; leftStartY = e.clientY;
    currentCombat.playerBlock(true);
    touchLeft.classList.add('pressed');
  });
  touchLeft.addEventListener('pointermove', function (e) {
    if (!currentCombat || paused || !touchLeft.classList.contains('pressed')) return;
    const dx = e.clientX - leftStartX;
    if (Math.abs(dx) > 48) {
      currentCombat.playerBlock(false);
      currentCombat.playerDodge(dx < 0 ? -1 : 1);
      touchLeft.classList.remove('pressed');
    }
  });
  function releaseLeft() {
    touchLeft.classList.remove('pressed');
    if (currentCombat) currentCombat.playerBlock(false);
  }
  touchLeft.addEventListener('pointerup', releaseLeft);
  touchLeft.addEventListener('pointercancel', releaseLeft);

  let rightDownTime = 0, rightStartX = 0, rightStartY = 0, rightHandled = false;
  touchRight.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (!currentCombat || paused) return;
    rightDownTime = performance.now();
    rightStartX = e.clientX; rightStartY = e.clientY;
    rightHandled = false;
    touchRight.classList.add('pressed');
  });
  touchRight.addEventListener('pointermove', function (e) {
    if (!currentCombat || paused || rightHandled || !touchRight.classList.contains('pressed')) return;
    const dx = e.clientX - rightStartX;
    const dy = e.clientY - rightStartY;
    if (dy < -42) {
      rightHandled = true;
      currentCombat.playerUppercut();
    } else if (Math.abs(dx) > 54) {
      rightHandled = true;
      currentCombat.playerDodge(dx < 0 ? -1 : 1);
    }
  });
  function releaseRight() {
    if (!touchRight.classList.contains('pressed')) return;
    touchRight.classList.remove('pressed');
    if (!currentCombat || paused || rightHandled) return;
    const held = performance.now() - rightDownTime;
    if (held >= 210) {
      currentCombat.playerHook();
    } else {
      currentCombat.playerJab();
    }
  }
  touchRight.addEventListener('pointerup', releaseRight);
  touchRight.addEventListener('pointercancel', releaseRight);

  elSpecialBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (currentCombat && !paused) currentCombat.playerSpecial();
  });

  // Keyboard support for desktop testing
  window.addEventListener('keydown', function (e) {
    if (!currentCombat || paused) return;
    if (e.code === 'KeyJ') currentCombat.playerJab();
    else if (e.code === 'KeyK') currentCombat.playerHook();
    else if (e.code === 'KeyI') currentCombat.playerUppercut();
    else if (e.code === 'Space') currentCombat.playerSpecial();
    else if (e.code === 'KeyA') currentCombat.playerDodge(-1);
    else if (e.code === 'KeyD') currentCombat.playerDodge(1);
    else if (e.code === 'KeyS') currentCombat.playerBlock(true);
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'KeyS' && currentCombat) currentCombat.playerBlock(false);
  });

  // Lifecycle Pause/Resume & Memory Leak Prevention
  function pauseEngine() {
    paused = true;
    window.PBAudio.pauseAll();
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  }
  function resumeEngine() {
    lastTime = performance.now();
    if (activeMode === 'menu') paused = false;
    window.PBAudio.resumeAll();
    if (!rafId) rafId = requestAnimationFrame(loop);
  }
  window.onAppPause = pauseEngine;
  window.onAppResume = resumeEngine;
  window.onAndroidBack = function () {
    if (activeMode !== 'menu') {
      if (!paused) {
        paused = true;
        elPause.classList.remove('hidden');
        window.PBAudio.pauseAll();
      } else {
        returnToMenu();
      }
      return true;
    }
    if (!elCampaign.classList.contains('hidden') || !elShop.classList.contains('hidden')) {
      returnToMenu();
      return true;
    }
    return false;
  };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pauseEngine();
    else resumeEngine();
  });

  window.addEventListener('resize', function () {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    postfx.resize(Math.floor(window.innerWidth * dpr), Math.floor(window.innerHeight * dpr));
  });

  /**
   * Main 60 FPS Render & Simulation Loop (Zero GC Allocations)
   */
  function loop(now) {
    rafId = requestAnimationFrame(loop);
    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
    lastTime = now;

    if (calloutTimer > 0) {
      calloutTimer -= rawDt;
      if (calloutTimer <= 0) elCallout.classList.remove('show');
    }

    if (currentArena) currentArena.update(rawDt);

    if (activeMode === 'menu') {
      // Orbit gently around showcase fighter in Zurkhaneh
      const t = now * 0.00045;
      camera.position.set(Math.sin(t) * 1.4, 1.62, 3.65 + Math.cos(t) * 0.35);
      camera.lookAt(0, 1.25, 0);
      camera.fov = 42;
      camera.updateProjectionMatrix();
      if (currentArena && currentArena._previewFighter) {
        currentArena._previewFighter.update(rawDt, false);
      }
      postfx.setMotionBlur(0);
    } else if (currentCombat && !paused) {
      currentCombat.update(rawDt);
      const m = currentCombat.match;

      // 2.5D Cinematic Front Camera with Shake & Dynamic Zoom/FOV Kick
      const shakeX = (Math.random() - 0.5) * m.cameraShake * 0.32;
      const shakeY = (Math.random() - 0.5) * m.cameraShake * 0.24;
      const midX = m.mode === 'training' ? 0.0 : (m.P.x + m.E.x) * 0.35;
      const targetZ = 4.25 - m.fovKick * 0.045;

      camera.position.x += (midX + shakeX - camera.position.x) * Math.min(1, rawDt * 8);
      camera.position.y += (1.64 + shakeY - camera.position.y) * Math.min(1, rawDt * 8);
      camera.position.z += (targetZ - camera.position.z) * Math.min(1, rawDt * 7);
      camera.lookAt(midX * 0.5, 1.26, 0);

      camera.fov = 42 + m.fovKick;
      camera.updateProjectionMatrix();
      postfx.setMotionBlur(m.motionBlur);

      // Update HUD bars
      elPlayerHp.style.width = ((m.P.hp / m.P.maxHp) * 100).toFixed(1) + '%';
      elEnemyHp.style.width = ((m.E.hp / m.E.maxHp) * 100).toFixed(1) + '%';
      elPlayerStam.style.width = ((m.P.stamina / m.P.maxStamina) * 100).toFixed(1) + '%';
      elPlayerRage.style.width = m.P.rage.toFixed(1) + '%';
      elHudScore.textContent = m.score;
      elHudDarics.textContent = window.PBShop.getState().darics + m.daricsEarned;
      elRoundNum.textContent = m.mode === 'training' ? 'تمرین' : ('راند ' + m.round + '/۳');

      const sec = Math.max(0, Math.ceil(m.roundTime));
      const mm = Math.floor(sec / 60);
      const ss = sec % 60;
      elRoundTimer.textContent = m.mode === 'training' ? '∞' : (mm + ':' + (ss < 10 ? '0' + ss : ss));

      if (m.P.rage >= 100) elSpecialBtn.classList.add('ready');
      else elSpecialBtn.classList.remove('ready');
    }

    postfx.render(scene, camera);
  }

  // Boot into Main Menu
  returnToMenu();
  rafId = requestAnimationFrame(loop);
})();
