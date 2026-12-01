/* O relevo do cerrado em curvas de nível (three.js), atrás da prévia do manifesto.
   Um campo de altura suave vira linhas de contorno finas, como a carta topográfica da fazenda vista de cima; a cada
   quinta linha, um traço mais firme. Uma curva vermelha (o fio da marca) sobe pelo relevo conforme a leitura avança,
   e o terreno cresce de leve embaixo do ponteiro. Sem pontos, só linhas. Para quando a seção sai da tela. */
import * as THREE from '../vendor/three.module.min.js';

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec2 uView;
uniform float uTempo;
uniform float uProg;
uniform vec2 uPonteiro;
uniform float uForca;
uniform vec3 uFundo;
uniform vec3 uFundo2;
uniform vec3 uVermelho;
uniform float uEstreito;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int k = 0; k < 5; k++) { v += a * ruido(p); p = r * p * 2.02 + 7.3; a *= 0.5; }
  return v;
}

void main() {
  float asp = uView.x / uView.y;
  vec2 p = vec2(vUv.x * asp, vUv.y);
  // o relevo anda devagar, e a rolagem empurra o mapa como um sobrevoo
  vec2 q = p * (uEstreito > 0.5 ? 2.1 : 1.55) + vec2(uTempo * 0.012, uTempo * 0.008 + uProg * 0.9);
  float h = fbm(q + 0.35 * vec2(fbm(q + 3.1), fbm(q + 8.7)));
  // o ponteiro levanta um morro suave
  vec2 m = vec2(uPonteiro.x * asp, uPonteiro.y);
  float dm = distance(p, m);
  h += uForca * 0.16 * exp(-dm * dm * 9.0);

  // curvas de nível: finas, e uma mais firme a cada cinco
  float n = 26.0;
  float f = h * n;
  float w = fwidth(f);
  float fina = 1.0 - smoothstep(0.0, 1.15, abs(fract(f - 0.5) - 0.5) / max(w, 1e-4));
  float g = f / 5.0;
  float wg = fwidth(g);
  float firme = 1.0 - smoothstep(0.0, 1.4, abs(fract(g - 0.5) - 0.5) / max(wg, 1e-4));

  // o texto fica à esquerda: as linhas rareiam ali para a leitura ficar limpa
  float lado = uEstreito > 0.5 ? mix(0.4, 0.75, vUv.y) : mix(0.32, 1.0, smoothstep(0.18, 0.78, vUv.x));
  float a = (fina * 0.085 + firme * 0.17) * lado;

  // a curva vermelha: um nível do relevo que sobe com a leitura
  float alvo = mix(0.30, 0.70, uProg);
  float dv = abs(h - alvo) / max(fwidth(h), 1e-4);
  float fio = 1.0 - smoothstep(0.0, 1.6, dv);
  float brilho = exp(-abs(h - alvo) * 55.0) * 0.22;

  vec3 cor = mix(uFundo2, uFundo, smoothstep(0.0, 1.1, length(vUv - vec2(0.72, 0.42))));
  cor = mix(cor, vec3(1.0), a);
  cor = mix(cor, uVermelho, clamp(fio * 0.95 + brilho * lado, 0.0, 1.0));
  gl_FragColor = vec4(cor, 1.0);
}`;

export function iniciar(secao, tela, opcoes = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: false, alpha: false, powerPreference: 'low-power' });
  } catch (e) { return null; }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  const cor = (h) => new THREE.Vector3(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);
  const u = {
    uView: { value: new THREE.Vector2(1, 1) },
    uTempo: { value: 0 },
    uProg: { value: 0 },
    uPonteiro: { value: new THREE.Vector2(0.7, 0.5) },
    uForca: { value: 0 },
    uFundo: { value: cor(0x0A0F51) },
    uFundo2: { value: cor(0x141A6B) },
    uVermelho: { value: cor(0xD41D22) },
    uEstreito: { value: 0 },
  };
  const cena = new THREE.Scene();
  const camera = new THREE.Camera();
  cena.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, depthTest: false, depthWrite: false })));

  function tamanho() {
    const w = tela.clientWidth, h = tela.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    u.uView.value.copy(renderer.getDrawingBufferSize(new THREE.Vector2()));
    u.uEstreito.value = w < 760 ? 1 : 0;
  }
  tamanho();
  new ResizeObserver(tamanho).observe(tela);

  // o ponteiro: o morro segue com atraso, e some devagar quando o mouse sai
  const alvoP = new THREE.Vector2(0.7, 0.5);
  let alvoForca = 0, progAlvo = 0;
  secao.addEventListener('pointermove', (e) => {
    const r = tela.getBoundingClientRect();
    alvoP.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
    alvoForca = 1;
  });
  secao.addEventListener('pointerleave', () => { alvoForca = 0; });

  let raf = 0, visivel = false, ultimo = performance.now();
  function passo(agora) {
    raf = 0;
    const dt = Math.min(64, agora - ultimo) / 1000;
    ultimo = agora;
    u.uTempo.value += dt;
    u.uPonteiro.value.lerp(alvoP, 1 - Math.pow(0.02, dt));
    u.uForca.value += (alvoForca - u.uForca.value) * (1 - Math.pow(0.05, dt));
    u.uProg.value += (progAlvo - u.uProg.value) * (1 - Math.pow(0.004, dt));
    renderer.render(cena, camera);
    if (visivel) raf = requestAnimationFrame(passo);
  }
  function roda() { if (visivel && !raf) { ultimo = performance.now(); raf = requestAnimationFrame(passo); } }
  new IntersectionObserver((es) => {
    visivel = es.some((e) => e.isIntersecting) && document.visibilityState === 'visible';
    roda();
  }, { threshold: 0 }).observe(secao);
  document.addEventListener('visibilitychange', () => {
    const r = secao.getBoundingClientRect();
    visivel = document.visibilityState === 'visible' && r.bottom > 0 && r.top < innerHeight;
    roda();
  });
  tela.addEventListener('webglcontextlost', (e) => { e.preventDefault(); secao.classList.remove('relevo-vivo'); visivel = false; });

  renderer.render(cena, camera);
  secao.classList.add('relevo-vivo');
  return { progresso(p) { progAlvo = p; } };
}
