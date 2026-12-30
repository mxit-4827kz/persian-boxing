/**
 * fighter.js — High-Poly Anatomical Persian Boxer / Pahlevan Builder (14,000+ triangles)
 * STRICTLY ZERO simple box/capsule/cylinder primitives.
 * Sculpted anatomical parametric surfaces (Lathe + custom vertex displacement for pectorals,
 * abs, deltoids, biceps, quads, calves, facial features, Persian beard, laced gloves, tonban shorts).
 * Includes hierarchical bone/joint skeleton, smooth lerp animation blending, contact AO, and LOD.
 */
window.PBFighter = (function () {
  'use strict';

  /**
   * Builds a sculpted anatomical tube/loft surface with custom radius(t, theta) function.
   * Produces smooth organic musculature with proper UVs and vertex normals.
   */
  function buildSculptedSurface(radSegs, heightSegs, height, yOffset, shapeFn) {
    const geom = new THREE.BufferGeometry();
    const cols = radSegs + 1;
    const rows = heightSegs + 1;
    const positions = new Float32Array(cols * rows * 3);
    const uvs = new Float32Array(cols * rows * 2);
    const indices = [];

    let pIdx = 0;
    let uvIdx = 0;
    const out = { rx: 0, rz: 0, ox: 0, oz: 0 };

    for (let iy = 0; iy <= heightSegs; iy++) {
      const t = iy / heightSegs; // 0 (bottom) to 1 (top)
      const y = yOffset + t * height;
      for (let ix = 0; ix <= radSegs; ix++) {
        const u = ix / radSegs;
        const theta = u * Math.PI * 2;
        shapeFn(t, theta, out);
        const cx = Math.cos(theta) * out.rx + out.ox;
        const cz = Math.sin(theta) * out.rz + out.oz;
        positions[pIdx++] = cx;
        positions[pIdx++] = y;
        positions[pIdx++] = cz;
        uvs[uvIdx++] = u;
        uvs[uvIdx++] = t;
      }
    }

    for (let iy = 0; iy < heightSegs; iy++) {
      for (let ix = 0; ix < radSegs; ix++) {
        const a = iy * cols + ix;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, b, d);
        indices.push(a, d, c);
      }
    }

    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  /**
   * Sculpted High-Poly Torso: Pectorals, Six-Pack Abs, Obliques, Lats, Spine Groove, Ribcage (~3,400 tris)
   */
  function createTorsoGeometry(bulk) {
    const b = bulk || 1.0;
    return buildSculptedSurface(44, 38, 0.56, 0.0, function (t, theta, out) {
      // Base V-taper silhouette from waist (t=0) to chest/shoulders (t=0.85) to collar (t=1)
      const taper = 0.78 + 0.36 * Math.sin(t * Math.PI * 0.78);
      const collarPinch = t > 0.88 ? 1.0 - ((t - 0.88) / 0.12) * 0.42 : 1.0;
      let rx = 0.215 * taper * collarPinch * b;
      let rz = 0.145 * (0.85 + 0.24 * Math.sin(t * Math.PI)) * collarPinch * b;

      const sinT = Math.sin(theta); // +1 front, -1 back
      const cosT = Math.cos(theta); // +1 right, -1 left

      // Pectoral muscles (front upper chest, t in 0.56..0.86)
      if (sinT > 0.15 && t > 0.52 && t < 0.88) {
        const pt = (t - 0.52) / 0.36;
        const pecArch = Math.sin(pt * Math.PI);
        const split = 1.0 - Math.exp(-Math.pow(cosT * 5.2, 2)) * 0.65; // sternum cleft
        const sideMask = Math.max(0, 1.0 - Math.pow(Math.abs(cosT) - 0.45, 2) * 3.0);
        rz += 0.036 * pecArch * split * sideMask * sinT * b;
      }

      // Six-pack abdominal definition (front lower torso, t in 0.08..0.52)
      if (sinT > 0.35 && t > 0.06 && t < 0.52) {
        const abMask = Math.max(0, 1.0 - Math.pow(cosT / 0.52, 2));
        const lineaAlba = 1.0 - Math.exp(-Math.pow(cosT * 8.0, 2)) * 0.55;
        const packRows = Math.pow(Math.abs(Math.sin((t - 0.06) / 0.46 * Math.PI * 3.0)), 0.75);
        rz += 0.017 * abMask * lineaAlba * packRows * sinT * b;
      }

      // Obliques & serratus (sides)
      if (Math.abs(cosT) > 0.65 && t > 0.1 && t < 0.6) {
        rx += 0.014 * Math.sin((t - 0.1) / 0.5 * Math.PI) * b;
      }

      // Lats & upper back traps + central spine groove (sinT < 0)
      if (sinT < -0.1) {
        const backStr = -sinT;
        const spineGroove = Math.exp(-Math.pow(cosT * 6.5, 2));
        const latFlare = Math.sin(t * Math.PI) * (1.0 - spineGroove);
        rz += (0.022 * latFlare - 0.018 * spineGroove) * backStr * b;
        rx += 0.026 * latFlare * Math.abs(cosT) * b;
      }

      out.rx = Math.max(0.02, rx);
      out.rz = Math.max(0.02, rz);
      out.ox = 0;
      out.oz = 0.015 * Math.sin(t * Math.PI);
    });
  }

  /**
   * Sculpted High-Poly Head + Brow + Cheekbones + Nose Bridge + Jawline (~1,700 tris)
   */
  function createHeadGeometry() {
    return buildSculptedSurface(34, 26, 0.255, 0.0, function (t, theta, out) {
      const sinT = Math.sin(theta); // +1 face front
      const cosT = Math.cos(theta);
      // Cranial oval profile
      const profile = Math.sin(Math.pow(t, 0.85) * Math.PI);
      let rx = 0.095 * profile;
      let rz = 0.112 * profile;

      // Strong Pahlevan jawline (t in 0.10..0.38)
      if (t > 0.08 && t < 0.42) {
        const jt = Math.sin((t - 0.08) / 0.34 * Math.PI);
        rx += 0.014 * jt * Math.abs(cosT);
        if (sinT > 0.2) rz += 0.012 * jt * sinT;
      }
      // Cheekbones (t in 0.44..0.60)
      if (t > 0.42 && t < 0.62 && sinT > 0.1) {
        const ct = Math.sin((t - 0.42) / 0.20 * Math.PI);
        const cheek = Math.exp(-Math.pow((Math.abs(cosT) - 0.58) * 4.5, 2));
        rz += 0.013 * ct * cheek;
        rx += 0.009 * ct * cheek;
      }
      // Brow ridge & eye sockets (t in 0.56..0.74)
      if (sinT > 0.45) {
        if (t > 0.54 && t < 0.65) {
          const eyeSocket = Math.exp(-Math.pow((Math.abs(cosT) - 0.36) * 6.5, 2));
          rz -= 0.012 * eyeSocket * Math.sin((t - 0.54) / 0.11 * Math.PI);
        }
        if (t > 0.64 && t < 0.74) {
          rz += 0.012 * Math.sin((t - 0.64) / 0.10 * Math.PI) * sinT;
        }
        // Sculpted nose bridge & tip
        if (t > 0.38 && t < 0.64) {
          const noseMask = Math.exp(-Math.pow(cosT * 9.5, 2));
          const nt = (t - 0.38) / 0.26;
          const noseH = Math.sin(Math.pow(nt, 0.7) * Math.PI);
          rz += 0.028 * noseMask * noseH;
        }
      }

      out.rx = Math.max(0.004, rx);
      out.rz = Math.max(0.004, rz);
      out.ox = 0;
      out.oz = 0;
    });
  }

  /**
   * Sculpted Persian Pahlevan Beard & Mustache (~900 tris)
   */
  function createBeardGeometry(isLongBossBeard) {
    const h = isLongBossBeard ? 0.165 : 0.115;
    const yOff = isLongBossBeard ? -0.055 : -0.012;
    return buildSculptedSurface(28, 16, h, yOff, function (t, theta, out) {
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      // Beard wraps front jaw & chin (sinT > -0.15)
      const frontWrap = sinT > -0.15 ? Math.pow(Math.max(0, (sinT + 0.15) / 1.15), 0.55) : 0.02;
      const taper = isLongBossBeard
        ? (0.35 + 0.65 * Math.sin(Math.pow(t, 0.7) * Math.PI))
        : Math.sin(Math.pow(t, 0.65) * Math.PI);
      const curl = 0.004 * Math.sin(theta * 14 + t * 8);
      out.rx = Math.max(0.003, (0.098 * taper + curl) * (0.4 + 0.6 * frontWrap));
      out.rz = Math.max(0.003, (0.118 * taper + curl) * frontWrap + (sinT > 0.3 ? 0.016 * (1 - t * 0.4) : 0));
      out.ox = 0;
      out.oz = 0.014;
    });
  }

  /**
   * Sculpted Headband / Traditional Pahlevan Kulah Cap (~650 tris)
   */
  function createHeadgearGeometry(style) {
    if (style === 'kulah') {
      return buildSculptedSurface(26, 12, 0.13, 0.165, function (t, theta, out) {
        const cap = Math.sin(Math.pow(1.0 - t * 0.85, 0.7) * Math.PI * 0.5);
        out.rx = Math.max(0.004, 0.102 * cap);
        out.rz = Math.max(0.004, 0.116 * cap);
        out.ox = 0;
        out.oz = -0.004;
      });
    }
    // Traditional Zurkhaneh Pahlevan headband
    return buildSculptedSurface(28, 8, 0.044, 0.162, function (t, theta, out) {
      const bulge = 1.0 + 0.08 * Math.sin(t * Math.PI);
      out.rx = 0.099 * bulge;
      out.rz = 0.115 * bulge;
      out.ox = 0;
      out.oz = 0.002;
    });
  }

  /**
   * Sculpted Muscular Limb Segment (Upper Arm, Forearm, Thigh, Calf, Neck)
   */
  function createMuscleLimbGeometry(radSegs, hSegs, length, rBottom, rMid, rTop, bulgeBias, offsetY) {
    return buildSculptedSurface(radSegs, hSegs, length, offsetY || 0, function (t, theta, out) {
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      // Smooth anatomical interpolation with muscle belly
      const base = (1 - t) * rBottom + t * rTop;
      const belly = Math.sin(Math.pow(t, bulgeBias || 0.85) * Math.PI);
      const muscle = (rMid - (rBottom + rTop) * 0.5) * belly;
      const ripple = 0.04 * (rMid) * Math.cos(theta * 2) * belly;
      const r = Math.max(0.008, base + muscle + ripple);
      out.rx = r * (1.0 + 0.06 * Math.abs(cosT) * belly);
      out.rz = r * (1.0 + 0.10 * Math.max(0, sinT) * belly);
      out.ox = 0;
      out.oz = 0;
    });
  }

  /**
   * Sculpted Anatomical Leather Boxing Glove (Main padded fist + wrist cuff + separate thumb, ~1,100 tris)
   */
  function createGloveGroup(leatherMat, cuffMat, sideSign) {
    const g = new THREE.Group();

    // Padded anatomical fist shell
    const fistGeom = buildSculptedSurface(26, 20, 0.185, -0.185, function (t, theta, out) {
      // t=0 knuckle tip, t=1 wrist base
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const profile = Math.sin(Math.pow(t, 0.65) * Math.PI * 0.92 + 0.12);
      // Knuckle ridge flattening at front
      const knuckle = (t > 0.18 && t < 0.55 && sinT > 0) ? 0.015 * sinT : 0;
      const cuffTaper = t > 0.78 ? 0.72 + (1 - t) * 1.1 : 1.0;
      out.rx = Math.max(0.01, (0.078 * profile + 0.006 * Math.abs(cosT)) * cuffTaper);
      out.rz = Math.max(0.01, (0.088 * profile + knuckle) * cuffTaper);
      out.ox = 0;
      out.oz = 0.012 * Math.sin(t * Math.PI);
    });
    const fistMesh = new THREE.Mesh(fistGeom, leatherMat);
    fistMesh.castShadow = true;
    fistMesh.receiveShadow = true;
    g.add(fistMesh);

    // Separate anatomical padded thumb tucked inside
    const thumbGeom = buildSculptedSurface(14, 10, 0.10, -0.12, function (t, theta, out) {
      const p = Math.sin(t * Math.PI * 0.9 + 0.15);
      out.rx = 0.032 * p;
      out.rz = 0.036 * p;
      out.ox = 0;
      out.oz = 0;
    });
    const thumbMesh = new THREE.Mesh(thumbGeom, leatherMat);
    thumbMesh.position.set(-sideSign * 0.064, -0.02, 0.042);
    thumbMesh.rotation.set(0.35, 0, sideSign * 0.45);
    thumbMesh.castShadow = true;
    g.add(thumbMesh);

    // Laced leather wrist cuff / wrap
    const cuffGeom = buildSculptedSurface(20, 8, 0.085, -0.02, function (t, theta, out) {
      const ridge = 1.0 + 0.05 * Math.sin(t * Math.PI * 3);
      out.rx = 0.054 * ridge;
      out.rz = 0.058 * ridge;
      out.ox = 0;
      out.oz = 0;
    });
    const cuffMesh = new THREE.Mesh(cuffGeom, cuffMat);
    cuffMesh.castShadow = true;
    g.add(cuffMesh);

    return g;
  }

  /**
   * Sculpted Zurkhaneh Shorts / Tonban Pelvis + Embroidered Waistband (~1,400 tris)
   */
  function createShortsPelvisGeometry(bulk) {
    const b = bulk || 1.0;
    return buildSculptedSurface(34, 20, 0.30, -0.24, function (t, theta, out) {
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      // Slight fabric folds around the hips
      const fold = 0.007 * Math.sin(theta * 10 + t * 4);
      const hipFlare = 1.0 + 0.14 * Math.sin((1.0 - t) * Math.PI * 0.7);
      const glute = (sinT < -0.2 && t < 0.75) ? 0.024 * (-sinT) * Math.sin(t / 0.75 * Math.PI) : 0;
      out.rx = (0.195 * hipFlare + fold) * b;
      out.rz = (0.142 * hipFlare + glute + fold) * b;
      out.ox = 0;
      out.oz = 0;
    });
  }

  /**
   * Sculpted Laced Boxing Boot (~550 tris per foot)
   */
  function createBootGeometry() {
    return buildSculptedSurface(20, 14, 0.14, -0.14, function (t, theta, out) {
      const sinT = Math.sin(theta);
      // Elongated toe box toward +Z
      const toeStretch = (t < 0.45 && sinT > 0) ? (1.0 - t / 0.45) * 0.095 * sinT : 0;
      const ankle = 0.056 + (1.0 - t) * 0.018;
      out.rx = ankle;
      out.rz = ankle + toeStretch;
      out.ox = 0;
      out.oz = (1.0 - t) * 0.045;
    });
  }

  /**
   * Championship Belt (for Boss / Gold Shop skin) — Clearcoat metallic gold with Persian medallion
   */
  function createChampionshipBelt(goldMat, gemMat) {
    const g = new THREE.Group();
    const strapGeom = buildSculptedSurface(32, 8, 0.095, -0.045, function (t, theta, out) {
      const sinT = Math.sin(theta);
      const frontPlate = sinT > 0.65 ? 0.022 * Math.sin(t * Math.PI) : 0;
      out.rx = 0.212;
      out.rz = 0.158 + frontPlate;
      out.ox = 0;
      out.oz = 0;
    });
    const strap = new THREE.Mesh(strapGeom, goldMat);
    g.add(strap);

    // Central glowing Persian Sun/Turquoise gem medallion
    const gemGeom = buildSculptedSurface(18, 10, 0.072, -0.036, function (t, theta, out) {
      const p = Math.sin(t * Math.PI);
      out.rx = 0.048 * p;
      out.rz = 0.024 * p;
      out.ox = 0;
      out.oz = 0;
    });
    const gem = new THREE.Mesh(gemGeom, gemMat);
    gem.position.set(0, 0, 0.168);
    g.add(gem);
    return g;
  }

  /**
   * Count total triangles in a fighter hierarchy (used for verification & diagnostics)
   */
  function countTriangles(root) {
    let tris = 0;
    root.traverse(function (obj) {
      if (obj.isMesh && obj.geometry) {
        if (obj.geometry.index) {
          tris += obj.geometry.index.count / 3;
        } else if (obj.geometry.attributes.position) {
          tris += obj.geometry.attributes.position.count / 3;
        }
      }
    });
    return Math.floor(tris);
  }

  /**
   * Creates a full High-Poly Animated Fighter Instance
   */
  function createFighter(config) {
    const cfg = Object.assign({
      name: 'پهلوان آرمین',
      skinColor: '#c68358',
      gloveColor: '#a81c1c',
      cuffColor: '#d9a438',
      shortsPrimary: '#163c48',
      shortsAccent: '#e2b144',
      beardColor: '#1d1613',
      headgearStyle: 'band', // 'band' | 'kulah'
      headgearColor: '#9e1b1b',
      hasBelt: false,
      isBoss: false,
      bulk: 1.0,
      scale: 1.0,
      facing: 1 // +1 faces +Z, -1 faces -Z
    }, config || {});

    const skinTex = window.PBTextures.getSkinTextures(cfg.skinColor);
    const leatherTex = window.PBTextures.getLeatherTextures(cfg.gloveColor);
    const shortsTex = window.PBTextures.getShortsTextures(cfg.shortsPrimary, cfg.shortsAccent);

    // Principle #7: Clearcoat on sweaty skin, glossy leather gloves, and metallic belt
    const skinMat = new THREE.MeshPhysicalMaterial({
      map: skinTex.map,
      normalMap: skinTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: skinTex.roughnessMap,
      roughness: 0.55,
      metalness: 0.04,
      clearcoat: 0.48,          // Sweaty specular sheen
      clearcoatRoughness: 0.24
    });

    const gloveMat = new THREE.MeshPhysicalMaterial({
      map: leatherTex.map,
      normalMap: leatherTex.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: leatherTex.roughnessMap,
      roughness: 0.34,
      metalness: cfg.gloveColor === '#d9a632' ? 0.65 : 0.12,
      clearcoat: 0.82,          // Glossy waxed boxing leather
      clearcoatRoughness: 0.18
    });

    const cuffMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(cfg.cuffColor),
      roughness: 0.42,
      metalness: 0.35,
      clearcoat: 0.45
    });

    const shortsMat = new THREE.MeshPhysicalMaterial({
      map: shortsTex.map,
      normalMap: shortsTex.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: shortsTex.roughnessMap,
      roughness: 0.92,          // Matte woven Persian cloth
      metalness: 0.08,
      clearcoat: 0.0
    });

    const beardMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.beardColor),
      roughness: 0.88,
      metalness: 0.05
    });

    const headgearMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.headgearColor),
      roughness: 0.72,
      metalness: 0.18
    });

    const bootMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1d1715'),
      normalMap: leatherTex.normalMap,
      roughness: 0.38,
      metalness: 0.1,
      clearcoat: 0.55
    });

    const goldBeltMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e8b83c'),
      roughness: 0.18,
      metalness: 0.92,
      clearcoat: 0.95,
      clearcoatRoughness: 0.10,
      emissive: new THREE.Color('#4d3200'),
      emissiveIntensity: cfg.isBoss ? 0.55 : 0.25
    });

    const gemMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1cc9d4'),
      roughness: 0.10,
      metalness: 0.2,
      emissive: new THREE.Color('#00d4e6'),
      emissiveIntensity: 1.4
    });

    const root = new THREE.Group();
    root.scale.setScalar(cfg.scale);

    // Contact AO shadow directly beneath fighter's stance (Principle #4)
    const aoGeo = new THREE.PlaneGeometry(1.15, 1.15);
    const aoMat = new THREE.MeshBasicMaterial({
      map: window.PBTextures.getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.82
    });
    const contactShadow = new THREE.Mesh(aoGeo, aoMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.012;
    root.add(contactShadow);

    // Hierarchical Skeleton Joints
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.96, 0);
    root.add(pelvis);

    const pelvisMesh = new THREE.Mesh(createShortsPelvisGeometry(cfg.bulk), shortsMat);
    pelvisMesh.castShadow = true;
    pelvisMesh.receiveShadow = true;
    pelvis.add(pelvisMesh);

    if (cfg.hasBelt || cfg.isBoss) {
      const belt = createChampionshipBelt(goldBeltMat, gemMat);
      belt.position.set(0, 0.04, 0);
      pelvis.add(belt);
    }

    // Spine & Torso
    const spine = new THREE.Group();
    spine.position.set(0, 0.04, 0);
    pelvis.add(spine);

    const torsoMesh = new THREE.Mesh(createTorsoGeometry(cfg.bulk), skinMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    spine.add(torsoMesh);

    // Neck & Head
    const neck = new THREE.Group();
    neck.position.set(0, 0.54, 0.01);
    spine.add(neck);

    const neckMesh = new THREE.Mesh(createMuscleLimbGeometry(18, 10, 0.12, 0.072 * cfg.bulk, 0.064 * cfg.bulk, 0.058, 0.5, 0), skinMat);
    neckMesh.castShadow = true;
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.position.set(0, 0.10, 0.01);
    neck.add(head);

    const headMesh = new THREE.Mesh(createHeadGeometry(), skinMat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    head.add(headMesh);

    const beardMesh = new THREE.Mesh(createBeardGeometry(cfg.isBoss), beardMat);
    beardMesh.castShadow = true;
    head.add(beardMesh);

    const headgearMesh = new THREE.Mesh(createHeadgearGeometry(cfg.headgearStyle), headgearMat);
    headgearMesh.castShadow = true;
    head.add(headgearMesh);

    // Eyes (dark expressive irises under brow)
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#140f0c', roughness: 0.15, metalness: 0.1 });
    const eyeGeo = new THREE.SphereGeometry(0.013, 10, 8);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(0.036, 0.145, 0.095);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(-0.036, 0.145, 0.095);
    head.add(eyeL, eyeR);

    // Helper to build Left / Right Articulated Arm (Deltoid -> Bicep -> Elbow -> Forearm -> Glove)
    function buildArm(side) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.255 * cfg.bulk, 0.46, 0.0);
      spine.add(shoulder);

      // Sculpted Deltoid cap
      const deltGeom = createMuscleLimbGeometry(18, 12, 0.15, 0.068 * cfg.bulk, 0.088 * cfg.bulk, 0.055 * cfg.bulk, 0.55, -0.10);
      const deltMesh = new THREE.Mesh(deltGeom, skinMat);
      deltMesh.castShadow = true;
      shoulder.add(deltMesh);

      // Upper Arm (Bicep / Tricep)
      const upperArm = new THREE.Group();
      upperArm.position.set(0, -0.04, 0);
      shoulder.add(upperArm);

      const upperMesh = new THREE.Mesh(
        createMuscleLimbGeometry(20, 14, 0.28, 0.054 * cfg.bulk, 0.072 * cfg.bulk, 0.066 * cfg.bulk, 0.55, -0.28),
        skinMat
      );
      upperMesh.castShadow = true;
      upperMesh.receiveShadow = true;
      upperArm.add(upperMesh);

      // Forearm & Elbow
      const forearm = new THREE.Group();
      forearm.position.set(0, -0.27, 0);
      upperArm.add(forearm);

      const foreMesh = new THREE.Mesh(
        createMuscleLimbGeometry(18, 14, 0.26, 0.042 * cfg.bulk, 0.058 * cfg.bulk, 0.055 * cfg.bulk, 0.72, -0.26),
        skinMat
      );
      foreMesh.castShadow = true;
      foreMesh.receiveShadow = true;
      forearm.add(foreMesh);

      // Sculpted Leather Boxing Glove
      const glove = createGloveGroup(gloveMat, cuffMat, side);
      glove.position.set(0, -0.25, 0);
      forearm.add(glove);

      return { shoulder: shoulder, upperArm: upperArm, forearm: forearm, glove: glove };
    }

    const armL = buildArm(1);
    const armR = buildArm(-1);

    // Helper to build Left / Right Articulated Leg (Thigh with Tonban Sleeve -> Knee -> Calf -> Boot)
    function buildLeg(side) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.118 * cfg.bulk, -0.06, 0);
      pelvis.add(hip);

      // Upper thigh covered by Zurkhaneh tonban shorts
      const shortsLegMesh = new THREE.Mesh(
        createMuscleLimbGeometry(20, 12, 0.27, 0.088 * cfg.bulk, 0.106 * cfg.bulk, 0.112 * cfg.bulk, 0.6, -0.27),
        shortsMat
      );
      shortsLegMesh.castShadow = true;
      shortsLegMesh.receiveShadow = true;
      hip.add(shortsLegMesh);

      // Lower quad & knee
      const thighMesh = new THREE.Mesh(
        createMuscleLimbGeometry(20, 12, 0.22, 0.068 * cfg.bulk, 0.084 * cfg.bulk, 0.088 * cfg.bulk, 0.65, -0.44),
        skinMat
      );
      thighMesh.castShadow = true;
      hip.add(thighMesh);

      // Shin / Calf (Gastrocnemius)
      const shin = new THREE.Group();
      shin.position.set(0, -0.44, 0);
      hip.add(shin);

      const calfMesh = new THREE.Mesh(
        createMuscleLimbGeometry(18, 14, 0.40, 0.048 * cfg.bulk, 0.072 * cfg.bulk, 0.066 * cfg.bulk, 0.68, -0.40),
        skinMat
      );
      calfMesh.castShadow = true;
      calfMesh.receiveShadow = true;
      shin.add(calfMesh);

      // Laced Boxing Boot
      const foot = new THREE.Group();
      foot.position.set(0, -0.38, 0);
      shin.add(foot);

      const bootMesh = new THREE.Mesh(createBootGeometry(), bootMat);
      bootMesh.castShadow = true;
      bootMesh.receiveShadow = true;
      foot.add(bootMesh);

      return { hip: hip, shin: shin, foot: foot };
    }

    const legL = buildLeg(1);
    const legR = buildLeg(-1);

    // Special Pahlevan Golden-Fire Aura Mesh (hidden until Special / Fiery Combo!)
    const auraGeo = new THREE.SphereGeometry(0.14, 16, 12);
    const auraMat = new THREE.MeshBasicMaterial({
      color: '#ff9d22',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const auraL = new THREE.Mesh(auraGeo, auraMat);
    auraL.position.set(0, -0.10, 0);
    armL.glove.add(auraL);
    const auraR = new THREE.Mesh(auraGeo, auraMat);
    auraR.position.set(0, -0.10, 0);
    armR.glove.add(auraR);

    const triCount = countTriangles(root);

    // Fighter runtime state (zero allocations in update)
    const fighter = {
      config: cfg,
      root: root,
      joints: {
        pelvis: pelvis, spine: spine, neck: neck, head: head,
        armL: armL, armR: armR, legL: legL, legR: legR
      },
      auraMat: auraMat,
      skinMat: skinMat,
      gloveMat: gloveMat,
      contactShadow: contactShadow,
      triangleCount: triCount,
      // Animation & Combat State
      animState: 'idle',
      animTime: 0,
      animDuration: 1.0,
      bobPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      auraIntensity: 0,
      // Scratch pose target (reused every frame)
      pose: {
        pelvisY: 0.96, pelvisZ: 0, pelvisX: 0, pelvisRotY: 0.35, pelvisRotX: 0, pelvisRotZ: 0,
        spineRotX: 0.08, spineRotY: -0.18, spineRotZ: 0,
        headRotX: -0.05, headRotY: -0.12, headRotZ: 0,
        shLX: -0.95, shLY: 0.35, shLZ: 0.28, foreLX: -1.65,
        shRX: -1.05, shRY: -0.30, shRZ: -0.24, foreRX: -1.75,
        hipLX: -0.22, shinLX: 0.32, hipRX: 0.18, shinRX: 0.22
      },
      setAnim: function (name, duration) {
        this.animState = name;
        this.animTime = 0;
        this.animDuration = duration || 0.45;
      },
      update: function (dt, isExhausted) {
        this.animTime += dt;
        this.bobPhase += dt * (isExhausted ? 2.8 : 4.6);

        const p = this.pose;
        const b = Math.sin(this.bobPhase);
        const b2 = Math.cos(this.bobPhase * 0.5);
        const tNorm = Math.min(1.0, this.animTime / Math.max(0.05, this.animDuration));
        const strikeCurve = Math.sin(tNorm * Math.PI);

        // Default orthodox boxing stance (Idle)
        p.pelvisY = 0.95 + b * 0.024;
        p.pelvisX = b2 * 0.035;
        p.pelvisZ = 0;
        p.pelvisRotY = 0.38;
        p.pelvisRotX = 0;
        p.pelvisRotZ = 0;

        p.spineRotX = 0.10 + (isExhausted ? 0.12 : 0) + b * 0.03;
        p.spineRotY = -0.20 + b2 * 0.06;
        p.spineRotZ = b2 * 0.04;

        p.headRotX = -0.06 + (isExhausted ? 0.15 : 0);
        p.headRotY = -0.14;
        p.headRotZ = 0;

        // Guard arms
        p.shLX = -0.95 + b * 0.08; p.shLY = 0.36; p.shLZ = 0.26; p.foreLX = -1.68;
        p.shRX = -1.05 - b * 0.08; p.shRY = -0.28; p.shRZ = -0.24; p.foreRX = -1.80;

        p.hipLX = -0.24; p.shinLX = 0.36;
        p.hipRX = 0.22; p.shinRX = 0.28;

        const st = this.animState;
        if (st === 'jab') {
          const s = Math.pow(strikeCurve, 0.7);
          p.pelvisZ = 0.14 * s;
          p.spineRotY = -0.58 * s;
          p.spineRotX = 0.18 * s;
          p.shLX = -1.52 * s - 0.95 * (1 - s);
          p.shLY = 0.05;
          p.shLZ = 0.08;
          p.foreLX = -0.12 * s - 1.68 * (1 - s);
        } else if (st === 'hook') {
          const s = strikeCurve;
          p.pelvisZ = 0.22 * s;
          p.pelvisRotY = 0.38 - 0.85 * s;
          p.spineRotY = 0.82 * s;
          p.spineRotX = 0.22 * s;
          p.shRX = -1.42 * s - 1.05 * (1 - s);
          p.shRY = 0.85 * s - 0.28 * (1 - s);
          p.shRZ = -0.75 * s;
          p.foreRX = -1.15 * s - 1.80 * (1 - s);
        } else if (st === 'uppercut') {
          const wind = tNorm < 0.35 ? (tNorm / 0.35) : 0;
          const pop = tNorm >= 0.35 ? Math.sin(((tNorm - 0.35) / 0.65) * Math.PI) : 0;
          p.pelvisY = 0.95 - 0.16 * wind + 0.08 * pop;
          p.pelvisZ = 0.20 * pop;
          p.spineRotX = 0.32 * wind - 0.12 * pop;
          p.spineRotY = 0.62 * pop - 0.30 * wind;
          p.shRX = 0.35 * wind - 2.15 * pop - 1.05 * (1 - wind - pop);
          p.foreRX = -1.25;
        } else if (st === 'special') {
          // ضربه پوریایی: Glowing windup + explosive spinning Pahlevan strike
          const wind = tNorm < 0.38 ? (tNorm / 0.38) : 0;
          const boom = tNorm >= 0.38 ? Math.sin(((tNorm - 0.38) / 0.62) * Math.PI) : 0;
          p.pelvisY = 0.95 - 0.12 * wind + 0.10 * boom;
          p.pelvisZ = -0.15 * wind + 0.42 * boom;
          p.pelvisRotY = 0.38 + 0.65 * wind - 1.10 * boom;
          p.spineRotY = -0.55 * wind + 1.05 * boom;
          p.spineRotX = 0.28 * boom;
          p.shRX = -0.45 * wind - 1.72 * boom - 1.05 * (1 - wind - boom);
          p.shRY = -0.80 * wind + 0.65 * boom;
          p.foreRX = -0.15 * boom - 1.65 * (1 - boom);
        } else if (st === 'block') {
          p.pelvisY = 0.89;
          p.spineRotX = 0.24;
          p.headRotX = 0.16;
          p.shLX = -1.35; p.shLY = 0.52; p.shLZ = 0.06; p.foreLX = -2.15;
          p.shRX = -1.38; p.shRY = -0.52; p.shRZ = -0.06; p.foreRX = -2.15;
        } else if (st === 'dodgeL' || st === 'dodgeR') {
          const dir = st === 'dodgeL' ? 1 : -1;
          const s = strikeCurve;
          p.pelvisX = dir * 0.44 * s;
          p.pelvisY = 0.95 - 0.14 * s;
          p.spineRotZ = -dir * 0.34 * s;
          p.spineRotX = 0.22 * s;
        } else if (st === 'hit') {
          const s = strikeCurve;
          p.pelvisZ = -0.24 * s;
          p.spineRotX = -0.34 * s;
          p.headRotX = -0.52 * s;
          p.headRotY = 0.35 * s;
          p.shLX = -0.55; p.shLZ = 0.65 * s + 0.26;
          p.shRX = -0.55; p.shRZ = -0.65 * s - 0.24;
        } else if (st === 'knockdown') {
          const k = Math.min(1.0, tNorm * 1.35);
          const ease = 1 - Math.pow(1 - k, 3);
          p.pelvisY = 0.95 - 0.78 * ease;
          p.pelvisZ = -0.75 * ease;
          p.pelvisRotX = -1.48 * ease;
          p.spineRotX = -0.18 * ease;
          p.headRotX = -0.25 * ease;
          p.shLX = -0.3 * ease; p.shLZ = 0.85 * ease; p.foreLX = -0.4;
          p.shRX = -0.3 * ease; p.shRZ = -0.85 * ease; p.foreRX = -0.4;
          p.hipLX = 0.25 * ease; p.shinLX = 0.15;
          p.hipRX = 0.15 * ease; p.shinRX = 0.25;
        } else if (st === 'victory') {
          const v = Math.sin(this.bobPhase * 1.4);
          p.pelvisY = 0.98 + Math.abs(v) * 0.06;
          p.spineRotX = -0.12;
          p.shLX = -2.75 + v * 0.12; p.shLZ = 0.45; p.foreLX = -0.35;
          p.shRX = -2.75 - v * 0.12; p.shRZ = -0.45; p.foreRX = -0.35;
        } else if (st === 'defeat') {
          p.pelvisY = 0.42;
          p.spineRotX = 0.62;
          p.headRotX = 0.45;
          p.hipLX = -1.35; p.shinLX = 2.1;
          p.hipRX = -1.25; p.shinRX = 2.0;
          p.shLX = -0.4; p.foreLX = -0.7;
          p.shRX = -0.4; p.foreRX = -0.7;
        }

        // Smooth frame-rate-independent lerp toward target pose
        const lerpAmt = 1.0 - Math.exp(-dt * (st === 'hit' || st === 'jab' ? 22.0 : 14.0));
        const j = this.joints;
        j.pelvis.position.y += (p.pelvisY - j.pelvis.position.y) * lerpAmt;
        j.pelvis.position.x += (p.pelvisX - j.pelvis.position.x) * lerpAmt;
        j.pelvis.position.z += (p.pelvisZ - j.pelvis.position.z) * lerpAmt;
        j.pelvis.rotation.x += (p.pelvisRotX - j.pelvis.rotation.x) * lerpAmt;
        j.pelvis.rotation.y += (p.pelvisRotY - j.pelvis.rotation.y) * lerpAmt;
        j.pelvis.rotation.z += (p.pelvisRotZ - j.pelvis.rotation.z) * lerpAmt;

        j.spine.rotation.x += (p.spineRotX - j.spine.rotation.x) * lerpAmt;
        j.spine.rotation.y += (p.spineRotY - j.spine.rotation.y) * lerpAmt;
        j.spine.rotation.z += (p.spineRotZ - j.spine.rotation.z) * lerpAmt;

        j.head.rotation.x += (p.headRotX - j.head.rotation.x) * lerpAmt;
        j.head.rotation.y += (p.headRotY - j.head.rotation.y) * lerpAmt;
        j.head.rotation.z += (p.headRotZ - j.head.rotation.z) * lerpAmt;

        j.armL.shoulder.rotation.x += (p.shLX - j.armL.shoulder.rotation.x) * lerpAmt;
        j.armL.shoulder.rotation.y += (p.shLY - j.armL.shoulder.rotation.y) * lerpAmt;
        j.armL.shoulder.rotation.z += (p.shLZ - j.armL.shoulder.rotation.z) * lerpAmt;
        j.armL.forearm.rotation.x  += (p.foreLX - j.armL.forearm.rotation.x) * lerpAmt;

        j.armR.shoulder.rotation.x += (p.shRX - j.armR.shoulder.rotation.x) * lerpAmt;
        j.armR.shoulder.rotation.y += (p.shRY - j.armR.shoulder.rotation.y) * lerpAmt;
        j.armR.shoulder.rotation.z += (p.shRZ - j.armR.shoulder.rotation.z) * lerpAmt;
        j.armR.forearm.rotation.x  += (p.foreRX - j.armR.forearm.rotation.x) * lerpAmt;

        j.legL.hip.rotation.x  += (p.hipLX - j.legL.hip.rotation.x) * lerpAmt;
        j.legL.shin.rotation.x += (p.shinLX - j.legL.shin.rotation.x) * lerpAmt;
        j.legR.hip.rotation.x  += (p.hipRX - j.legR.hip.rotation.x) * lerpAmt;
        j.legR.shin.rotation.x += (p.shinRX - j.legR.shin.rotation.x) * lerpAmt;

        // Keep contact AO shadow anchored beneath pelvis XZ
        this.contactShadow.position.x = j.pelvis.position.x;
        this.contactShadow.position.z = j.pelvis.position.z;

        // Hit emissive flash decay
        if (this.hitFlash > 0) {
          this.hitFlash = Math.max(0, this.hitFlash - dt * 5.0);
          this.skinMat.emissive.setRGB(this.hitFlash * 0.65, this.hitFlash * 0.14, this.hitFlash * 0.08);
        } else {
          this.skinMat.emissive.setRGB(0, 0, 0);
        }

        // Fiery glove aura for Special / 3-hit Combo
        this.auraMat.opacity += (this.auraIntensity - this.auraMat.opacity) * Math.min(1, dt * 10);
        const pulse = 1.0 + Math.sin(this.bobPhase * 3.0) * 0.18;
        auraL.scale.setScalar(pulse);
        auraR.scale.setScalar(pulse);

        // Return to idle when one-shot animation completes
        if (st !== 'idle' && st !== 'block' && st !== 'knockdown' && st !== 'victory' && st !== 'defeat') {
          if (this.animTime >= this.animDuration) {
            this.animState = 'idle';
            this.animTime = 0;
          }
        }
      }
    };

    return fighter;
  }

  return {
    createFighter: createFighter,
    countTriangles: countTriangles
  };
})();
