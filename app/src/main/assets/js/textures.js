/**
 * textures.js — Procedural PBR Texture & Environment Generator (100% Offline, <= 1024x1024)
 * Implements Principles:
 *  (1) Procedural Surface Noise (leather, sweaty skin, ring floor, Persian carpet, brick walls)
 *  (2) Normal Mapping (Sobel height-to-normal conversion for pores, leather grain, rug weave, floor cracks)
 *  (3) Roughness Maps (wet sweat & glossy leather low-roughness vs matte cloth & dry stone high-roughness)
 *  (4) Contact AO shadow textures
 *  (8) Procedural PMREM Sunset/Arena Environment Map for realistic metallic/clearcoat/floor reflections
 */
window.PBTextures = (function () {
  'use strict';

  const cache = {};

  function hash2D(x, y, seed) {
    let n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function valueNoise(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3.0 - 2.0 * fx);
    const uy = fy * fy * (3.0 - 2.0 * fy);
    const a = hash2D(ix, iy, seed);
    const b = hash2D(ix + 1, iy, seed);
    const c = hash2D(ix, iy + 1, seed);
    const d = hash2D(ix + 1, iy + 1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function fbm(x, y, seed, octaves) {
    let v = 0.0;
    let amp = 0.5;
    let freq = 1.0;
    for (let i = 0; i < octaves; i++) {
      v += amp * valueNoise(x * freq, y * freq, seed + i * 19.3);
      freq *= 2.02;
      amp *= 0.5;
    }
    return v;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function heightToNormalCanvas(heightData, w, h, strength) {
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      const ym = (y - 1 + h) % h;
      const yp = (y + 1) % h;
      for (let x = 0; x < w; x++) {
        const xm = (x - 1 + w) % w;
        const xp = (x + 1) % w;
        const tl = heightData[ym * w + xm];
        const t  = heightData[ym * w + x];
        const tr = heightData[ym * w + xp];
        const l  = heightData[y  * w + xm];
        const r  = heightData[y  * w + xp];
        const bl = heightData[yp * w + xm];
        const b  = heightData[yp * w + x];
        const br = heightData[yp * w + xp];
        const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const dz = 1.0;
        const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);
        const idx = (y * w + x) * 4;
        d[idx]     = Math.max(0, Math.min(255, ((-dx * invLen) * 0.5 + 0.5) * 255));
        d[idx + 1] = Math.max(0, Math.min(255, ((-dy * invLen) * 0.5 + 0.5) * 255));
        d[idx + 2] = Math.max(0, Math.min(255, ((dz * invLen) * 0.5 + 0.5) * 255));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function canvasToTex(canvas, isSRGB, repeatX, repeatY) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (repeatX || repeatY) tex.repeat.set(repeatX || 1, repeatY || 1);
    tex.encoding = isSRGB ? THREE.sRGBEncoding : THREE.LinearEncoding;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * 1. Sweaty Skin PBR Set (Albedo + Normal + Roughness)
   */
  function getSkinTextures(baseHex) {
    const key = 'skin_' + baseHex;
    if (cache[key]) return cache[key];
    const sz = 256;
    const colC = makeCanvas(sz, sz);
    const roughC = makeCanvas(sz, sz);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(sz, sz);
    const roughImg = roughCtx.createImageData(sz, sz);
    const heights = new Float32Array(sz * sz);

    const base = new THREE.Color(baseHex || '#c6865c');
    const br = base.r * 255, bg = base.g * 255, bb = base.b * 255;

    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const u = x / sz;
        const v = y / sz;
        // Micro skin pores + muscle tone variation + sweat patches
        const pore = valueNoise(u * 64, v * 64, 3.1);
        const grain = fbm(u * 14, v * 14, 7.7, 3);
        const sweatPatch = fbm(u * 5.5, v * 5.5, 21.4, 3);
        const crease = Math.sin(v * Math.PI * 12 + grain * 2.5) * 0.15;

        const h = pore * 0.35 + grain * 0.45 + crease * 0.2;
        heights[y * sz + x] = h;

        const shade = 0.88 + grain * 0.20 - (1.0 - pore) * 0.06;
        const idx = (y * sz + x) * 4;
        colImg.data[idx]     = Math.min(255, Math.max(0, br * shade));
        colImg.data[idx + 1] = Math.min(255, Math.max(0, bg * shade * 0.98));
        colImg.data[idx + 2] = Math.min(255, Math.max(0, bb * shade * 0.95));
        colImg.data[idx + 3] = 255;

        // Wet sweat regions = low roughness (~0.18), dry skin = ~0.55
        const rVal = sweatPatch > 0.56 ? (0.16 + pore * 0.10) : (0.42 + grain * 0.18);
        const rb = Math.floor(rVal * 255);
        roughImg.data[idx] = rb;
        roughImg.data[idx + 1] = rb;
        roughImg.data[idx + 2] = rb;
        roughImg.data[idx + 3] = 255;
      }
    }
    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normC = heightToNormalCanvas(heights, sz, sz, 2.2);

    const res = {
      map: canvasToTex(colC, true, 2, 2),
      normalMap: canvasToTex(normC, false, 2, 2),
      roughnessMap: canvasToTex(roughC, false, 2, 2)
    };
    cache[key] = res;
    return res;
  }

  /**
   * 2. Leather Glove PBR Set (Pebbled grain + stitched seams + glossy clearcoat roughness)
   */
  function getLeatherTextures(baseHex) {
    const key = 'leather_' + baseHex;
    if (cache[key]) return cache[key];
    const sz = 256;
    const colC = makeCanvas(sz, sz);
    const roughC = makeCanvas(sz, sz);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(sz, sz);
    const roughImg = roughCtx.createImageData(sz, sz);
    const heights = new Float32Array(sz * sz);

    const base = new THREE.Color(baseHex || '#9e1b1b');
    const br = base.r * 255, bg = base.g * 255, bb = base.b * 255;

    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const u = x / sz;
        const v = y / sz;
        const pebble = fbm(u * 38, v * 38, 11.2, 3);
        const wear = fbm(u * 8, v * 8, 42.1, 3);
        // Subtle stitched seam line
        const seamDist = Math.abs(v - 0.72);
        const seam = seamDist < 0.014 ? -0.45 : 0;
        const stitch = (seamDist < 0.025 && (x % 12) < 5) ? 0.35 : 0;

        const h = pebble * 0.65 + wear * 0.25 + seam + stitch;
        heights[y * sz + x] = h;

        const idx = (y * sz + x) * 4;
        const shade = 0.80 + pebble * 0.24 + (wear - 0.5) * 0.18;
        colImg.data[idx]     = Math.min(255, Math.max(0, br * shade + (stitch > 0 ? 40 : 0)));
        colImg.data[idx + 1] = Math.min(255, Math.max(0, bg * shade + (stitch > 0 ? 32 : 0)));
        colImg.data[idx + 2] = Math.min(255, Math.max(0, bb * shade + (stitch > 0 ? 18 : 0)));
        colImg.data[idx + 3] = 255;

        // Glossy leather (0.20 - 0.36) with rougher scuffs
        const rVal = 0.20 + (1.0 - pebble) * 0.14 + (seam < 0 ? 0.4 : 0);
        const rb = Math.min(255, Math.floor(rVal * 255));
        roughImg.data[idx] = rb;
        roughImg.data[idx + 1] = rb;
        roughImg.data[idx + 2] = rb;
        roughImg.data[idx + 3] = 255;
      }
    }
    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normC = heightToNormalCanvas(heights, sz, sz, 3.6);

    const res = {
      map: canvasToTex(colC, true, 2, 2),
      normalMap: canvasToTex(normC, false, 2, 2),
      roughnessMap: canvasToTex(roughC, false, 2, 2)
    };
    cache[key] = res;
    return res;
  }

  /**
   * 3. Zurkhaneh Shorts / Termeh Fabric PBR Set (Matte woven brocade + gold embroidery)
   */
  function getShortsTextures(primaryHex, accentHex) {
    const key = 'shorts_' + primaryHex + '_' + accentHex;
    if (cache[key]) return cache[key];
    const sz = 256;
    const colC = makeCanvas(sz, sz);
    const roughC = makeCanvas(sz, sz);
    const ctx = colC.getContext('2d');
    const rCtx = roughC.getContext('2d');
    const heights = new Float32Array(sz * sz);

    ctx.fillStyle = primaryHex || '#1b3b4b';
    ctx.fillRect(0, 0, sz, sz);

    // Traditional Persian geometric & paisley brocade bands
    ctx.strokeStyle = accentHex || '#e2b144';
    ctx.fillStyle = accentHex || '#e2b144';
    ctx.lineWidth = 4;
    ctx.fillRect(0, 8, sz, 14);
    ctx.fillRect(0, sz - 28, sz, 14);

    // Diamond motif row
    for (let x = 0; x < sz; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x + 16, 36);
      ctx.lineTo(x + 28, 52);
      ctx.lineTo(x + 16, 68);
      ctx.lineTo(x + 4, 52);
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x + 16, 128, 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + 16, sz - 72);
      ctx.lineTo(x + 28, sz - 54);
      ctx.lineTo(x + 16, sz - 36);
      ctx.lineTo(x + 4, sz - 54);
      ctx.closePath();
      ctx.stroke();
    }

    const img = ctx.getImageData(0, 0, sz, sz);
    const rImg = rCtx.createImageData(sz, sz);
    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const weave = ((x % 4 < 2) ^ (y % 4 < 2)) ? 0.14 : -0.08;
        const n = valueNoise(x * 0.25, y * 0.25, 9.1);
        const idx = (y * sz + x) * 4;
        const lum = (img.data[idx] + img.data[idx + 1] + img.data[idx + 2]) / 765;
        heights[y * sz + x] = 0.5 + weave + n * 0.18 + lum * 0.2;

        // Cloth is matte (0.82-0.94), gold embroidery slightly shinier (0.38)
        const isGold = img.data[idx] > 170 && img.data[idx + 1] > 130;
        const rv = isGold ? 96 : Math.floor((0.82 + n * 0.12) * 255);
        rImg.data[idx] = rv;
        rImg.data[idx + 1] = rv;
        rImg.data[idx + 2] = rv;
        rImg.data[idx + 3] = 255;

        const m = 0.92 + weave * 0.4 + (n - 0.5) * 0.1;
        img.data[idx]     = Math.min(255, Math.max(0, img.data[idx] * m));
        img.data[idx + 1] = Math.min(255, Math.max(0, img.data[idx + 1] * m));
        img.data[idx + 2] = Math.min(255, Math.max(0, img.data[idx + 2] * m));
      }
    }
    ctx.putImageData(img, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const normC = heightToNormalCanvas(heights, sz, sz, 2.8);

    const res = {
      map: canvasToTex(colC, true, 1, 1),
      normalMap: canvasToTex(normC, false, 1, 1),
      roughnessMap: canvasToTex(roughC, false, 1, 1)
    };
    cache[key] = res;
    return res;
  }

  /**
   * 4. Intricate Persian Carpet (فرش ایرانی لچک و ترنج) — 512x512 with woven normal & matte wool roughness
   */
  function getPersianCarpetTextures(theme) {
    const key = 'carpet_' + (theme || 'crimson');
    if (cache[key]) return cache[key];
    const sz = 512;
    const colC = makeCanvas(sz, sz);
    const roughC = makeCanvas(sz, sz);
    const ctx = colC.getContext('2d');
    const rCtx = roughC.getContext('2d');
    const heights = new Float32Array(sz * sz);

    const pal = theme === 'turquoise'
      ? { bg: '#103c44', border: '#8c1d18', gold: '#e3b24a', cream: '#f0dfba', inner: '#1c5c66' }
      : theme === 'royal'
      ? { bg: '#261438', border: '#9c2222', gold: '#f2c249', cream: '#f6e7c1', inner: '#3d1e54' }
      : { bg: '#7b1718', border: '#13313d', gold: '#e0ad42', cream: '#efe0be', inner: '#941f20' };

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, sz, sz);

    // Multi-frame ornate Persian border
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, sz - 28, sz - 28);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 28;
    ctx.strokeRect(36, 36, sz - 72, sz - 72);
    ctx.strokeStyle = pal.cream;
    ctx.lineWidth = 4;
    ctx.strokeRect(52, 52, sz - 104, sz - 104);
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 5;
    ctx.strokeRect(62, 62, sz - 124, sz - 124);

    // Border repeating floral medallions
    ctx.fillStyle = pal.gold;
    for (let i = 36; i <= sz - 36; i += 28) {
      ctx.beginPath(); ctx.arc(i, 36, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(i, sz - 36, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(36, i, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(sz - 36, i, 6, 0, Math.PI * 2); ctx.fill();
    }

    // Corner spandrels (لچک)
    const corners = [[66, 66], [sz - 66, 66], [66, sz - 66], [sz - 66, sz - 66]];
    for (let i = 0; i < corners.length; i++) {
      ctx.fillStyle = pal.border;
      ctx.beginPath();
      ctx.arc(corners[i][0], corners[i][1], 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Central Toranj (ترنج) medallion
    const cx = sz / 2, cy = sz / 2;
    ctx.save();
    ctx.translate(cx, cy);
    for (let layer = 0; layer < 3; layer++) {
      const r = 128 - layer * 34;
      ctx.fillStyle = layer === 0 ? pal.border : (layer === 1 ? pal.gold : pal.inner);
      ctx.beginPath();
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const rad = (a % 2 === 0) ? r : r * 0.78;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.cream;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    // Inner 8-point Persian star
    ctx.fillStyle = pal.cream;
    ctx.beginPath();
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const rad = (a % 2 === 0) ? 30 : 14;
      if (a === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Apply wool knot noise + weave height map
    const img = ctx.getImageData(0, 0, sz, sz);
    const rImg = rCtx.createImageData(sz, sz);
    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const knot = ((x & 1) ? 0.12 : -0.06) + ((y & 1) ? 0.08 : -0.04);
        const wool = valueNoise(x * 0.35, y * 0.35, 17.5);
        const wear = fbm(x * 0.02, y * 0.02, 5.4, 3);
        const idx = (y * sz + x) * 4;
        heights[y * sz + x] = 0.5 + knot + wool * 0.35;

        const m = 0.85 + wool * 0.22 + (wear - 0.5) * 0.16;
        img.data[idx]     = Math.min(255, Math.max(0, img.data[idx] * m));
        img.data[idx + 1] = Math.min(255, Math.max(0, img.data[idx + 1] * m));
        img.data[idx + 2] = Math.min(255, Math.max(0, img.data[idx + 2] * m));

        // Matte wool rug: high roughness 0.85-0.96
        const rv = Math.floor((0.86 + wool * 0.10) * 255);
        rImg.data[idx] = rv;
        rImg.data[idx + 1] = rv;
        rImg.data[idx + 2] = rv;
        rImg.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const normC = heightToNormalCanvas(heights, sz, sz, 3.0);

    const res = {
      map: canvasToTex(colC, true, 1, 1),
      normalMap: canvasToTex(normC, false, 1, 1),
      roughnessMap: canvasToTex(roughC, false, 1, 1)
    };
    cache[key] = res;
    return res;
  }

  /**
   * 5. Polished Stone / Wood Ring Floor PBR Set (Cracks + Grain + Specular Roughness Variation)
   */
  function getFloorTextures(style) {
    const key = 'floor_' + (style || 'wood');
    if (cache[key]) return cache[key];
    const sz = 512;
    const colC = makeCanvas(sz, sz);
    const roughC = makeCanvas(sz, sz);
    const ctx = colC.getContext('2d');
    const rCtx = roughC.getContext('2d');
    const colImg = ctx.createImageData(sz, sz);
    const rImg = rCtx.createImageData(sz, sz);
    const heights = new Float32Array(sz * sz);

    const isStone = style === 'stone' || style === 'persepolis';
    const isModern = style === 'modern';

    for (let y = 0; y < sz; y++) {
      for (let x = 0; x < sz; x++) {
        const u = x / sz;
        const v = y / sz;
        const idx = (y * sz + x) * 4;
        let r, g, b, h, rough;

        if (isStone) {
          const tileX = (x % 128);
          const tileY = (y % 128);
          const grout = (tileX < 3 || tileY < 3) ? -0.55 : 0;
          const n = fbm(u * 12, v * 12, 33.1, 4);
          const crack = Math.abs(fbm(u * 9, v * 9, 88.2, 3) - 0.5) < 0.015 ? -0.4 : 0;
          h = 0.5 + n * 0.35 + grout + crack;
          const base = style === 'persepolis' ? [168, 138, 104] : [132, 114, 96];
          const s = 0.78 + n * 0.36 + grout * 0.35 + crack * 0.25;
          r = base[0] * s; g = base[1] * s; b = base[2] * s;
          // Polished stone tiles glossy (0.22-0.38), grout & cracks rough (0.85)
          rough = (grout < 0 || crack < 0) ? 0.88 : (0.20 + n * 0.22);
        } else if (isModern) {
          const n = fbm(u * 20, v * 20, 14.2, 3);
          const weave = ((x % 6 < 3) ? 0.05 : -0.05);
          h = 0.5 + n * 0.25 + weave;
          const s = 0.85 + n * 0.22;
          r = 34 * s; g = 42 * s; b = 56 * s;
          rough = 0.24 + n * 0.18;
        } else {
          // Polished walnut/cedar Zurkhaneh timber planks
          const plankY = y % 64;
          const plankId = Math.floor(y / 64);
          const seam = (plankY < 2) ? -0.5 : 0;
          const grain = fbm(u * 4 + plankId * 3.1, v * 36, 12.7, 3);
          const sheen = fbm(u * 6, v * 6, 44.3, 3);
          h = 0.5 + grain * 0.25 + seam;
          const tone = 0.82 + (plankId % 3) * 0.08 + grain * 0.22 + seam * 0.4;
          r = 112 * tone; g = 68 * tone; b = 38 * tone;
          rough = seam < 0 ? 0.90 : (0.16 + sheen * 0.22);
        }

        heights[y * sz + x] = h;
        colImg.data[idx]     = Math.min(255, Math.max(0, r));
        colImg.data[idx + 1] = Math.min(255, Math.max(0, g));
        colImg.data[idx + 2] = Math.min(255, Math.max(0, b));
        colImg.data[idx + 3] = 255;

        const rb = Math.min(255, Math.max(0, Math.floor(rough * 255)));
        rImg.data[idx] = rb;
        rImg.data[idx + 1] = rb;
        rImg.data[idx + 2] = rb;
        rImg.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(colImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const normC = heightToNormalCanvas(heights, sz, sz, 3.2);

    const res = {
      map: canvasToTex(colC, true, 3, 3),
      normalMap: canvasToTex(normC, false, 3, 3),
      roughnessMap: canvasToTex(roughC, false, 3, 3)
    };
    cache[key] = res;
    return res;
  }

  /**
   * 6. Zurkhaneh Persian Brick & Turquoise Tile Wall PBR Set
   */
  function getWallTextures(style) {
    const key = 'wall_' + (style || 'zurkhaneh');
    if (cache[key]) return cache[key];
    const sz = 256;
    const colC = makeCanvas(sz, sz);
    const roughC = makeCanvas(sz, sz);
    const ctx = colC.getContext('2d');
    const rCtx = roughC.getContext('2d');
    const colImg = ctx.createImageData(sz, sz);
    const rImg = rCtx.createImageData(sz, sz);
    const heights = new Float32Array(sz * sz);

    for (let y = 0; y < sz; y++) {
      const row = Math.floor(y / 32);
      const offset = (row % 2) * 32;
      const isTileBand = (row === 2 || row === 5);
      for (let x = 0; x < sz; x++) {
        const bx = (x + offset) % 64;
        const by = y % 32;
        const mortar = (bx < 3 || by < 3);
        const n = fbm(x * 0.08, y * 0.08, 61.2, 3);
        const idx = (y * sz + x) * 4;
        heights[y * sz + x] = mortar ? 0.15 : (0.6 + n * 0.35);

        let r, g, b, rough;
        if (mortar) {
          r = 95; g = 82; b = 68; rough = 0.94;
        } else if (isTileBand && style !== 'persepolis') {
          // Glazed Persian Turquoise Tilework (کاشی فیروزه‌ای)
          r = 24 + n * 25; g = 132 + n * 40; b = 148 + n * 35; rough = 0.22;
        } else if (style === 'modern') {
          r = 44 + n * 20; g = 48 + n * 20; b = 62 + n * 24; rough = 0.65;
        } else {
          // Terracotta / Sandstone brick
          r = 148 + n * 42; g = 104 + n * 32; b = 72 + n * 24; rough = 0.84;
        }
        colImg.data[idx]     = Math.min(255, r);
        colImg.data[idx + 1] = Math.min(255, g);
        colImg.data[idx + 2] = Math.min(255, b);
        colImg.data[idx + 3] = 255;

        const rb = Math.floor(rough * 255);
        rImg.data[idx] = rb; rImg.data[idx + 1] = rb; rImg.data[idx + 2] = rb; rImg.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(colImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);
    const normC = heightToNormalCanvas(heights, sz, sz, 3.4);

    const res = {
      map: canvasToTex(colC, true, 4, 2),
      normalMap: canvasToTex(normC, false, 4, 2),
      roughnessMap: canvasToTex(roughC, false, 4, 2)
    };
    cache[key] = res;
    return res;
  }

  /**
   * 7. Contact AO Soft Shadow Texture (under feet, gloves, ropes)
   */
  function getContactShadowTexture() {
    if (cache.contactAO) return cache.contactAO;
    const sz = 128;
    const c = makeCanvas(sz, sz);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(sz / 2, sz / 2, 4, sz / 2, sz / 2, sz / 2);
    g.addColorStop(0.0, 'rgba(0,0,0,0.72)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.38)');
    g.addColorStop(0.8, 'rgba(0,0,0,0.10)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, sz, sz);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    cache.contactAO = tex;
    return tex;
  }

  /**
   * 8. Procedural Equirectangular Sunset / Zurkhaneh Arena Environment Map for PMREM Reflections
   */
  function createArenaEnvMap(renderer, sunsetTintHex) {
    const key = 'env_' + (sunsetTintHex || '#ff9442');
    if (cache[key]) return cache[key];
    const w = 512, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');

    // Warm sunset sky to dark polished arena bounce
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#1a1122');
    grad.addColorStop(0.32, '#5c2618');
    grad.addColorStop(0.48, sunsetTintHex || '#ff9848');
    grad.addColorStop(0.55, '#3b1e14');
    grad.addColorStop(1.0, '#0d0908');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Bright low sunset sun disk
    const sunG = ctx.createRadialGradient(w * 0.25, h * 0.44, 2, w * 0.25, h * 0.44, 58);
    sunG.addColorStop(0.0, 'rgba(255,248,220,1.0)');
    sunG.addColorStop(0.35, 'rgba(255,180,85,0.85)');
    sunG.addColorStop(1.0, 'rgba(255,120,40,0.0)');
    ctx.fillStyle = sunG;
    ctx.fillRect(0, 0, w, h);

    // Overhead ring spotlights (for sharp clearcoat highlights on skin, gloves & belt)
    const spots = [0.15, 0.42, 0.65, 0.88];
    for (let i = 0; i < spots.length; i++) {
      const sg = ctx.createRadialGradient(w * spots[i], h * 0.16, 1, w * spots[i], h * 0.16, 26);
      sg.addColorStop(0.0, 'rgba(255,245,230,0.95)');
      sg.addColorStop(0.45, 'rgba(255,210,150,0.4)');
      sg.addColorStop(1.0, 'rgba(255,180,100,0.0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);
    }

    const eqTex = new THREE.CanvasTexture(c);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.encoding = THREE.sRGBEncoding;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(eqTex);
    eqTex.dispose();
    pmrem.dispose();

    cache[key] = envRT.texture;
    return envRT.texture;
  }

  return {
    getSkinTextures: getSkinTextures,
    getLeatherTextures: getLeatherTextures,
    getShortsTextures: getShortsTextures,
    getPersianCarpetTextures: getPersianCarpetTextures,
    getFloorTextures: getFloorTextures,
    getWallTextures: getWallTextures,
    getContactShadowTexture: getContactShadowTexture,
    createArenaEnvMap: createArenaEnvMap
  };
})();
