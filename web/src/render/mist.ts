import * as THREE from 'three';
import { WIND } from './clouds';

/** Morning mist: low sheets of haze lying over the rivers, the lakes and the low meadows round them at dawn, thinning as the sun climbs. Three thin layers just
 *  above the rivers' level, each a drifting noise, so the ground shows through them and only low land is wrapped: the hills and the village on its rise stand
 *  clear above. They follow the camera, fade out towards their edge and close to the camera, and are drawn only while there is mist. Only a look. */

const SIZE = 700, LAYERS = [0.2, 0.8, 1.6], WHITE = new THREE.Color(1, 1, 1);

/** How misty the morning is at a time of day (0 night .. 0.25 sunrise .. 0.5 noon): it gathers before dawn and burns off by mid-morning. */
export function mistAt(phase: number): number {
  const s = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return s(0.17, 0.24, phase) * (1 - s(0.3, 0.4, phase));
}

export class Mist {
  readonly group = new THREE.Group();
  private mat: THREE.ShaderMaterial;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMist: { value: 0 }, uTime: { value: 0 }, uCol: { value: new THREE.Color(0.86, 0.88, 0.92) }, uCentre: { value: new THREE.Vector2() }, uWind: { value: new THREE.Vector2(WIND.x, WIND.z) }, uLayer: { value: 0 } },
      vertexShader: `varying vec3 vWP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uMist, uTime, uLayer; uniform vec3 uCol; uniform vec2 uCentre, uWind; varying vec3 vWP;
        float h(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vWP.xz - uWind * uTime * (0.6 + uLayer * 0.3) + vec2(91.0, 47.0) + uLayer * 13.0;
          float m = n(p * 0.035) * 0.55 + n(p * 0.09 + 3.1) * 0.3 + n(p * 0.23 + 7.7) * 0.15;
          float wisps = smoothstep(0.42, 0.8, m);
          float d = length(vWP.xz - uCentre), edge = 1.0 - smoothstep(${(SIZE * 0.32).toFixed(1)}, ${(SIZE * 0.48).toFixed(1)}, d);
          float nearCam = smoothstep(4.0, 26.0, length(vWP - cameraPosition));
          float a = uMist * wisps * edge * nearCam * (0.17 - uLayer * 0.035);
          if (a < 0.004) discard;
          gl_FragColor = vec4(uCol, a);
        }`,
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    });
    LAYERS.forEach((y, i) => {
      const m = this.mat.clone(); m.uniforms = { ...this.mat.uniforms, uLayer: { value: i } };
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), m);
      sheet.position.y = y; sheet.renderOrder = 3; sheet.frustumCulled = false; this.group.add(sheet);
    });
    this.group.visible = false;
  }

  /** The time of day (`phase`), the clock in seconds, the camera's focus, and the fog's colour (the mist takes on the light of the morning). */
  /** `base`: the height the sheets lie above (the rivers' natural level: the land round a river, and a village built just above it, are wrapped). */
  setBase(base: number) { this.group.position.y = base; }

  update(phase: number, seconds: number, cx: number, cz: number, fog: THREE.Color) {
    const m = mistAt(phase);
    this.group.visible = m > 0.01;
    if (!this.group.visible) return;
    const u = this.mat.uniforms;
    u.uMist.value = m; u.uTime.value = seconds; u.uCentre.value.set(cx, cz);
    u.uCol.value.copy(fog).lerp(WHITE, 0.55);
    for (const s of this.group.children) { s.position.x = Math.round(cx / 10) * 10; s.position.z = Math.round(cz / 10) * 10; }
  }
}
