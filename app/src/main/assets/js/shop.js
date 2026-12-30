/**
 * shop.js — Persian RTL Shop, Daric (دریک) Currency, Upgrades & localStorage Persistence
 */
window.PBShop = (function () {
  'use strict';

  const SAVE_KEY = 'persian_boxing_save_v1';

  const CATALOG = {
    skins: [
      { id: 'classic', name: 'پهلوان آرمین (کلاسیک)', price: 0, skinColor: '#c68358', beardColor: '#1d1613', headgearColor: '#9e1b1b', headgearStyle: 'band', hasBelt: false },
      { id: 'rostam',  name: 'رستم‌نژاد (پهلوان سیستان)', price: 350, skinColor: '#b57249', beardColor: '#241812', headgearColor: '#1a5a66', headgearStyle: 'kulah', hasBelt: false },
      { id: 'tiger',   name: 'ببر زاگرس (برنزه)', price: 650, skinColor: '#9e5d38', beardColor: '#14100e', headgearColor: '#d99b26', headgearStyle: 'band', hasBelt: false },
      { id: 'shah',    name: 'شاهنامه (کمربند قهرمانی)', price: 1200, skinColor: '#c98a5e', beardColor: '#2a2220', headgearColor: '#8a1414', headgearStyle: 'kulah', hasBelt: true }
    ],
    gloves: [
      { id: 'red',     name: 'دستکش چرمی یاقوتی', price: 0, color: '#a81c1c', cuff: '#d9a438' },
      { id: 'turq',    name: 'دستکش فیروزه‌ای اصفهان', price: 300, color: '#146b78', cuff: '#e5b94c' },
      { id: 'obsidian',name: 'دستکش سیاه فولادی', price: 550, color: '#22242a', cuff: '#c4302b' },
      { id: 'gold',    name: 'دستکش طلایی پهلوانی', price: 950, color: '#d9a632', cuff: '#fff1b8' }
    ],
    shorts: [
      { id: 'classic', name: 'تنبان زورخانه‌ای سنتی', price: 0, primary: '#163c48', accent: '#e2b144' },
      { id: 'termeh',  name: 'شورت ترمه یزدی', price: 400, primary: '#6e1620', accent: '#f0c452' },
      { id: 'royal',   name: 'شورت طلاکوب پوریایی', price: 850, primary: '#241438', accent: '#ffd25a' }
    ],
    upgrades: [
      { id: 'power',   name: 'قدرت مشت', desc: '+۱۲٪ خسارت ضربات', basePrice: 200, maxLevel: 5 },
      { id: 'speed',   name: 'سرعت و چابکی', desc: '+۱۰٪ سرعت ضربه و جاخالی', basePrice: 200, maxLevel: 5 },
      { id: 'stamina', name: 'استقامت و نفس', desc: '+۱۵٪ ظرفیت و بازیابی استقامت', basePrice: 200, maxLevel: 5 }
    ]
  };

  function defaultState() {
    return {
      darics: 250,
      unlockedStage: 0,
      highScore: 0,
      ownedSkins: ['classic'],
      ownedGloves: ['red'],
      ownedShorts: ['classic'],
      equippedSkin: 'classic',
      equippedGlove: 'red',
      equippedShorts: 'classic',
      upgrades: { power: 1, speed: 1, stamina: 1 }
    };
  }

  let state = defaultState();

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = Object.assign(defaultState(), parsed);
        if (!state.upgrades) state.upgrades = { power: 1, speed: 1, stamina: 1 };
      }
    } catch (e) {
      state = defaultState();
    }
    return state;
  }

  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function addDarics(amount) {
    state.darics = Math.max(0, state.darics + Math.floor(amount));
    save();
  }

  function unlockNextStage(clearedStageIndex) {
    if (clearedStageIndex + 1 > state.unlockedStage && clearedStageIndex + 1 < 5) {
      state.unlockedStage = clearedStageIndex + 1;
      save();
    }
  }

  function recordScore(score) {
    if (score > state.highScore) {
      state.highScore = Math.floor(score);
      save();
    }
  }

  function buyOrEquip(category, id) {
    const list = CATALOG[category];
    if (!list) return { ok: false, msg: 'آیتم نامعتبر' };
    const item = list.find(function (x) { return x.id === id; });
    if (!item) return { ok: false, msg: 'آیتم پیدا نشد' };

    if (category === 'upgrades') {
      const lvl = state.upgrades[id] || 1;
      if (lvl >= item.maxLevel) return { ok: false, msg: 'حداکثر سطح!' };
      const cost = item.basePrice * lvl;
      if (state.darics < cost) return { ok: false, msg: 'دریک کافی نیست!' };
      state.darics -= cost;
      state.upgrades[id] = lvl + 1;
      save();
      return { ok: true, msg: 'ارتقا انجام شد!' };
    }

    const ownedKey = category === 'skins' ? 'ownedSkins' : (category === 'gloves' ? 'ownedGloves' : 'ownedShorts');
    const eqKey = category === 'skins' ? 'equippedSkin' : (category === 'gloves' ? 'equippedGlove' : 'equippedShorts');

    if (state[ownedKey].indexOf(id) !== -1) {
      state[eqKey] = id;
      save();
      return { ok: true, msg: 'تجهیز شد!' };
    }

    if (state.darics < item.price) return { ok: false, msg: 'دریک کافی نیست!' };
    state.darics -= item.price;
    state[ownedKey].push(id);
    state[eqKey] = id;
    save();
    return { ok: true, msg: 'خریداری و تجهیز شد!' };
  }

  function getPlayerConfig() {
    const skin = CATALOG.skins.find(function (s) { return s.id === state.equippedSkin; }) || CATALOG.skins[0];
    const glove = CATALOG.gloves.find(function (g) { return g.id === state.equippedGlove; }) || CATALOG.gloves[0];
    const shorts = CATALOG.shorts.find(function (sh) { return sh.id === state.equippedShorts; }) || CATALOG.shorts[0];
    return {
      name: 'پهلوان آرمین',
      skinColor: skin.skinColor,
      beardColor: skin.beardColor,
      headgearStyle: skin.headgearStyle,
      headgearColor: skin.headgearColor,
      hasBelt: skin.hasBelt,
      gloveColor: glove.color,
      cuffColor: glove.cuff,
      shortsPrimary: shorts.primary,
      shortsAccent: shorts.accent,
      bulk: 1.02,
      scale: 1.0,
      stats: {
        powerMult: 1.0 + (state.upgrades.power - 1) * 0.12,
        speedMult: 1.0 + (state.upgrades.speed - 1) * 0.10,
        staminaMax: 100 + (state.upgrades.stamina - 1) * 15,
        staminaRegen: 18 + (state.upgrades.stamina - 1) * 3.0
      }
    };
  }

  load();

  return {
    CATALOG: CATALOG,
    getState: function () { return state; },
    addDarics: addDarics,
    unlockNextStage: unlockNextStage,
    recordScore: recordScore,
    buyOrEquip: buyOrEquip,
    getPlayerConfig: getPlayerConfig
  };
})();
