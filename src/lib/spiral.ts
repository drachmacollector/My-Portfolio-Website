import * as THREE from "three";

/**
 * Spiral gallery: every card is bent onto a horizontal cylinder and twisted along it,
 * so the row of renders reads as one ribbon screwing sideways. Moving the gallery
 * (scroll, wheel, drag) slides the cards along the axis, which also spins them.
 * The hovered card unwinds into a flat rectangle and the whole thing stops drifting.
 *
 * Deformation runs on the CPU (11 cards × ~900 vertices) so the raycaster can hit the
 * bent geometry exactly.
 */

export type SpiralItem = { still: string; video?: string; title: string };

type Card = {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  base: Float32Array; // undeformed (u, v) per vertex
  w: number;
  center: number; // position along the strip, before scrolling
  flat: number; // 0 = spiral, 1 = flat rectangle
  video?: HTMLVideoElement;
  videoTex?: THREE.VideoTexture;
};

const H = 2.7; // card height (world units)
const GAP = 0.25;
const R = 1.0; // cylinder radius
const TWIST = 0.42; // radians per unit along the axis
const SEG_X = 44;
const SEG_Y = 18;
const CAM_Z = 10;
const FOV = 30;
const LIFT = 2; // how far the flat card comes forward
const GROW = 1.3; // and how much it grows
const LINE_H = 0.19; // height of the type line
const LINE_TILE = LINE_H * (2048 / 64); // world width of one texture repeat

const vert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

// Textures are left in their raw colour space and the shader writes them straight out,
// so a flat card shows the exact pixels of the still or video, untouched.
const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uDim;
  uniform float uFlat;
  varying vec2 vUv;
  varying vec3 vView;
  void main() {
    vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
    float facing = abs(n.z);
    vec3 col = texture2D(uMap, vUv).rgb;
    if (gl_FrontFacing) {
      col *= mix(0.42, 1.0, pow(facing, 0.7));
    } else {
      // The back of the sheet: a dim, desaturated ghost of the print.
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = vec3(mix(0.18, 0.42, l)) * mix(0.5, 1.0, facing);
    }
    col *= mix(1.0, 0.5, uDim);
    col = mix(col, texture2D(uMap, vUv).rgb, uFlat * (gl_FrontFacing ? 1.0 : 0.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Spiral {
  onHover?: (i: number | null) => void;
  onCenter?: (i: number) => void;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  private cards: Card[] = [];
  private length = 0;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private pointer: { x: number; y: number } | null = null;
  private hovered: number | null = null;
  private centered = -1;

  private base = 0; // driven by page scroll
  private extra = 0; // driven by wheel / drag / drift
  private current = 0;
  private velocity = 0;
  private visible = false;
  private paused = false;
  private disposed = false;
  private viewW = 10;

  private line: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private lineCanvas = document.createElement("canvas");
  private lineTex: THREE.CanvasTexture;
  private lineText = "";

  constructor(
    private host: HTMLElement,
    private items: SpiralItem[],
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.domElement.style.display = "block";
    host.appendChild(this.renderer.domElement);
    this.camera.position.set(0, 0, CAM_Z);

    const loader = new THREE.TextureLoader();
    items.forEach((item, i) => {
      // Placeholder aspect; corrected once the still loads.
      const w = H * (16 / 9);
      const mat = new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        side: THREE.DoubleSide,
        uniforms: { uMap: { value: null }, uDim: { value: 0 }, uFlat: { value: 0 } },
      });
      const geo = new THREE.PlaneGeometry(1, 1, SEG_X, SEG_Y);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.userData.index = i;
      mesh.visible = false;
      this.scene.add(mesh);
      const card: Card = { mesh, base: new Float32Array(0), w, center: 0, flat: 0 };
      this.cards.push(card);
      this.setWidth(card, w);

      loader.load(item.still, (tex) => {
        if (this.disposed) return tex.dispose();
        tex.anisotropy = 4;
        const img = tex.image as HTMLImageElement;
        mat.uniforms.uMap.value = tex;
        this.setWidth(card, H * (img.width / img.height));
        this.layout();
        mesh.visible = true;
      });
    });
    this.layout();

    // The thin line of type running through the axis of the spiral.
    this.lineCanvas.width = 2048;
    this.lineCanvas.height = 64;
    this.lineTex = new THREE.CanvasTexture(this.lineCanvas);
    this.lineTex.wrapS = THREE.RepeatWrapping;
    this.lineTex.colorSpace = THREE.SRGBColorSpace;
    this.line = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.lineTex, transparent: true, depthWrite: false }),
    );
    this.line.renderOrder = 2;
    this.scene.add(this.line);

    this.resize();
  }

  /** Card i's resting distance from the start of the strip, so callers can map scroll to it. */
  offsetOf(i: number) {
    return this.cards[i]?.center ?? 0;
  }

  get total() {
    return this.length;
  }

  setBase(v: number) {
    this.base = v;
  }

  nudge(d: number) {
    this.extra += d;
  }

  /** Bring card i to the middle (keyboard focus). */
  focus(i: number | null) {
    if (i === null) return this.setHover(null);
    this.extra = this.cards[i].center - this.base;
    this.setHover(i);
  }

  setVisible(v: boolean) {
    this.visible = v;
    if (!v) this.setHover(null);
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) this.cards.forEach((c) => c.video?.pause());
    else if (this.hovered !== null) this.playVideo(this.hovered);
  }

  setPointer(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer = { x: clientX - r.left, y: clientY - r.top };
  }

  clearPointer() {
    this.pointer = null;
    this.setHover(null);
  }

  /** Card under a client point, if any. */
  pick(clientX: number, clientY: number): number | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    const hit = this.ray.intersectObjects(
      this.cards.map((c) => c.mesh).filter((m) => m.visible),
      false,
    )[0];
    return hit ? (hit.object.userData.index as number) : null;
  }

  /** World units per CSS pixel at the axis, for converting drags. */
  get unitsPerPx() {
    return this.viewW / Math.max(1, this.renderer.domElement.clientWidth);
  }

  resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.camera.aspect = w / h;
    // Keep the spiral's thickness steady relative to the box height, but never let
    // narrow screens show less than ~1.4 cards across.
    const viewH = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const minW = H * (16 / 9) * 1.4;
    const zoom = Math.min(1, (viewH * this.camera.aspect) / minW);
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
    this.viewW = (viewH * this.camera.aspect) / zoom;
    this.line.scale.set(this.viewW * 1.05, LINE_H, 1);
    this.lineTex.repeat.set((this.viewW * 1.05) / LINE_TILE, 1);
  }

  /** Advance one frame. dt in seconds. */
  tick(dt: number) {
    if (!this.visible || this.disposed) return;
    dt = Math.min(dt, 1 / 20);

    if (!this.paused && this.hovered === null) this.extra += dt * 0.22; // idle drift
    // No looping: keep the view between the start of the strip and the last card.
    const lo = Math.min(this.base, 0);
    const hi = Math.max(this.base, this.cards[this.cards.length - 1].center);
    const target = THREE.MathUtils.clamp(this.base + this.extra, lo, hi);
    this.extra = target - this.base;
    const prev = this.current;
    this.current += (target - this.current) * (1 - Math.exp(-dt * 5));
    this.velocity += ((this.current - prev) / Math.max(dt, 1e-4) - this.velocity) * 0.15;

    // Hover is resolved against last frame's geometry, which is what the user sees.
    if (this.pointer && !this.paused) {
      const r = this.renderer.domElement.getBoundingClientRect();
      this.setHover(this.pick(this.pointer.x + r.left, this.pointer.y + r.top));
    }

    const swirl = Math.min(1, Math.abs(this.velocity) / 6);
    const phase = this.current * 0.22;
    let best = Infinity;
    let center = 0;

    this.cards.forEach((c, i) => {
      const want = this.hovered === i ? 1 : 0;
      c.flat += (want - c.flat) * (1 - Math.exp(-dt * (want ? 7 : 5)));
      const f = c.flat * c.flat * (3 - 2 * c.flat);

      const cx = c.center - this.current;
      if (Math.abs(cx) < best) {
        best = Math.abs(cx);
        center = i;
      }

      const pos = c.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const b = c.base;
      const wobble = 0.16 + swirl * 0.22;
      for (let k = 0, j = 0; k < b.length; k += 2, j += 3) {
        const u = b[k];
        const v = b[k + 1];
        const X = cx + u;
        const theta = X * TWIST + phase;
        const r = R * (1 + wobble * Math.sin(X * 0.52 + phase * 1.7));
        const phi = theta + v / R;
        const sx = X;
        const sy = r * Math.sin(phi);
        const sz = r * Math.cos(phi);
        arr[j] = sx + (cx + u * GROW - sx) * f;
        arr[j + 1] = sy + (v * GROW - sy) * f;
        arr[j + 2] = sz + (R + LIFT - sz) * f;
      }
      pos.needsUpdate = true;
      c.mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 0, 0), c.w * GROW + R + LIFT);
      c.mesh.renderOrder = f > 0.01 ? 1 : 0;
      c.mesh.material.uniforms.uFlat.value = f;
      const dim = this.hovered !== null && this.hovered !== i ? 1 : 0;
      const u = c.mesh.material.uniforms.uDim;
      u.value += (dim - u.value) * (1 - Math.exp(-dt * 6));
    });

    if (center !== this.centered) {
      this.centered = center;
      this.onCenter?.(center);
    }
    this.drawLine(this.items[this.hovered ?? center].title);
    this.lineTex.offset.x = ((this.current * 0.35) / LINE_TILE) % 1;

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.cards.forEach((c) => {
      c.mesh.geometry.dispose();
      (c.mesh.material.uniforms.uMap.value as THREE.Texture | null)?.dispose();
      c.mesh.material.dispose();
      c.videoTex?.dispose();
      if (c.video) {
        c.video.pause();
        c.video.removeAttribute("src");
        c.video.load();
      }
    });
    this.lineTex.dispose();
    this.line.geometry.dispose();
    this.line.material.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------------------------------------------------------------------------

  private setWidth(card: Card, w: number) {
    card.w = w;
    const base = new Float32Array((SEG_X + 1) * (SEG_Y + 1) * 2);
    // Same vertex order as PlaneGeometry: rows top to bottom, columns left to right.
    for (let iy = 0, k = 0; iy <= SEG_Y; iy++) {
      for (let ix = 0; ix <= SEG_X; ix++, k++) {
        base[k * 2] = (ix / SEG_X - 0.5) * w;
        base[k * 2 + 1] = (0.5 - iy / SEG_Y) * H;
      }
    }
    card.base = base;
  }

  private layout() {
    // The first card's left edge sits at 0, i.e. the middle of the screen before scrolling.
    let x = this.cards[0].w / 2;
    this.cards.forEach((c, i) => {
      if (i > 0) x += this.cards[i - 1].w / 2 + GAP + c.w / 2;
      c.center = x;
    });
    const last = this.cards[this.cards.length - 1];
    this.length = x + last.w / 2;
  }

  private setHover(i: number | null) {
    if (i === this.hovered) return;
    if (this.hovered !== null) this.cards[this.hovered].video?.pause();
    this.hovered = i;
    if (i !== null && !this.paused) this.playVideo(i);
    this.onHover?.(i);
  }

  private playVideo(i: number) {
    const c = this.cards[i];
    const src = this.items[i].video;
    if (!src) return;
    if (!c.video) {
      const v = document.createElement("video");
      v.src = src;
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.crossOrigin = "anonymous";
      v.preload = "auto";
      c.video = v;
      v.addEventListener(
        "playing",
        () => {
          if (this.disposed) return;
          const t = new THREE.VideoTexture(v);
          c.videoTex = t;
          c.mesh.material.uniforms.uMap.value = t;
        },
        { once: true },
      );
    }
    c.video.play().catch(() => {});
  }

  private drawLine(title: string) {
    if (title === this.lineText) return;
    this.lineText = title;
    const ctx = this.lineCanvas.getContext("2d")!;
    const { width, height } = this.lineCanvas;
    ctx.clearRect(0, 0, width, height);
    ctx.font = `30px Aostala, Georgia, serif`;
    ctx.fillStyle = "rgba(239, 231, 220, 0.78)"; // bone
    ctx.textBaseline = "middle";
    const word = title.toUpperCase();
    const chunk = `${word}  (${word.replace(/\s+/g, "")})  RENDER.${word.replace(/\s+/g, "_")}  ·  `;
    const spaced = chunk.split("").join(" ");
    // Squeeze a whole number of repeats into the canvas so the texture tiles without a seam.
    const cw = ctx.measureText(spaced).width;
    const n = Math.max(1, Math.round(width / cw));
    ctx.save();
    ctx.scale(width / (n * cw), 1);
    for (let k = 0; k < n; k++) ctx.fillText(spaced, k * cw, height / 2 + 2);
    ctx.restore();
    this.lineTex.needsUpdate = true;
  }
}
