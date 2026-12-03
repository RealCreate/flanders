import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** The miniature blur (tilt-shift), cheaply: the picture is blurred once at half its size (a quarter of the pixels, two 9-tap passes), then a single
 *  full-size pass mixes the sharp picture with the blurred one, sharp across a band in the middle and fully blurred at the top and bottom edge, as in a photo
 *  of a model village. Three's own tilt-shift shaders run two 9-tap passes at full size; this costs about a third of that, so it suits phones too.
 *
 *  `blur` is how far apart the taps lie, in pixels of a 1080-line picture (scaled to the real height, so every screen sees the same blur). */
export class MiniaturePass extends Pass {
  blur = 4.5;
  private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget;
  private blurMat: THREE.ShaderMaterial; private mixMat: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();

  constructor() {
    super();
    const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(1, 1, opts); this.b = new THREE.WebGLRenderTarget(1, 1, opts);
    const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, step: { value: new THREE.Vector2() } }, vertexShader,
      // a 9-tap blur along `step` (the weights of a Gaussian, the same as three's tilt-shift)
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 step; varying vec2 vUv;
        void main() {
          vec4 s = texture2D(tDiffuse, vUv) * 0.1633;
          s += (texture2D(tDiffuse, vUv - 4.0 * step) + texture2D(tDiffuse, vUv + 4.0 * step)) * 0.051;
          s += (texture2D(tDiffuse, vUv - 3.0 * step) + texture2D(tDiffuse, vUv + 3.0 * step)) * 0.0918;
          s += (texture2D(tDiffuse, vUv - 2.0 * step) + texture2D(tDiffuse, vUv + 2.0 * step)) * 0.12245;
          s += (texture2D(tDiffuse, vUv - 1.0 * step) + texture2D(tDiffuse, vUv + 1.0 * step)) * 0.1531;
          gl_FragColor = s;
        }`,
    });
    this.mixMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tBlur: { value: null } }, vertexShader,
      fragmentShader: `uniform sampler2D tDiffuse, tBlur; varying vec2 vUv;
        void main() {
          // sharp within 0.1 of the middle, fully soft from 0.45 out
          float k = smoothstep(0.1, 0.45, abs(vUv.y - 0.5));
          gl_FragColor = mix(texture2D(tDiffuse, vUv), texture2D(tBlur, vUv), k);
        }`,
    });
  }

  override setSize(w: number, h: number) { const hw = Math.max(1, Math.ceil(w / 2)), hh = Math.max(1, Math.ceil(h / 2)); this.a.setSize(hw, hh); this.b.setSize(hw, hh); }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const k = this.blur * readBuffer.height / 1080;   // tap spacing in full-size pixels
    // across, from the full picture into the half-size target (its linear filter averages the four pixels each texel covers)
    this.blurMat.uniforms.tDiffuse.value = readBuffer.texture; this.blurMat.uniforms.step.value.set(k / readBuffer.width, 0);
    this.quad.material = this.blurMat; renderer.setRenderTarget(this.a); this.quad.render(renderer);
    // and down
    this.blurMat.uniforms.tDiffuse.value = this.a.texture; this.blurMat.uniforms.step.value.set(0, k / readBuffer.height);
    renderer.setRenderTarget(this.b); this.quad.render(renderer);
    // mix with the sharp picture
    this.mixMat.uniforms.tDiffuse.value = readBuffer.texture; this.mixMat.uniforms.tBlur.value = this.b.texture;
    this.quad.material = this.mixMat;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (this.clear) renderer.clear();
    this.quad.render(renderer);
  }

  override dispose() { this.a.dispose(); this.b.dispose(); this.blurMat.dispose(); this.mixMat.dispose(); this.quad.dispose(); }
}
