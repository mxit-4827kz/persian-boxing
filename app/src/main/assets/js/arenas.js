/**
 * arenas.js — 5 Persian Campaign Stages + Training Bag Arena
 * Implements:
 *  - Stage 1: زورخانه سنتی (Traditional Zurkhaneh)
 *  - Stage 2: میدان شهر باستانی (Ancient Persian Square)
 *  - Stage 3: رینگ مدرن (Modern Championship Ring)
 *  - Stage 4: میدان تخت‌جمشید در غروب (Persepolis at Sunset)
 *  - Stage 5: گود جاویدان — پوریای ولی (Boss Arena)
 *  - Training Mode: Swinging Leather Punching Bag
 *  - InstancedMesh for Spectators (140+), Columns, Ring Ropes, and Fire Embers
 *  - Volumetric Fog + Sunbeams / God Rays + Blazing Braziers + Polished Reflective Floor
 */
window.PBArenas = (function () {
  'use strict';

  const STAGES = [
    {
      id: 0,
      name: 'زورخانه سنتی',
      subtitle: 'گودِ پهلوانان قدیم',
      floorStyle: 'wood',
      wallStyle: 'zurkhaneh',
      carpetTheme: 'crimson',
      fogColor: '#26140e',
      fogDensity: 0.026,
      sunColor: '#ffaa52',
      sunIntensity: 2.35,
      ambientColor: '#6b3e2e',
      skyTint: '#ff9642',
      brazierCount: 4,
      columnCount: 8,
      hasDome: true
    },
    {
      id: 1,
      name: 'میدان شهر باستانی',
      subtitle: 'کاروانسرای غروب',
      floorStyle: 'stone',
      wallStyle: 'zurkhaneh',
      carpetTheme: 'turquoise',
      fogColor: '#381e12',
      fogDensity: 0.022,
      sunColor: '#ff9038',
      sunIntensity: 2.6,
      ambientColor: '#784830',
      skyTint: '#ff7d30',
      brazierCount: 4,
      columnCount: 10,
      hasDome: false
    },
    {
      id: 2,
      name: 'رینگ مدرن قهرمانی',
      subtitle: 'استادیوم نورپردازی‌شده',
      floorStyle: 'modern',
      wallStyle: 'modern',
      carpetTheme: 'turquoise',
      fogColor: '#0e1524',
      fogDensity: 0.020,
      sunColor: '#ffe0b5',
      sunIntensity: 2.2,
      ambientColor: '#304466',
      skyTint: '#6898d8',
      brazierCount: 4,
      columnCount: 8,
      hasDome: false
    },
    {
      id: 3,
      name: 'میدان تخت‌جمشید در غروب',
      subtitle: 'ستون‌های باستان در نور طلایی',
      floorStyle: 'persepolis',
      wallStyle: 'persepolis',
      carpetTheme: 'crimson',
      fogColor: '#3d1d10',
      fogDensity: 0.020,
      sunColor: '#ff8828',
      sunIntensity: 2.9,
      ambientColor: '#8c4b28',
      skyTint: '#ff6e20',
      brazierCount: 6,
      columnCount: 12,
      hasDome: false
    },
    {
      id: 4,
      name: 'گودِ جاویدان (پوریای ولی)',
      subtitle: 'نبرد نهایی پهلوانی',
      floorStyle: 'wood',
      wallStyle: 'zurkhaneh',
      carpetTheme: 'royal',
      fogColor: '#210e18',
      fogDensity: 0.024,
      sunColor: '#ffbe48',
      sunIntensity: 2.8,
      ambientColor: '#6e3848',
      skyTint: '#ffaa38',
      brazierCount: 6,
      columnCount: 12,
      hasDome: true
    }
  ];

  const _dummy = new THREE.Object3D();

  /**
   * Builds Volumetric God Ray / Sunbeam cone with custom soft additive shader
   */
  function createGodRayMaterial(colorHex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex || '#ffbe6b') },
        uTime: { value: 0 },
        uOpacity: { value: 0.14 }
      },
      vertexShader: [
        'varying vec2 vUv;',
        'varying vec3 vNormalView;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  vUv = uv;',
        '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
        '  vNormalView = normalize(normalMatrix * normal);',
        '  vViewDir = normalize(-mvPos.xyz);',
        '  gl_Position = projectionMatrix * mvPos;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor;',
        'uniform float uTime;',
        'uniform float uOpacity;',
        'varying vec2 vUv;',
        'varying vec3 vNormalView;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  float edge = pow(abs(dot(vNormalView, vViewDir)), 1.6);',
        '  float vFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);',
        '  float shimmer = 0.85 + 0.15 * sin(vUv.x * 18.0 + uTime * 0.9);',
        '  float alpha = edge * vFade * shimmer * uOpacity;',
        '  gl_FragColor = vec4(uColor, alpha);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
  }

  /**
   * Builds a complete 3D Arena for the chosen stage index (0..4)
   */
  function buildArena(scene, renderer, stageIndex, isTraining) {
    const stage = STAGES[Math.max(0, Math.min(STAGES.length - 1, stageIndex || 0))];
    const group = new THREE.Group();
    scene.add(group);

    // Environment & Fog (Principles #8 & #9)
    scene.background = new THREE.Color(stage.fogColor);
    scene.fog = new THREE.FogExp2(stage.fogColor, stage.fogDensity);
    scene.environment = window.PBTextures.createArenaEnvMap(renderer, stage.skyTint);

    // Principle #5: Low-angle golden sunset DirectionalLight + Soft Shadows (1024 focused on ring)
    const sunLight = new THREE.DirectionalLight(stage.sunColor, stage.sunIntensity);
    sunLight.position.set(-7.5, 6.2, 5.0);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 1.5;
    sunLight.shadow.camera.far = 24;
    sunLight.shadow.camera.left = -5.5;
    sunLight.shadow.camera.right = 5.5;
    sunLight.shadow.camera.top = 5.0;
    sunLight.shadow.camera.bottom = -3.5;
    sunLight.shadow.bias = -0.0008;
    group.add(sunLight);

    // Overhead Arena Spotlights / Rim Light
    const hemiLight = new THREE.HemisphereLight('#ffd5a4', stage.ambientColor, 0.72);
    group.add(hemiLight);

    const rimLight = new THREE.DirectionalLight('#64b5f6', stage.id === 2 ? 1.35 : 0.75);
    rimLight.position.set(6.0, 5.5, -6.5);
    group.add(rimLight);

    // Ring Platform & Polished Floor (Principles #1, #2, #3, #8)
    const floorTex = window.PBTextures.getFloorTextures(stage.floorStyle);
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: floorTex.map,
      normalMap: floorTex.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: floorTex.roughnessMap,
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.88,         // Glossy polished reflection of spotlights & braziers
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.45
    });

    const ringFloor = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.0, 0.45, 8), floorMat);
    ringFloor.position.y = -0.225;
    ringFloor.receiveShadow = true;
    group.add(ringFloor);

    // Center Persian Carpet (فرش ایرانی) with matte wool roughness & woven normal
    const carpetTex = window.PBTextures.getPersianCarpetTextures(stage.carpetTheme);
    const carpetMat = new THREE.MeshPhysicalMaterial({
      map: carpetTex.map,
      normalMap: carpetTex.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: carpetTex.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
      clearcoat: 0.0
    });
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.8), carpetMat);
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.y = 0.008;
    carpet.receiveShadow = true;
    group.add(carpet);

    // Outer Courtyard / Arena Floor
    const outerFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshStandardMaterial({ color: stage.fogColor, roughness: 0.88, metalness: 0.05 })
    );
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.45;
    group.add(outerFloor);

    // Ring Corner Posts & Ropes via InstancedMesh (60 FPS Optimization)
    const cornerRadius = 4.5;
    const postMat = new THREE.MeshPhysicalMaterial({
      color: stage.id === 2 ? '#c42424' : '#b88628',
      roughness: 0.28,
      metalness: 0.72,
      clearcoat: 0.7
    });
    const postGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.55, 12);
    const postsInst = new THREE.InstancedMesh(postGeo, postMat, 4);
    const cornerCoords = [
      [-cornerRadius * 0.82, -cornerRadius * 0.62],
      [ cornerRadius * 0.82, -cornerRadius * 0.62],
      [ cornerRadius * 0.82,  cornerRadius * 0.62],
      [-cornerRadius * 0.82,  cornerRadius * 0.62]
    ];
    for (let i = 0; i < 4; i++) {
      _dummy.position.set(cornerCoords[i][0], 0.77, cornerCoords[i][1]);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      postsInst.setMatrixAt(i, _dummy.matrix);
    }
    postsInst.castShadow = true;
    group.add(postsInst);

    // 3 Tiers of Ring Ropes (4 sides x 3 heights = 12 rope segments via InstancedMesh)
    const ropeMat = new THREE.MeshStandardMaterial({
      color: stage.id === 2 ? '#d63030' : '#c99b42',
      roughness: 0.76,
      metalness: 0.15
    });
    const ropeGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.0, 8);
    ropeGeo.rotateZ(Math.PI / 2);
    const ropesInst = new THREE.InstancedMesh(ropeGeo, ropeMat, 12);
    const ropeHeights = [0.46, 0.88, 1.28];
    let rIdx = 0;
    for (let side = 0; side < 4; side++) {
      const a = cornerCoords[side];
      const b = cornerCoords[(side + 1) % 4];
      const mx = (a[0] + b[0]) * 0.5;
      const mz = (a[1] + b[1]) * 0.5;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.sqrt(dx * dx + dz * dz);
      const ang = -Math.atan2(dz, dx);
      for (let tier = 0; tier < 3; tier++) {
        _dummy.position.set(mx, ropeHeights[tier], mz);
        _dummy.rotation.set(0, ang, 0);
        _dummy.scale.set(len, 1, 1);
        _dummy.updateMatrix();
        ropesInst.setMatrixAt(rIdx++, _dummy.matrix);
      }
    }
    group.add(ropesInst);

    // Background Persian Columns / Arches via InstancedMesh
    const wallTex = window.PBTextures.getWallTextures(stage.wallStyle);
    const colMat = new THREE.MeshStandardMaterial({
      map: wallTex.map,
      normalMap: wallTex.normalMap,
      roughnessMap: wallTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.08
    });
    const colGeo = new THREE.CylinderGeometry(0.42, 0.50, 7.2, 12);
    const colsInst = new THREE.InstancedMesh(colGeo, colMat, stage.columnCount);
    const colRadius = 11.2;
    for (let i = 0; i < stage.columnCount; i++) {
      const ang = (i / stage.columnCount) * Math.PI * 2 + 0.25;
      _dummy.position.set(Math.cos(ang) * colRadius, 3.2, Math.sin(ang) * colRadius);
      _dummy.rotation.set(0, -ang, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      colsInst.setMatrixAt(i, _dummy.matrix);
    }
    group.add(colsInst);

    // Enclosing Zurkhaneh Cylindrical Wall / Dome
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex.map,
      normalMap: wallTex.normalMap,
      roughnessMap: wallTex.roughnessMap,
      roughness: 0.85,
      side: THREE.BackSide
    });
    const arenaWall = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, 9.0, 24, 1, true), wallMat);
    arenaWall.position.y = 4.0;
    group.add(arenaWall);

    if (stage.hasDome) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(14.5, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
        wallMat
      );
      dome.position.y = 5.0;
      group.add(dome);
    }

    // Blazing Emissive Persian Braziers (آتشدان‌های فروزان) — Principle #11 Emissive + Bloom
    const brazierMat = new THREE.MeshPhysicalMaterial({
      color: '#3a2a1e',
      roughness: 0.42,
      metalness: 0.82,
      clearcoat: 0.4
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: '#ff8a1e',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const coreFlameMat = new THREE.MeshBasicMaterial({
      color: '#fff1a8',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const flames = [];
    const fireLights = [];
    for (let i = 0; i < stage.brazierCount; i++) {
      const ang = (i / stage.brazierCount) * Math.PI * 2 + Math.PI * 0.25;
      const bx = Math.cos(ang) * 6.8;
      const bz = Math.sin(ang) * 5.6;

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.22, 0.85, 10), brazierMat);
      bowl.position.set(bx, 0.42, bz);
      group.add(bowl);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 8), flameMat);
      flame.position.set(bx, 1.25, bz);
      group.add(flame);

      const core = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.58, 7), coreFlameMat);
      core.position.set(bx, 1.15, bz);
      group.add(core);

      flames.push({ outer: flame, inner: core, phase: i * 1.7 });

      // Two warm dynamic fire PointLights for nearby fighters & reflections (budgeted for 60 FPS)
      if (i < 2) {
        const fl = new THREE.PointLight('#ff6e1a', 2.4, 14, 1.6);
        fl.position.set(bx, 1.7, bz);
        group.add(fl);
        fireLights.push({ light: fl, phase: i * 2.1 });
      }
    }

    // InstancedMesh Cheering Spectators in Background (128 spectators, single draw call!)
    const crowdCount = 128;
    const crowdGeo = new THREE.SphereGeometry(0.24, 8, 8);
    crowdGeo.scale(1.0, 1.65, 0.85);
    const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
    const crowdInst = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdCount);
    const crowdData = [];
    const crowdPalette = ['#7d2922', '#1d4d58', '#6b4c2e', '#382d4a', '#9c6b2f', '#2c3d2d'];
    const cColor = new THREE.Color();

    for (let i = 0; i < crowdCount; i++) {
      const ringRow = i % 3;
      const ang = (i / crowdCount) * Math.PI * 2;
      const rad = 8.2 + ringRow * 1.35;
      const yBase = 0.65 + ringRow * 0.72;
      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      crowdData.push({ x: px, y: yBase, z: pz, phase: Math.random() * Math.PI * 2, speed: 3.5 + Math.random() * 2.5 });
      _dummy.position.set(px, yBase, pz);
      _dummy.rotation.set(0, -ang + Math.PI / 2, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      crowdInst.setMatrixAt(i, _dummy.matrix);
      cColor.set(crowdPalette[i % crowdPalette.length]);
      crowdInst.setColorAt(i, cColor);
    }
    crowdInst.instanceColor.needsUpdate = true;
    group.add(crowdInst);

    // Volumetric God Rays / Sunbeams (Principle #9)
    const godRayMat = createGodRayMaterial(stage.sunColor);
    const rayGeo = new THREE.ConeGeometry(2.6, 11.5, 16, 1, true);
    const rays = [];
    const rayConfigs = [
      { x: -2.4, y: 5.0, z: -1.2, rx: 0.18, rz: -0.32 },
      { x:  0.4, y: 5.4, z: -0.8, rx: 0.14, rz: -0.28 },
      { x:  2.8, y: 5.0, z: -1.6, rx: 0.16, rz: -0.24 }
    ];
    for (let i = 0; i < rayConfigs.length; i++) {
      const rc = rayConfigs[i];
      const ray = new THREE.Mesh(rayGeo, godRayMat);
      ray.position.set(rc.x, rc.y, rc.z);
      ray.rotation.set(rc.rx, 0, rc.rz);
      group.add(ray);
      rays.push(ray);
    }

    // InstancedMesh Floating Golden Dust Motes / Fire Embers (64 particles)
    const emberCount = 64;
    const emberGeo = new THREE.PlaneGeometry(0.06, 0.06);
    const emberMat = new THREE.MeshBasicMaterial({
      color: '#ffba52',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const embersInst = new THREE.InstancedMesh(emberGeo, emberMat, emberCount);
    const emberData = [];
    for (let i = 0; i < emberCount; i++) {
      emberData.push({
        x: (Math.random() - 0.5) * 10.5,
        y: Math.random() * 4.5,
        z: (Math.random() - 0.5) * 8.0,
        vy: 0.25 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2
      });
    }
    group.add(embersInst);

    // Optional Heavy Punching Bag for Training Mode
    let punchingBag = null;
    if (isTraining) {
      const bagPivot = new THREE.Group();
      bagPivot.position.set(0.85, 3.3, 0);
      group.add(bagPivot);

      const chain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 1.1, 8),
        new THREE.MeshStandardMaterial({ color: '#888', metalness: 0.9, roughness: 0.3 })
      );
      chain.position.y = -0.55;
      bagPivot.add(chain);

      const bagLeather = window.PBTextures.getLeatherTextures('#731818');
      const bagMat = new THREE.MeshPhysicalMaterial({
        map: bagLeather.map,
        normalMap: bagLeather.normalMap,
        roughnessMap: bagLeather.roughnessMap,
        roughness: 0.36,
        clearcoat: 0.65
      });
      const bagMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 1.25, 20), bagMat);
      bagMesh.position.y = -1.72;
      bagMesh.castShadow = true;
      bagPivot.add(bagMesh);

      punchingBag = {
        pivot: bagPivot,
        angleZ: 0,
        velZ: 0,
        hit: function (impulse) {
          this.velZ += impulse;
        },
        update: function (dt) {
          const acc = -24.0 * this.angleZ - 3.2 * this.velZ;
          this.velZ += acc * dt;
          this.angleZ += this.velZ * dt;
          this.pivot.rotation.z = this.angleZ;
        }
      };
    }

    let elapsed = 0;
    let cheerBoost = 0;

    return {
      stage: stage,
      group: group,
      punchingBag: punchingBag,
      triggerCheer: function () { cheerBoost = 1.6; },
      update: function (dt) {
        elapsed += dt;
        godRayMat.uniforms.uTime.value = elapsed;
        if (cheerBoost > 0) cheerBoost = Math.max(0, cheerBoost - dt * 0.9);

        // Animate brazier flames
        for (let i = 0; i < flames.length; i++) {
          const f = flames[i];
          const flick = 0.88 + 0.24 * Math.sin(elapsed * 13.0 + f.phase) + 0.1 * Math.cos(elapsed * 21.0 + f.phase);
          f.outer.scale.set(0.95 + (flick - 1) * 0.4, flick, 0.95 + (flick - 1) * 0.4);
          f.inner.scale.set(1.0, flick * 1.05, 1.0);
        }
        for (let i = 0; i < fireLights.length; i++) {
          fireLights[i].light.intensity = 2.1 + 0.55 * Math.sin(elapsed * 14.0 + fireLights[i].phase);
        }

        // Animate InstancedMesh cheering crowd
        const amp = 0.05 + cheerBoost * 0.14;
        for (let i = 0; i < crowdCount; i++) {
          const cd = crowdData[i];
          const bounce = Math.abs(Math.sin(elapsed * cd.speed + cd.phase)) * amp;
          _dummy.position.set(cd.x, cd.y + bounce, cd.z);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          crowdInst.setMatrixAt(i, _dummy.matrix);
        }
        crowdInst.instanceMatrix.needsUpdate = true;

        // Animate floating golden embers/dust
        for (let i = 0; i < emberCount; i++) {
          const e = emberData[i];
          e.y += e.vy * dt;
          if (e.y > 4.8) e.y = 0.2;
          _dummy.position.set(
            e.x + Math.sin(elapsed * 1.4 + e.phase) * 0.28,
            e.y,
            e.z + Math.cos(elapsed * 1.1 + e.phase) * 0.22
          );
          _dummy.rotation.set(0, elapsed + e.phase, 0);
          _dummy.scale.setScalar(0.8 + 0.35 * Math.sin(elapsed * 4.0 + e.phase));
          _dummy.updateMatrix();
          embersInst.setMatrixAt(i, _dummy.matrix);
        }
        embersInst.instanceMatrix.needsUpdate = true;

        if (punchingBag) punchingBag.update(dt);
      },
      dispose: function () {
        scene.remove(group);
      }
    };
  }

  return {
    STAGES: STAGES,
    buildArena: buildArena
  };
})();
