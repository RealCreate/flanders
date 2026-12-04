import * as THREE from 'three';
import { autumnUniform } from './snow';

/** Falling leaves in autumn (snow.ts's `autumnCover`): a few hundred small leaves round what the camera looks at, tumbling down with the wind and drifting
 *  sideways. Everything moves in the vertex shader: each leaf has a fixed place on a lattice that repeats every SPAN units (so they stay put in the world
 *  while the camera moves, and wrap round it), and a fall that loops. More of them show the deeper the autumn; none when the camera is high. */
const SPAN = 40, HEIGHT = 9;

export class FallingLeaves {
  readonly mesh: THREE.InstancedMesh;
  private uTime = { value: 0 };
  private uCentre = { value: new THREE.Vector3() };
  private uAmount = { value: 0 };

  constructor(count = 120) {
    const geo = new THREE.PlaneGeometry(0.2, 0.14);
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uTime: this.uTime, uCentre: this.uCentre, uAmount: this.uAmount });
      sh.vertexShader = 'uniform float uTime, uAmount; uniform vec3 uCentre;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        vec3 seed = instanceMatrix[3].xyz;   // (0..1 each: the leaf's place on the lattice and its phase, not a position)
        float fall = fract(seed.y - uTime * (0.045 + 0.03 * seed.x));
        vec2 cell = floor(uCentre.xz / ${SPAN}.0 - seed.xz + 0.5);
        vec3 p = vec3((cell + seed.xz) * ${SPAN}.0, uCentre.y + fall * ${HEIGHT}.0).xzy;
        p.x += sin(uTime * 1.7 + seed.z * 40.0) * 0.7 + (1.0 - fall) * 3.0;   // sway, and carried by the wind as it falls
        p.z += cos(uTime * 1.3 + seed.x * 30.0) * 0.5 + (1.0 - fall) * 1.6;
        float a = uTime * (2.0 + 2.0 * seed.z) + seed.x * 20.0, b = uTime * 1.4 + seed.y * 17.0;
        mat3 spin = mat3(cos(a), sin(a), 0.0, -sin(a), cos(a), 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, cos(b), sin(b), 0.0, -sin(b), cos(b));
        // as many as the autumn is deep; each shrinks away in the last stretch of its fall and the first of the next (so none pops)
        float show = step(seed.z, uAmount) * smoothstep(0.0, 0.08, fall) * (1.0 - smoothstep(0.85, 1.0, fall));
        show *= 1.0 - smoothstep(0.3, 0.48, max(abs(p.x - uCentre.x), abs(p.z - uCentre.z)) / ${SPAN}.0);   // (thinner towards the lattice's edge: no hard border)
        vec4 mvPosition = viewMatrix * vec4(p + spin * transformed * show, 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    const colours = [0xa87a2a, 0x9a5424, 0x7a3a20, 0x6a4a2a, 0xa88a3a];   // (muted: bright specks against the sky read as confetti)
    for (let i = 0; i < count; i++) {
      m.makeTranslation(Math.random(), Math.random(), Math.random()); this.mesh.setMatrixAt(i, m);
      this.mesh.setColorAt(i, c.setHex(colours[i % colours.length]).multiplyScalar(0.75 + Math.random() * 0.3));
    }
    this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = false; this.mesh.visible = false;
  }

  /** Call every frame: `t` in seconds, `centre` what the camera looks at (on the ground), `height` the camera's height above it. */
  update(t: number, centre: THREE.Vector3, height: number) {
    const amount = autumnUniform.value * (1 - THREE.MathUtils.smoothstep(height, 45, 90));
    this.mesh.visible = amount > 0.02;
    if (!this.mesh.visible) return;
    this.uTime.value = t; this.uCentre.value.copy(centre); this.uAmount.value = amount;
  }
}
