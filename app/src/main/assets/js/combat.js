/**
 * combat.js — Boxing Physics, Hitbox/Hurtbox Collision, Stamina, Counter (2x),
 * Fiery 3-Hit Combo, 3 Rounds x 3 Min, Knockdown 1-2-3 Count, 5 Campaign AI Patterns,
 * and Zero-Allocation Object-Pooled InstancedMesh Particle System.
 */
window.PBCombat = (function () {
  'use strict';

  const OPPONENTS = [
    {
      stageIndex: 0,
      name: 'ببر مازندران',
      title: 'حریف اول — تهاجمی',
      aiStyle: 'aggressive',
      hp: 110,
      power: 11,
      speed: 1.0,
      reward: 120,
      fighterCfg: {
        skinColor: '#bf7c52', gloveColor: '#8c2018', cuffColor: '#d9a438',
        shortsPrimary: '#4a1b16', shortsAccent: '#e8b648', beardColor: '#1a120e',
        headgearStyle: 'band', headgearColor: '#215c36', hasBelt: false, isBoss: false, bulk: 1.05, scale: 1.02
      }
    },
    {
      stageIndex: 1,
      name: 'پلنگ کویر',
      title: 'حریف دوم — صبور و سریع',
      aiStyle: 'patient',
      hp: 130,
      power: 13,
      speed: 1.12,
      reward: 180,
      fighterCfg: {
        skinColor: '#a6653d', gloveColor: '#c97b1c', cuffColor: '#3a2210',
        shortsPrimary: '#5e3c1b', shortsAccent: '#f2cc68', beardColor: '#1c1512',
        headgearStyle: 'kulah', headgearColor: '#753914', hasBelt: false, isBoss: false, bulk: 0.98, scale: 1.01
      }
    },
    {
      stageIndex: 2,
      name: 'تندر تهران',
      title: 'حریف سوم — دفاعی و ضدحمله‌گر',
      aiStyle: 'defensive',
      hp: 150,
      power: 15,
      speed: 1.15,
      reward: 250,
      fighterCfg: {
        skinColor: '#c98d68', gloveColor: '#1a4f7a', cuffColor: '#d8e4f0',
        shortsPrimary: '#16243d', shortsAccent: '#48b8e6', beardColor: '#242022',
        headgearStyle: 'band', headgearColor: '#1a4f7a', hasBelt: false, isBoss: false, bulk: 1.06, scale: 1.03
      }
    },
    {
      stageIndex: 3,
      name: 'سردار تخت‌جمشید',
      title: 'حریف چهارم — متعادل و قدرتمند',
      aiStyle: 'balanced',
      hp: 175,
      power: 17,
      speed: 1.20,
      reward: 360,
      fighterCfg: {
        skinColor: '#ad6d44', gloveColor: '#7a1628', cuffColor: '#f2c44d',
        shortsPrimary: '#5c1420', shortsAccent: '#ffd159', beardColor: '#181210',
        headgearStyle: 'kulah', headgearColor: '#b58424', hasBelt: true, isBoss: false, bulk: 1.10, scale: 1.05
      }
    },
    {
      stageIndex: 4,
      name: 'پوریای ولی',
      title: 'باس نهایی — اسطوره زورخانه',
      aiStyle: 'boss',
      hp: 225,
      power: 21,
      speed: 1.26,
      reward: 650,
      fighterCfg: {
        skinColor: '#c2835a', gloveColor: '#d9a632', cuffColor: '#18b8c4',
        shortsPrimary: '#241236', shortsAccent: '#ffd75e', beardColor: '#d8d4cc',
        headgearStyle: 'kulah', headgearColor: '#146b78', hasBelt: true, isBoss: true, bulk: 1.14, scale: 1.08
      }
    }
  ];

  /**
   * Object-Pooled InstancedMesh Particle System (160 pre-allocated particles, zero GC)
   */
  function createParticlePool(scene) {
    const MAX = 160;
    const geo = new THREE.OctahedronGeometry(0.045, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const inst = new THREE.InstancedMesh(geo, mat, MAX);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(inst);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const pool = [];
    for (let i = 0; i < MAX; i++) {
      pool.push({
        active: false, life: 0, maxLife: 1,
        x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, scale: 1
      });
      dummy.position.set(0, -50, 0);
      dummy.scale.setScalar(0.001);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, color.set('#ffaa22'));
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.instanceColor.needsUpdate = true;

    let cursor = 0;

    return {
      spawnBurst: function (x, y, z, count, hexColor, speed) {
        color.set(hexColor || '#ffae2b');
        const spd = speed || 3.4;
        for (let i = 0; i < count; i++) {
          const p = pool[cursor];
          cursor = (cursor + 1) % MAX;
          p.active = true;
          p.life = 0;
          p.maxLife = 0.25 + Math.random() * 0.35;
          p.x = x; p.y = y; p.z = z;
          p.vx = (Math.random() - 0.5) * spd * 2.0;
          p.vy = (Math.random() * 0.9 + 0.2) * spd;
          p.vz = (Math.random() - 0.5) * spd * 2.0;
          p.scale = 0.65 + Math.random() * 1.1;
          inst.setColorAt(cursor === 0 ? MAX - 1 : cursor - 1, color);
        }
        inst.instanceColor.needsUpdate = true;
      },
      update: function (dt) {
        let dirty = false;
        for (let i = 0; i < MAX; i++) {
          const p = pool[i];
          if (!p.active) continue;
          dirty = true;
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.active = false;
            dummy.position.set(0, -50, 0);
            dummy.scale.setScalar(0.001);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
            continue;
          }
          p.vy -= 9.5 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          const s = p.scale * (1.0 - p.life / p.maxLife);
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.life * 8, p.life * 11, 0);
          dummy.scale.setScalar(Math.max(0.001, s));
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        if (dirty) inst.instanceMatrix.needsUpdate = true;
      },
      dispose: function () {
        scene.remove(inst);
        geo.dispose();
        mat.dispose();
      }
    };
  }

  // Reusable scratch vectors (ZERO allocations inside combat update)
  const _glovePos = new THREE.Vector3();
  const _targetPos = new THREE.Vector3();

  /**
   * Combat Match Controller
   */
  function createMatch(opts) {
    const mode = opts.mode || 'campaign'; // 'campaign' | 'quick' | 'training'
    const oppSpec = OPPONENTS[Math.max(0, Math.min(OPPONENTS.length - 1, opts.opponentIndex || 0))];
    const playerCfg = window.PBShop.getPlayerConfig();
    const callbacks = opts.callbacks || {};

    const pFighter = window.PBFighter.createFighter(playerCfg);
    pFighter.root.position.set(-0.78, 0, 0);
    pFighter.root.rotation.y = Math.PI / 2; // faces +X (toward opponent)
    opts.scene.add(pFighter.root);

    let eFighter = null;
    if (mode !== 'training') {
      eFighter = window.PBFighter.createFighter(oppSpec.fighterCfg);
      eFighter.root.position.set(0.78, 0, 0);
      eFighter.root.rotation.y = -Math.PI / 2; // faces -X (toward player)
      opts.scene.add(eFighter.root);
    }

    const particles = createParticlePool(opts.scene);

    // Combat entity runtime states
    const P = {
      hp: 100, maxHp: 100,
      stamina: playerCfg.stats.staminaMax, maxStamina: playerCfg.stats.staminaMax,
      staminaRegen: playerCfg.stats.staminaRegen,
      rage: 0,
      x: -0.78, vx: 0,
      blocking: false, blockStartTime: 0,
      dodgeTimer: 0,
      attackType: null, attackTimer: 0, attackHitDone: false, attackDuration: 0,
      exhaustTimer: 0,
      counterWindow: 0, // >0 means next hit deals 2x counter damage!
      comboCount: 0, comboTimer: 0,
      knockdowns: 0
    };

    const E = {
      hp: oppSpec.hp, maxHp: oppSpec.hp,
      stamina: 100, maxStamina: 100,
      rage: 0,
      x: 0.78, vx: 0,
      blocking: false, blockStartTime: 0,
      dodgeTimer: 0,
      attackType: null, attackTimer: 0, attackHitDone: false, attackDuration: 0,
      exhaustTimer: 0,
      aiThinkTimer: 0.75,
      knockdowns: 0
    };

    const match = {
      mode: mode,
      oppSpec: oppSpec,
      pFighter: pFighter,
      eFighter: eFighter,
      P: P,
      E: E,
      round: 1,
      maxRounds: 3,
      roundTime: 180, // 3 minutes per round
      score: 0,
      daricsEarned: 0,
      phase: 'fight', // 'fight' | 'knockdown' | 'roundEnd' | 'over'
      kdTarget: null, // 'player' | 'enemy'
      kdTimer: 0,
      kdCount: 0,
      hitStop: 0,
      slowMoTimer: 0,
      cameraShake: 0,
      fovKick: 0,
      motionBlur: 0,
      elapsed: 0
    };

    function notifyCallout(text, style) {
      if (callbacks.onCallout) callbacks.onCallout(text, style);
    }

    function startAttack(actor, fighter, type, speedMult) {
      if (match.phase !== 'fight') return false;
      if (actor.attackTimer > 0 || actor.dodgeTimer > 0 || actor.exhaustTimer > 0) return false;

      const costs = { jab: 8, hook: 18, uppercut: 22, special: 0 };
      const durs = { jab: 0.30, hook: 0.48, uppercut: 0.54, special: 0.76 };
      if (type === 'special' && actor.rage < 100) return false;

      const cost = costs[type] || 10;
      if (type !== 'special' && actor.stamina < cost) {
        actor.stamina = 0;
        actor.exhaustTimer = 1.35;
        if (actor === P) notifyCallout('خسته شدی! نفس بگیر', 'warn');
        return false;
      }

      if (type === 'special') {
        actor.rage = 0;
        match.slowMoTimer = 0.55;
        match.fovKick = 9.0;
        match.motionBlur = 0.85;
        fighter.auraIntensity = 0.95;
        if (actor === P) notifyCallout('ضربه پوریایی!', 'special');
        window.PBAudio.playSpecialBoom();
      } else {
        actor.stamina = Math.max(0, actor.stamina - cost);
        if (actor.stamina <= 0) actor.exhaustTimer = 1.35;
        window.PBAudio.playWhoosh();
      }

      actor.blocking = false;
      actor.attackType = type;
      actor.attackDuration = durs[type] / (speedMult || 1.0);
      actor.attackTimer = actor.attackDuration;
      actor.attackHitDone = false;
      fighter.setAnim(type, actor.attackDuration);
      return true;
    }

    function startDodge(actor, fighter, dir) {
      if (match.phase !== 'fight') return false;
      if (actor.dodgeTimer > 0 || actor.attackTimer > 0) return false;
      if (actor.stamina < 12) return false;
      actor.stamina = Math.max(0, actor.stamina - 12);
      actor.blocking = false;
      actor.dodgeTimer = 0.36;
      fighter.setAnim(dir < 0 ? 'dodgeL' : 'dodgeR', 0.36);
      window.PBAudio.playWhoosh();
      return true;
    }

    function setBlock(actor, fighter, active) {
      if (match.phase !== 'fight') return;
      if (active && actor.attackTimer <= 0 && actor.dodgeTimer <= 0 && actor.exhaustTimer <= 0) {
        if (!actor.blocking) actor.blockStartTime = match.elapsed;
        actor.blocking = true;
        fighter.setAnim('block', 99);
      } else if (!active && actor.blocking) {
        actor.blocking = false;
        if (fighter.animState === 'block') fighter.setAnim('idle', 1);
      }
    }

    function resolveStrike(attacker, defender, attFighter, defFighter, isPlayerAttacking) {
      const type = attacker.attackType;
      const baseDmg = isPlayerAttacking
        ? ({ jab: 8, hook: 16, uppercut: 19, special: 36 }[type] * playerCfg.stats.powerMult)
        : ({ jab: 0.7, hook: 1.15, uppercut: 1.3, special: 1.9 }[type] * oppSpec.power);

      // Training mode punching bag collision
      if (mode === 'training' && isPlayerAttacking && opts.arena && opts.arena.punchingBag) {
        const powerImp = type === 'special' ? 5.5 : (type === 'jab' ? 1.8 : 3.4);
        opts.arena.punchingBag.hit(powerImp);
        window.PBAudio.playPunch(type !== 'jab');
        particles.spawnBurst(0.75, 1.55, 0, type === 'special' ? 32 : 14, type === 'special' ? '#ff9d22' : '#ffdf88', 3.5);
        P.comboCount++;
        P.comboTimer = 1.6;
        P.rage = Math.min(100, P.rage + (type === 'jab' ? 10 : 18));
        match.score += Math.floor(baseDmg * 10);
        match.daricsEarned += type === 'special' ? 8 : 2;
        if (P.comboCount >= 3) {
          notifyCallout('کمبوی آتشین ×' + P.comboCount + '!', 'combo');
          pFighter.auraIntensity = 0.75;
        }
        match.cameraShake = type === 'jab' ? 0.12 : 0.28;
        match.hitStop = type === 'jab' ? 0.03 : 0.06;
        return;
      }

      if (!defFighter) return;

      // Cheap Sphere/Distance Hitbox vs Hurtbox Check
      const gloveObj = (type === 'jab') ? attFighter.joints.armL.glove : attFighter.joints.armR.glove;
      gloveObj.getWorldPosition(_glovePos);
      defFighter.joints.head.getWorldPosition(_targetPos);
      const dist = _glovePos.distanceTo(_targetPos);
      const reachThreshold = 1.35; // generous cinematic 2.5D boxing hit sphere
      if (dist > reachThreshold) return;

      // Dodged!
      if (defender.dodgeTimer > 0.05) {
        if (!isPlayerAttacking) {
          notifyCallout('جا خالی عالی!', 'counter');
          P.rage = Math.min(100, P.rage + 14);
          P.counterWindow = 1.25;
        }
        window.PBAudio.playWhoosh();
        return;
      }

      // Blocked! Check timed Counter (parry within 0.26s of raising guard)
      if (defender.blocking && type !== 'special') {
        const blockAge = match.elapsed - defender.blockStartTime;
        const isPerfectCounter = blockAge <= 0.28;
        window.PBAudio.playBlock();
        particles.spawnBurst(_targetPos.x, _targetPos.y - 0.15, _targetPos.z, 10, '#78d5ff', 2.4);

        if (isPerfectCounter) {
          window.PBAudio.playCounterChime();
          defender.counterWindow = 1.45; // 2x damage counter!
          attacker.vx += (isPlayerAttacking ? -2.2 : 2.2);
          match.hitStop = 0.065;
          if (!isPlayerAttacking) {
            notifyCallout('ضدحمله ۲ برابر!', 'counter');
            P.rage = Math.min(100, P.rage + 22);
          }
        } else {
          // Chip damage + stamina drain on block
          defender.hp = Math.max(1, defender.hp - baseDmg * 0.18);
          defender.stamina = Math.max(0, defender.stamina - 8);
          defender.vx += (isPlayerAttacking ? 1.4 : -1.4);
        }
        return;
      }

      // Clean Hit Landed!
      let finalDmg = baseDmg;
      const isCounterHit = attacker.counterWindow > 0;
      if (isCounterHit) {
        finalDmg *= 2.0;
        attacker.counterWindow = 0;
      }

      // Exhausted defender takes 35% bonus damage
      if (defender.exhaustTimer > 0) finalDmg *= 1.35;

      // Fiery 3-Hit Combo Check (Player)
      if (isPlayerAttacking) {
        P.comboCount = P.comboTimer > 0 ? P.comboCount + 1 : 1;
        P.comboTimer = 1.45;
        if (P.comboCount >= 3) {
          finalDmg *= 1.35;
          pFighter.auraIntensity = 0.82;
          notifyCallout('کمبوی آتشین ×' + P.comboCount + '!', 'combo');
        } else if (isCounterHit) {
          notifyCallout('ضربه ضدحمله ×۲!', 'counter');
        }
        match.score += Math.floor(finalDmg * 15);
      }

      defender.hp = Math.max(0, defender.hp - finalDmg);
      attacker.rage = Math.min(100, attacker.rage + (type === 'jab' ? 10 : 18));
      defender.rage = Math.min(100, defender.rage + 9);

      // Strong Hit Physics: hit-stop, knockback velocity, recoil anim, camera shake, sparks
      const heavy = (type !== 'jab' || isCounterHit || P.comboCount >= 3);
      match.hitStop = type === 'special' ? 0.095 : (heavy ? 0.065 : 0.032);
      match.cameraShake = type === 'special' ? 0.55 : (heavy ? 0.34 : 0.14);
      if (heavy) {
        match.fovKick = type === 'special' ? 10.0 : 5.5;
        match.motionBlur = type === 'special' ? 0.90 : 0.45;
      }
      if (type === 'special' || isCounterHit) {
        match.slowMoTimer = 0.42;
      }

      const dirSign = isPlayerAttacking ? 1 : -1;
      defender.vx += dirSign * (type === 'special' ? 5.6 : (heavy ? 3.5 : 1.7));
      defender.attackTimer = 0; // interrupt enemy swing on heavy hit
      defFighter.hitFlash = 1.0;
      defFighter.setAnim('hit', heavy ? 0.42 : 0.28);

      window.PBAudio.playPunch(heavy);
      if (heavy) window.PBAudio.playGroan(!isPlayerAttacking ? false : oppSpec.fighterCfg.isBoss);

      const sparkColor = (type === 'special' || P.comboCount >= 3) ? '#ff7b14' : (isCounterHit ? '#ffe855' : '#ffcf66');
      particles.spawnBurst(_targetPos.x, _targetPos.y, _targetPos.z, heavy ? 28 : 12, sparkColor, heavy ? 4.4 : 2.6);

      // Check Knockdown!
      if (defender.hp <= 0) {
        triggerKnockdown(isPlayerAttacking ? 'enemy' : 'player');
      }
    }

    function triggerKnockdown(who) {
      match.phase = 'knockdown';
      match.kdTarget = who;
      match.kdTimer = 0;
      match.kdCount = 0;
      match.slowMoTimer = 0.75;
      match.cameraShake = 0.60;

      if (who === 'enemy') {
        E.knockdowns++;
        eFighter.setAnim('knockdown', 1.2);
        notifyCallout('ناک‌داون حریف!', 'special');
        if (opts.arena) opts.arena.triggerCheer();
        window.PBAudio.playCrowdCheer();
      } else {
        P.knockdowns++;
        pFighter.setAnim('knockdown', 1.2);
        notifyCallout('ناک‌داون شدی!', 'warn');
      }
    }

    function finishMatch(playerWon, reason) {
      match.phase = 'over';
      window.PBAudio.playBell(3);
      if (playerWon) {
        pFighter.setAnim('victory', 99);
        if (eFighter) eFighter.setAnim('defeat', 99);
        const reward = oppSpec.reward + Math.floor(match.score * 0.04);
        match.daricsEarned += reward;
        window.PBShop.addDarics(match.daricsEarned);
        window.PBShop.recordScore(match.score);
        if (mode === 'campaign') window.PBShop.unlockNextStage(oppSpec.stageIndex);
        window.PBAudio.playCrowdCheer();
      } else {
        pFighter.setAnim('defeat', 99);
        if (eFighter) eFighter.setAnim('victory', 99);
        match.daricsEarned += 35; // consolation Darics
        window.PBShop.addDarics(match.daricsEarned);
      }
      if (callbacks.onMatchOver) {
        callbacks.onMatchOver({
          won: playerWon,
          reason: reason,
          score: match.score,
          darics: match.daricsEarned
        });
      }
    }

    /**
     * Opponent AI Decision Brain (Aggressive, Patient, Defensive, Balanced, Boss)
     */
    function updateAI(dt) {
      if (mode === 'training' || !eFighter || match.phase !== 'fight') return;
      E.aiThinkTimer -= dt;
      if (E.aiThinkTimer > 0) return;

      const style = oppSpec.aiStyle;
      const roll = Math.random();

      // React if player is mid-attack
      if (P.attackTimer > 0.08) {
        const blockChance = style === 'defensive' ? 0.62 : (style === 'boss' ? 0.55 : (style === 'patient' ? 0.45 : 0.25));
        if (roll < blockChance) {
          setBlock(E, eFighter, true);
          E.aiThinkTimer = 0.45;
          return;
        } else if (roll < blockChance + 0.18 && style !== 'aggressive') {
          startDodge(E, eFighter, Math.random() < 0.5 ? -1 : 1);
          E.aiThinkTimer = 0.52;
          return;
        }
      }

      setBlock(E, eFighter, false);

      // Boss Special Strike when Rage full
      if (E.rage >= 100 && (style === 'boss' || style === 'balanced')) {
        startAttack(E, eFighter, 'special', oppSpec.speed);
        E.aiThinkTimer = 1.0;
        return;
      }

      const aggroRate = style === 'aggressive' ? 0.80 : (style === 'boss' ? 0.72 : (style === 'balanced' ? 0.62 : 0.45));
      if (roll < aggroRate) {
        const atk = Math.random();
        const type = atk < 0.46 ? 'jab' : (atk < 0.78 ? 'hook' : 'uppercut');
        startAttack(E, eFighter, type, oppSpec.speed);
        E.aiThinkTimer = (style === 'aggressive' ? 0.55 : 0.82) / oppSpec.speed;
      } else if (roll < aggroRate + 0.22) {
        setBlock(E, eFighter, true);
        E.aiThinkTimer = 0.55;
      } else {
        E.aiThinkTimer = 0.42;
      }
    }

    function updateActorPhysics(actor, fighter, dt, homeX, isPlayer) {
      // Stamina regeneration
      if (actor.exhaustTimer > 0) {
        actor.exhaustTimer = Math.max(0, actor.exhaustTimer - dt);
        actor.stamina = Math.min(actor.maxStamina, actor.stamina + 26 * dt);
      } else if (!actor.blocking && actor.attackTimer <= 0) {
        const regen = isPlayer ? actor.staminaRegen : 16;
        actor.stamina = Math.min(actor.maxStamina, actor.stamina + regen * dt);
      }

      if (actor.counterWindow > 0) actor.counterWindow = Math.max(0, actor.counterWindow - dt);
      if (actor.dodgeTimer > 0) actor.dodgeTimer = Math.max(0, actor.dodgeTimer - dt);
      if (actor.comboTimer > 0) {
        actor.comboTimer = Math.max(0, actor.comboTimer - dt);
        if (actor.comboTimer <= 0) {
          actor.comboCount = 0;
          fighter.auraIntensity = 0;
        }
      }

      // Active punch hit frame check (at ~48% of animation)
      if (actor.attackTimer > 0) {
        actor.attackTimer -= dt;
        const progress = 1.0 - (actor.attackTimer / Math.max(0.05, actor.attackDuration));
        if (!actor.attackHitDone && progress >= 0.45) {
          actor.attackHitDone = true;
          resolveStrike(
            actor, isPlayer ? E : P,
            fighter, isPlayer ? eFighter : pFighter,
            isPlayer
          );
        }
        if (actor.attackTimer <= 0) {
          actor.attackTimer = 0;
          actor.attackType = null;
          if (actor.comboCount < 3) fighter.auraIntensity = 0;
        }
      }

      // Knockback velocity & spring return to fighting distance
      actor.x += actor.vx * dt;
      actor.vx *= Math.exp(-dt * 8.5);
      actor.x += (homeX - actor.x) * Math.min(1, dt * 3.8);
      actor.x = Math.max(-2.6, Math.min(2.6, actor.x));
      fighter.root.position.x = actor.x;

      fighter.update(dt, actor.exhaustTimer > 0);
    }

    function update(rawDt) {
      // Strict deltaTime clamp <= 0.05s
      const clampedDt = Math.min(rawDt, 0.05);

      // Decay screen FX smoothly
      match.cameraShake = Math.max(0, match.cameraShake - clampedDt * 1.9);
      match.fovKick = Math.max(0, match.fovKick - clampedDt * 18.0);
      match.motionBlur = Math.max(0, match.motionBlur - clampedDt * 2.4);

      // Hit-stop freeze frame for crunchy punch impact feel
      if (match.hitStop > 0) {
        match.hitStop -= clampedDt;
        particles.update(clampedDt * 0.25);
        return;
      }

      // Slow-Motion on Special / Counter / Knockdown
      let timeScale = 1.0;
      if (match.slowMoTimer > 0) {
        match.slowMoTimer = Math.max(0, match.slowMoTimer - clampedDt);
        timeScale = 0.28;
      }
      const dt = clampedDt * timeScale;
      match.elapsed += dt;

      particles.update(dt);

      if (match.phase === 'fight') {
        if (mode !== 'training') {
          match.roundTime -= dt;
          if (match.roundTime <= 0) {
            match.roundTime = 0;
            if (match.round < match.maxRounds) {
              match.round++;
              match.roundTime = 180;
              P.hp = Math.min(P.maxHp, P.hp + 25);
              E.hp = Math.min(E.maxHp, E.hp + 25);
              P.stamina = P.maxStamina;
              E.stamina = E.maxStamina;
              window.PBAudio.playBell(2);
              notifyCallout('راند ' + match.round + ' — مبارزه!', 'info');
            } else {
              // Decision by HP percentage
              const pPct = P.hp / P.maxHp;
              const ePct = E.hp / E.maxHp;
              finishMatch(pPct >= ePct, 'پایان ۳ راند (امتیاز داوران)');
            }
          }
        }

        updateAI(dt);
        updateActorPhysics(P, pFighter, dt, -0.78, true);
        if (eFighter) updateActorPhysics(E, eFighter, dt, 0.78, false);
      } else if (match.phase === 'knockdown') {
        match.kdTimer += clampedDt;
        const countNum = Math.floor(match.kdTimer / 1.05);
        if (countNum > match.kdCount && countNum <= 3) {
          match.kdCount = countNum;
          window.PBAudio.playCountGong();
          notifyCallout('شمارش: ' + ['۱', '۲', '۳'][countNum - 1], 'warn');
        }
        pFighter.update(dt, false);
        if (eFighter) eFighter.update(dt, false);

        if (match.kdTimer >= 3.35) {
          // 1-2-3 count completed -> KO!
          finishMatch(match.kdTarget === 'enemy', 'ناک‌اوت (شمارش ۳)');
        }
      } else {
        pFighter.update(clampedDt, false);
        if (eFighter) eFighter.update(clampedDt, false);
      }
    }

    return {
      match: match,
      playerJab: function () { return startAttack(P, pFighter, 'jab', playerCfg.stats.speedMult); },
      playerHook: function () { return startAttack(P, pFighter, 'hook', playerCfg.stats.speedMult); },
      playerUppercut: function () { return startAttack(P, pFighter, 'uppercut', playerCfg.stats.speedMult); },
      playerSpecial: function () { return startAttack(P, pFighter, 'special', playerCfg.stats.speedMult); },
      playerDodge: function (dir) { return startDodge(P, pFighter, dir); },
      playerBlock: function (active) { setBlock(P, pFighter, active); },
      update: update,
      dispose: function () {
        opts.scene.remove(pFighter.root);
        if (eFighter) opts.scene.remove(eFighter.root);
        particles.dispose();
      }
    };
  }

  return {
    OPPONENTS: OPPONENTS,
    createMatch: createMatch
  };
})();
