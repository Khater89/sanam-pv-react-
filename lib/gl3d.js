/* Start the 3D renderer whenever the browser can run WebGL at all.
   Tries the full-quality settings first, then lighter ones (no antialias, no kept drawing buffer, low-power GPU, smaller shadows).
   A tier that once failed or lost its context is remembered for this browser tab, so the next opening starts lighter.
   When nothing works it throws an Error whose message starts with "WebGL" and says what the browser offers (for the Arabic help box). */
import * as THREE from 'three';

export const TIERS = [
  { name: 'full', antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', shadow: 4096, pr: 2 },
  { name: 'medium', antialias: false, preserveDrawingBuffer: true, powerPreference: 'default', shadow: 2048, pr: 1.5 },
  { name: 'lite', antialias: false, preserveDrawingBuffer: false, powerPreference: 'low-power', shadow: 1024, pr: 1 },
];
const KEY = 'sanam3dTier';
export const savedTier = () => { try { return Math.min(TIERS.length - 1, Math.max(0, +sessionStorage.getItem(KEY) || 0)); } catch (e) { return 0; } };
export const saveTier = t => { try { sessionStorage.setItem(KEY, String(Math.min(TIERS.length - 1, Math.max(0, t)))); } catch (e) { } };

/* what the browser can give, on throwaway canvases (each getContext needs its own canvas) */
export function probeGL() {
  const can = (type, o) => { try { const c = document.createElement('canvas'), g = c.getContext(type, o || {}); if (!g) return false; const lose = g.getExtension && g.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); return true; } catch (e) { return false; } };
  return { gl2: can('webgl2') || can('webgl2', { failIfMajorPerformanceCaveat: false, powerPreference: 'low-power' }), gl1: can('webgl') || can('experimental-webgl') };
}

export function makeRenderer(start = 0) {
  let last = null;
  for (let i = Math.max(0, start); i < TIERS.length; i++) {
    const t = TIERS[i];
    try {
      const renderer = new THREE.WebGLRenderer({ antialias: t.antialias, preserveDrawingBuffer: t.preserveDrawingBuffer, powerPreference: t.powerPreference, failIfMajorPerformanceCaveat: false });
      if (i > start) saveTier(i);
      return { renderer, tier: i, cfg: t };
    } catch (e) { last = e; try { console.warn('3D: WebGL tier ' + t.name + ' failed:', e && e.message); } catch (x) { } }
  }
  const p = probeGL(), why = p.gl2 ? 'webgl2 available but the renderer could not start' : p.gl1 ? 'only WebGL 1 (old browser or driver)' : 'no WebGL at all (hardware acceleration off or blocked)';
  const err = new Error('WebGL could not start: ' + why + (last && last.message ? ' · ' + last.message : ''));
  err.gl = p.gl2 ? 'start' : p.gl1 ? 'gl1' : 'none';
  throw err;
}

/* free the GPU context now (renderer.dispose() alone keeps it until garbage collection, and Chrome allows only ~16 live contexts) */
export function freeRenderer(renderer) {
  try { renderer.dispose(); } catch (e) { }
  try { renderer.forceContextLoss(); } catch (e) { }
  try { const c = renderer.domElement; c.width = c.height = 1; } catch (e) { }
}
