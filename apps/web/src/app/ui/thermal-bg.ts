import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';

/**
 * Animated "thermal contour" background, rendered with a tiny WebGL2 shader.
 * Original implementation: layered simplex noise -> repeating contour bands ->
 * heat-map palette, masked so the glow hugs the edges and leaves the center
 * dark for typography. Rendered at low resolution on purpose (soft look, cheap).
 */
export type ThermalMode = 'edges' | 'ripples' | 'swirl' | 'full' | 'top' | 'warp';
export type ThermalPalette = 'lime' | 'lavender' | 'coral' | 'aqua' | 'amber' | 'violet' | 'prism';

const PALETTES: Record<ThermalPalette, string[]> = {
  // dark -> bright, 7 stops (thermal camera style)
  lime: ['#1f1f1f', '#3b2f8f', '#5b63f0', '#a1a2f7', '#f7948b', '#cded74', '#aff4f6'],
  lavender: ['#1f1f1f', '#2c2470', '#4c46d6', '#8f90ff', '#6dbb4c', '#cded74', '#f2ffd9'],
  coral: ['#1f1f1f', '#4a1f3a', '#c2465e', '#f7948b', '#7d8cff', '#4fc5cc', '#cded74'],
  aqua: ['#1f1f1f', '#14385a', '#2b7fd1', '#4fc5cc', '#aff4f6', '#a1a2f7', '#f7948b'],
  amber: ['#1f1f1f', '#4a2a18', '#c76a2b', '#fec76a', '#f7948b', '#a1a2f7', '#fff3d6'],
  violet: ['#1f1f1f', '#2a1f5c', '#4a3896', '#7b5cff', '#a1a2f7', '#f7948b', '#ffe3f1'],
  prism: ['#1f1f1f', '#3b2f8f', '#4fc5cc', '#cded74', '#f7948b', '#a1a2f7', '#ffffff'],
};

const MODES: Record<ThermalMode, number> = { edges: 0, ripples: 1, swirl: 2, full: 3, top: 4, warp: 5 };

const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uSeed;
uniform float uMode;
uniform float uEnergy;
uniform vec3 uPal[7];
out vec4 outColor;

// --- 3D simplex noise (Ian McEwan / Ashima Arts, MIT) ---
vec3 mod289(vec3 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x*34.0)+1.0)*x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

float fbm(vec3 p){
  float s = 0.0, a = 0.55;
  for (int i = 0; i < 4; i++) { s += a * snoise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return s;
}

vec3 ramp(float t){
  t = clamp(t, 0.0, 1.0) * 6.0;
  int i = int(floor(t));
  int j = min(i + 1, 6);
  float f = smoothstep(0.0, 1.0, fract(t));
  return mix(uPal[i], uPal[j], f);
}

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float t = uTime * 0.07 * uEnergy + uSeed;

  float heat = 0.0;   // 0 = background, 1 = hottest

  if (uMode < 0.5) {
    // edges: blobs pushing in from top and bottom
    float n = fbm(vec3(p * vec2(1.4, 2.2), t));
    float n2 = fbm(vec3(p * 3.0 + 4.0, t * 1.3));
    float dTop = 1.0 - uv.y, dBot = uv.y;
    float d = min(dTop + 0.05 * sin(uv.x * 5.0 + t * 2.0), dBot);
    float reach = 0.22 + 0.1 * n;
    heat = clamp((reach - d) / reach, 0.0, 1.0);
    heat = pow(heat, 0.8) * (0.75 + 0.35 * n2);
  } else if (uMode < 1.5) {
    // ripples: concentric arcs emitted from top and bottom centers
    // elliptical arcs, wider than tall, centered just outside top and bottom
    vec2 q = vec2((uv.x - 0.5) * aspect * 0.9, uv.y);
    float rTop = length((q - vec2(0.0, 1.02)) * vec2(1.0, 1.25));
    float rBot = length((q - vec2(0.0, -0.02)) * vec2(1.0, 1.25));
    float r = min(rTop, rBot);
    float wob = 0.025 * fbm(vec3(p * 2.5, t));
    float rings = 0.5 + 0.5 * sin((r + wob) * 34.0 - uTime * 1.8 * uEnergy);
    rings = smoothstep(0.15, 0.95, rings);
    float fall = smoothstep(0.46, 0.08, r);
    heat = rings * fall + fall * fall * 0.35;
  } else if (uMode < 2.5) {
    // swirl: liquid bands sweeping diagonally (top-left and bottom-right)
    vec2 q = p * rot(0.5 + 0.15 * sin(t));
    float n = fbm(vec3(q * 1.3 + vec2(0.0, t * 0.4), t * 0.6));
    float band = q.y * 3.2 + n * 1.4;
    float d = abs(p.x * 0.6 + p.y) ;
    float mask = smoothstep(0.08, 0.42, d);
    heat = (0.5 + 0.5 * sin(band * 3.14159)) * mask;
  } else if (uMode < 3.5) {
    // full: thermal field everywhere (used behind images / share cards)
    float n = fbm(vec3(p * 1.5, t));
    heat = 0.35 + 0.65 * (0.5 + 0.5 * n);
  } else if (uMode < 4.5) {
    // top: glow only on the upper area
    float n = fbm(vec3(p * vec2(1.4, 2.0), t));
    float reach = 0.34 + 0.1 * n;
    heat = clamp((reach - (1.0 - uv.y)) / reach, 0.0, 1.0);
  } else {
    // warp: hyperspace streaks
    vec2 c = p;
    float ang = atan(c.y, c.x);
    float rad = length(c);
    float streak = fbm(vec3(ang * 3.0, rad * 0.6 - uTime * 0.9 * uEnergy, 0.0));
    heat = smoothstep(0.05, 0.6, rad) * (0.4 + 0.6 * streak);
  }

  // contour banding: repeat the ramp a few times like iso-lines on a map
  float bands = heat * 2.2;
  float tri = 1.0 - abs(fract(bands) * 2.0 - 1.0);
  float level = mix(tri, heat, 0.35);
  vec3 col = ramp(level * smoothstep(0.0, 0.25, heat));
  col = mix(uPal[0], col, smoothstep(0.02, 0.22, heat));

  outColor = vec4(col, 1.0);
}`;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

@Component({
  selector: 'sl-thermal-bg',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas aria-hidden="true"></canvas>`,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      overflow: hidden;
      background: var(--bg);
      pointer-events: none;
    }
    canvas {
      width: 100%;
      height: 100%;
      display: block;
      filter: blur(6px) saturate(1.1);
      transform: scale(1.03);
    }
  `,
})
export class ThermalBg {
  readonly palette = input<ThermalPalette>('lime');
  readonly mode = input<ThermalMode>('edges');
  readonly seed = input(0);
  /** Speed multiplier. */
  readonly energy = input(1);
  /** Render scale (0-1). Low = softer + cheaper. */
  readonly quality = input(0.4);
  /** Keep drawing buffer so the canvas can be captured to PNG. */
  readonly capturable = input(false);
  /** Freeze the animation (e.g. while exporting). */
  readonly paused = input(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private gl: WebGL2RenderingContext | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private raf = 0;
  private start = performance.now();
  private pausedAt = 0;
  private resizeObserver?: ResizeObserver;
  private visible = true;
  private palFrom: number[] = [];
  private palTo: number[] = [];
  private palNow: number[] = [];
  private palT0 = 0;

  private stepPalette(now: number) {
    if (!this.gl || !this.palTo.length) return;
    const k = Math.min(1, (now - this.palT0) / 800);
    if (k >= 1 && this.palNow === this.palTo) return;
    const e = 1 - Math.pow(1 - k, 3);
    this.palNow = k >= 1 ? this.palTo : this.palTo.map((v, i) => this.palFrom[i] + (v - this.palFrom[i]) * e);
    this.gl.uniform3fv(this.uniforms['uPal'], this.palNow);
  }

  constructor() {
    afterNextRender(() => this.init());

    effect(() => {
      const target = PALETTES[this.palette()].flatMap(hexToRgb);
      if (!this.gl) return;
      // tween from whatever is on screen to the new palette
      this.palFrom = this.palNow.length ? [...this.palNow] : target;
      this.palTo = target;
      this.palT0 = performance.now();
    });
    effect(() => {
      const gl = this.gl;
      if (!gl) return;
      gl.uniform1f(this.uniforms['uMode'], MODES[this.mode()]);
      gl.uniform1f(this.uniforms['uSeed'], this.seed() * 13.37);
      gl.uniform1f(this.uniforms['uEnergy'], this.energy());
    });

    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.raf);
      this.resizeObserver?.disconnect();
      this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    });
  }

  private init() {
    const canvas = this.canvas().nativeElement;
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: this.capturable(),
      powerPreference: 'low-power',
    });
    if (!gl) {
      this.host.nativeElement.classList.add('no-webgl');
      return;
    }
    const program = this.compile(gl);
    if (!program) return;
    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const name of ['uRes', 'uTime', 'uSeed', 'uMode', 'uEnergy', 'uPal']) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
    this.gl = gl;
    this.palTo = this.palNow = PALETTES[this.palette()].flatMap(hexToRgb);
    gl.uniform3fv(this.uniforms['uPal'], this.palNow);
    gl.uniform1f(this.uniforms['uMode'], MODES[this.mode()]);
    gl.uniform1f(this.uniforms['uSeed'], this.seed() * 13.37);
    gl.uniform1f(this.uniforms['uEnergy'], this.energy());

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();

    const io = new IntersectionObserver(([entry]) => (this.visible = entry.isIntersecting));
    io.observe(canvas);

    const frame = (now: number) => {
      this.raf = requestAnimationFrame(frame);
      if (!this.visible) return;
      if (this.paused()) {
        if (!this.pausedAt) this.pausedAt = now;
        return;
      }
      if (this.pausedAt) {
        this.start += now - this.pausedAt;
        this.pausedAt = 0;
      }
      this.stepPalette(now);
      gl.uniform1f(this.uniforms['uTime'], (now - this.start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    this.raf = requestAnimationFrame(frame);
  }

  private resize() {
    const gl = this.gl;
    if (!gl) return;
    const canvas = gl.canvas as HTMLCanvasElement;
    const scale = Math.min(window.devicePixelRatio || 1, 2) * this.quality();
    const w = Math.max(16, Math.round(canvas.clientWidth * scale));
    const h = Math.max(16, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(this.uniforms['uRes'], w, h);
      gl.uniform1f(this.uniforms['uTime'], (performance.now() - this.start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  private compile(gl: WebGL2RenderingContext): WebGLProgram | null {
    const make = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    };
    const vs = make(gl.VERTEX_SHADER, VERT);
    const fs = make(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    if (!p) return null;
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }
}
