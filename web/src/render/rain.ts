import * as THREE from 'three';

/** Rain streaks round what the camera looks at (snow.ts's `rainAt` says how hard). Thin lines, slanted by the wind, falling fast; like the falling leaves
 *  (leaves.ts) each drop has a fixed place on a lattice that repeats every SPAN units, so they stay put in the world and wrap round the camera, and all the
 *  motion is in the vertex shader. As many drops show as the shower is hard. */
const SPAN = 34, HEIGHT = 20, LENGTH = 1.1;

export class Rain {
  readonly mesh: THREE.LineSegments;
  private uTime = { value: 0 };
  private uCentre = { value: new THREE.Vector3() };
  private uAmount = { value: 0 };

  constructor(count = 2200) {
    const pos = new Float32Array(count * 6), seed = new Float32Array(count * 6), end = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const s = [Math.random(), Math.random(), Math.random()];
      seed.set([...s, ...s], i * 6); end.set([0, 1], i * 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    const mat = new THREE.LineBasicMaterial({ color: 0xb4bec8, transparent: true, opacity: 0.32, depthWrite: false });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uTime: this.uTime, uCentre: this.uCentre, uAmount: this.uAmount });
      sh.vertexShader = 'uniform float uTime, uAmount; uniform vec3 uCentre; attribute vec3 aSeed; attribute float aEnd;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        float fall = fract(aSeed.y - uTime * (1.1 + 0.3 * aSeed.x));
        vec2 cell = floor(uCentre.xz / ${SPAN}.0 - aSeed.xz + 0.5);
        vec3 p = vec3((cell + aSeed.xz) * ${SPAN}.0, uCentre.y - 2.0 + fall * ${HEIGHT}.0).xzy;
        float show = step(aSeed.z, uAmount) * (1.0 - smoothstep(0.32, 0.5, max(abs(p.x - uCentre.x), abs(p.z - uCentre.z)) / ${SPAN}.0));
        p += aEnd * vec3(0.25, ${LENGTH}, 0.12) * show;   // the streak's upper end, leaning with the wind
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
    };
    this.mesh = new THREE.LineSegments(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
  }

  /** Call every frame: `t` in seconds, `amount` how hard it rains (0..1), `centre` what the camera looks at, `height` the camera's height above it. */
  update(t: number, amount: number, centre: THREE.Vector3, height: number) {
    const a = amount * (1 - THREE.MathUtils.smoothstep(height, 60, 130));
    this.mesh.visible = a > 0.02;
    if (!this.mesh.visible) return;
    this.uTime.value = t; this.uCentre.value.copy(centre); this.uAmount.value = a;
  }
}
