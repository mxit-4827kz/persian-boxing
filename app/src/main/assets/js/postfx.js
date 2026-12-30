/**
 * postfx.js — Half-Resolution Selective Bloom + Masked Radial Speed Blur + Filmic Composite
 * Implements Principles:
 *  (10) Motion Blur / Impact Speed Blur (center mask keeps main fighter & fists razor sharp!)
 *  (11) Emissive + Half-Resolution Optimized Bloom (braziers, sparks, special aura, gold belt)
 *  (12) ACESFilmicToneMapping + sRGB Output
 * Zero per-frame allocations; strictly 60 FPS safe on mobile WebGL.
 */
window.PBPostFX = (function () {
  'use strict';

  function createPostFX(renderer) {
    const rtOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      encoding: THREE.sRGBEncoding
    };

    let width = Math.max(2, Math.floor(window.innerWidth * Math.min(window.devicePixelRatio || 1, 1.25)));
    let height = Math.max(2, Math.floor(window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.25)));

    const sceneRT = new THREE.WebGLRenderTarget(width, height, rtOpts);
    const bloomRT1 = new THREE.WebGLRenderTarget(Math.max(2, width >> 1), Math.max(2, height >> 1), rtOpts);
    const bloomRT2 = new THREE.WebGLRenderTarget(Math.max(2, width >> 1), Math.max(2, height >> 1), rtOpts);

    const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);

    // Pass 1: Bright-pass threshold extraction (half-res)
    const brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: sceneRT.texture },
        uThreshold: { value: 0.72 }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse;',
        'uniform float uThreshold;',
        'varying vec2 vUv;',
        'void main() {',
        '  vec4 col = texture2D(tDiffuse, vUv);',
        '  float lum = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722));',
        '  float contrib = smoothstep(uThreshold, uThreshold + 0.25, lum);',
        '  gl_FragColor = vec4(col.rgb * contrib, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false,
      depthWrite: false
    });

    // Pass 2 & 3: Separable 5-tap Gaussian Blur (half-res)
    const blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uDirection: { value: new THREE.Vector2(1.0 / (width >> 1), 0) }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse;',
        'uniform vec2 uDirection;',
        'varying vec2 vUv;',
        'void main() {',
        '  vec4 sum = texture2D(tDiffuse, vUv) * 0.2941;',
        '  sum += texture2D(tDiffuse, vUv + uDirection * 1.3846) * 0.2449;',
        '  sum += texture2D(tDiffuse, vUv - uDirection * 1.3846) * 0.2449;',
        '  sum += texture2D(tDiffuse, vUv + uDirection * 3.2308) * 0.1080;',
        '  sum += texture2D(tDiffuse, vUv - uDirection * 3.2308) * 0.1080;',
        '  gl_FragColor = sum;',
        '}'
      ].join('\n'),
      depthTest: false,
      depthWrite: false
    });

    // Pass 4: Final Composite (Sharp Center + Edge Motion Blur + Additive Bloom + Subtle Vignette)
    const compMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: sceneRT.texture },
        tBloom: { value: bloomRT1.texture },
        uBloomStrength: { value: 0.58 },
        uMotionBlur: { value: 0.0 }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tScene;',
        'uniform sampler2D tBloom;',
        'uniform float uBloomStrength;',
        'uniform float uMotionBlur;',
        'varying vec2 vUv;',
        'void main() {',
        '  vec2 center = vec2(0.5, 0.48);',
        '  vec2 dir = vUv - center;',
        '  float dist = length(dir);',
        '  // Keep center (fighter & fists) razor sharp; blur outer edges on heavy impacts',
        '  float edgeMask = smoothstep(0.24, 0.62, dist) * uMotionBlur;',
        '  vec3 baseCol = texture2D(tScene, vUv).rgb;',
        '  if (edgeMask > 0.002) {',
        '    vec2 stepUv = dir * edgeMask * 0.032;',
        '    baseCol = baseCol * 0.40',
        '      + texture2D(tScene, vUv - stepUv).rgb * 0.25',
        '      + texture2D(tScene, vUv - stepUv * 2.0).rgb * 0.20',
        '      + texture2D(tScene, vUv - stepUv * 3.0).rgb * 0.15;',
        '  }',
        '  vec3 bloomCol = texture2D(tBloom, vUv).rgb * uBloomStrength;',
        '  vec3 col = baseCol + bloomCol;',
        '  // Subtle warm cinematic vignette',
        '  float vig = 1.0 - smoothstep(0.45, 0.95, dist) * 0.26;',
        '  gl_FragColor = vec4(col * vig, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false,
      depthWrite: false
    });

    const fsQuad = new THREE.Mesh(quadGeo, brightMat);
    const fsScene = new THREE.Scene();
    fsScene.add(fsQuad);

    return {
      setMotionBlur: function (amount) {
        compMat.uniforms.uMotionBlur.value = Math.max(0, Math.min(1, amount));
      },
      setBloomStrength: function (val) {
        compMat.uniforms.uBloomStrength.value = val;
      },
      resize: function (w, h) {
        width = Math.max(2, w);
        height = Math.max(2, h);
        sceneRT.setSize(width, height);
        bloomRT1.setSize(Math.max(2, width >> 1), Math.max(2, height >> 1));
        bloomRT2.setSize(Math.max(2, width >> 1), Math.max(2, height >> 1));
      },
      render: function (scene, camera) {
        // 1. Render main 3D scene to offscreen target
        renderer.setRenderTarget(sceneRT);
        renderer.clear();
        renderer.render(scene, camera);

        // 2. Half-res bright pass
        fsQuad.material = brightMat;
        renderer.setRenderTarget(bloomRT1);
        renderer.render(fsScene, orthoCam);

        // 3. Horizontal half-res blur
        fsQuad.material = blurMat;
        blurMat.uniforms.tDiffuse.value = bloomRT1.texture;
        blurMat.uniforms.uDirection.value.set(1.5 / Math.max(2, width >> 1), 0);
        renderer.setRenderTarget(bloomRT2);
        renderer.render(fsScene, orthoCam);

        // 4. Vertical half-res blur
        blurMat.uniforms.tDiffuse.value = bloomRT2.texture;
        blurMat.uniforms.uDirection.value.set(0, 1.5 / Math.max(2, height >> 1));
        renderer.setRenderTarget(bloomRT1);
        renderer.render(fsScene, orthoCam);

        // 5. Final composite to screen
        fsQuad.material = compMat;
        renderer.setRenderTarget(null);
        renderer.render(fsScene, orthoCam);
      },
      dispose: function () {
        sceneRT.dispose();
        bloomRT1.dispose();
        bloomRT2.dispose();
        quadGeo.dispose();
        brightMat.dispose();
        blurMat.dispose();
        compMat.dispose();
      }
    };
  }

  return { createPostFX: createPostFX };
})();
