// lets `node --test` load the app's ES modules: '@/x' → repo root, extensionless './x' → './x.js'
import { pathToFileURL, fileURLToPath } from 'node:url'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function resolve(spec, ctx, next) {
  let s = spec; if (s.startsWith('@/')) s = pathToFileURL(path.join(ROOT, s.slice(2))).href;
  if (s.startsWith('.') || s.startsWith('file:')) { const p = (s.startsWith('file:') ? new URL(s) : new URL(s, ctx.parentURL)).pathname;
    for (const c of [p, p + '.js', p + '/index.js']) if (fs.existsSync(c) && fs.statSync(c).isFile()) return next(pathToFileURL(c).href, ctx); }
  return next(s, ctx); }
export async function load(url, ctx, next) { if (url.startsWith('file:') && url.endsWith('.js') && !url.includes('/node_modules/')) return next(url, { ...ctx, format: 'module' }); return next(url, ctx); }
