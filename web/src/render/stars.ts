import * as THREE from 'three';

/** The night sky: a few thousand stars and the moon, drawn as points on the far plane behind everything (like three's Sky), fading in with the night.
 *  Stars twinkle a little and thin out towards the horizon, where the haze is; the moon stands where the night light comes from (Atmosphere.lightDirection). */
export class NightSky {
  /** The stars and the moon, and behind them a dark blue glow that lifts the sky near the horizon (the Sky shader goes black once the sun is down). */
  readonly group = new THREE.Group();
  readonly points: THREE.Points;
  private mat: THREE.ShaderMaterial;
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private moon = 0;

  constructor(count = 2600, seed = 7) {
    let s = seed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const pos = new Float32Array((count + 1) * 3), size = new Float32Array(count + 1), tone = new Float32Array(count + 1);
    for (let i = 0; i < count; i++) {
      // uniform over the upper half of the sphere, a little below the horizon too (hills hide it)
      const y = rnd() * 1.05 - 0.05, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
      const b = rnd();
      size[i] = 1 + b ** 6 * 2.6;        // mostly faint pinpricks, a handful of bright ones
      tone[i] = rnd();                   // colour (blue-white .. warm) and twinkle phase
    }
    this.moon = count; size[count] = 34; tone[count] = -1;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    g.setAttribute('tone', new THREE.BufferAttribute(tone, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);   // never culled: the points are placed around the camera in the shader
    this.mat = new THREE.ShaderMaterial({
      uniforms: { night: { value: 0 }, time: { value: 0 }, scale: { value: 1 } },
      vertexShader: `attribute float size; attribute float tone; uniform float night, time, scale;
        varying float vA; varying vec3 vC; varying float vMoon;
        void main() {
          vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 1000.0, 1.0);
          p.z = p.w;                                   // on the far plane, behind the scene
          gl_Position = p;
          vMoon = tone < 0.0 ? 1.0 : 0.0;
          float h = clamp(position.y * 6.0, 0.0, 1.0); // haze near the horizon
          float tw = 0.75 + 0.25 * sin(time * (1.3 + tone * 2.0) + tone * 60.0);
          vA = night * (vMoon > 0.5 ? smoothstep(-0.05, 0.12, position.y) : h * h * tw);
          vC = vMoon > 0.5 ? vec3(1.0, 0.97, 0.88) : mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), tone);
          gl_PointSize = size * scale;
        }`,
      fragmentShader: `varying float vA; varying vec3 vC; varying float vMoon;
        void main() {
          vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0;
          float a;
          if (vMoon > 0.5) {
            float disc = 1.0 - smoothstep(0.34, 0.38, r);
            // a few darker "seas" on the face
            float seas = (1.0 - smoothstep(0.0, 0.16, length(d - vec2(-0.05, 0.06)))) * 0.25 + (1.0 - smoothstep(0.0, 0.1, length(d - vec2(0.08, -0.05)))) * 0.2;
            float halo = pow(1.0 - smoothstep(0.3, 1.0, r), 2.0) * 0.12;
            a = disc * (1.0 - seas) * 1.25 + halo;
          } else {
            a = (1.0 - smoothstep(0.0, 1.0, r)) * 1.6;
          }
          if (a * vA < 0.003) discard;
          gl_FragColor = vec4(vC * a * vA, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = -1;   // right after the sky dome, before the scene
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
      uniforms: { night: { value: 0 } },
      vertexShader: `varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 1000.0, 1.0); p.z = p.w; gl_Position = p; }`,
      fragmentShader: `uniform float night; varying vec3 vDir;
        void main() {
          float h = clamp(normalize(vDir).y, 0.0, 1.0);
          vec3 c = mix(vec3(0.03, 0.045, 0.1), vec3(0.003, 0.006, 0.02), pow(h, 0.35));   // the night fog's colour at the horizon, near black overhead
          gl_FragColor = vec4(c * night, 1.0);
        }`,
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -2;
    this.group.add(this.dome, this.points); this.group.visible = false;
  }

  /** How dark it is (0 day .. 1 night), the moon's direction, the clock in seconds and the device pixel ratio (point sizes are in CSS pixels). */
  update(night: number, moonDir: THREE.Vector3, seconds: number, pixelRatio: number) {
    const u = this.mat.uniforms;
    // the stars show only once the sky has really darkened
    const n = THREE.MathUtils.smoothstep(night, 0.35, 0.9);
    u.night.value = n; u.time.value = seconds; u.scale.value = pixelRatio;
    this.dome.material.uniforms.night.value = n;
    this.group.visible = n > 0.001;
    const p = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    if (p.getX(this.moon) !== moonDir.x || p.getY(this.moon) !== moonDir.y || p.getZ(this.moon) !== moonDir.z) {
      p.setXYZ(this.moon, moonDir.x, moonDir.y, moonDir.z);
      p.addUpdateRange(this.moon * 3, 3); p.needsUpdate = true;
    }
  }

  dispose() { this.points.geometry.dispose(); this.mat.dispose(); this.dome.geometry.dispose(); this.dome.material.dispose(); }
}
