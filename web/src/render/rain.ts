import * as THREE from 'three';

/** Camera-relative rain in two fixed lattices. The outer lattice fills wide views, while the
 *  inner lattice supplies close streaks. Both stay in world space as the camera moves. */
const LAYERS = [[68, 34, 2000], [300, 160, 3600]] as const;

export class Rain {
  readonly mesh: THREE.LineSegments;
  private uTime = { value: 0 };
  private uCentre = { value: new THREE.Vector3() };
  private uAmount = { value: 0 };

  constructor() {
    const count = LAYERS.reduce((sum, [, , n]) => sum + n, 0);
    const pos = new Float32Array(count * 6), seed = new Float32Array(count * 6), end = new Float32Array(count * 2);
    const layer = new Float32Array(count * 4);
    let i = 0;
    for (const [span, height, drops] of LAYERS) {
      for (let j = 0; j < drops; j++, i++) {
        const s = [Math.random(), Math.random(), Math.random()];
        seed.set([...s, ...s], i * 6);
        end.set([0, 1], i * 2);
        layer.set([span, height, span, height], i * 4);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    geo.setAttribute('aLayer', new THREE.BufferAttribute(layer, 2));
    const mat = new THREE.LineBasicMaterial({ color: 0xb4bec8, transparent: true, opacity: 0.32, depthWrite: false });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uTime: this.uTime, uCentre: this.uCentre, uAmount: this.uAmount });
      sh.vertexShader = 'uniform float uTime, uAmount; uniform vec3 uCentre; attribute vec3 aSeed; attribute float aEnd; attribute vec2 aLayer;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        float span = aLayer.x;
        float height = aLayer.y;
        float farLayer = step(100.0, span);
        float fall = fract(aSeed.y - uTime * (21.0 + aSeed.x * 8.0) / height);
        vec2 cell = floor(uCentre.xz / span - aSeed.xz + 0.5);
        vec3 p = vec3((cell + aSeed.xz) * span, uCentre.y + (fall - 0.45) * height).xzy;
        vec2 delta = abs(p.xz - uCentre.xz);
        float edge = max(delta.x, delta.y);
        float coverage = (1.0 - smoothstep(0.35, 0.5, edge / span)) * mix(1.0, smoothstep(18.0, 37.0, edge), farLayer);
        float show = step(aSeed.z, uAmount * coverage);
        p += aEnd * vec3(0.25, mix(1.1, 2.8, farLayer), 0.12) * show;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
    };
    this.mesh = new THREE.LineSegments(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
  }

  update(t: number, amount: number, focus: THREE.Vector3, camera: THREE.Vector3) {
    const a = amount * (1 - THREE.MathUtils.smoothstep(camera.y - focus.y, 160, 330));
    this.mesh.visible = a > 0.02;
    if (!this.mesh.visible) return;
    this.uTime.value = t; this.uCentre.value.copy(focus).lerp(camera, 0.25); this.uAmount.value = a;
  }
}
