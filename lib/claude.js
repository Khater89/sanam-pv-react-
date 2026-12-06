// Server-only helper for the Claude API (Anthropic SDK). Used by /api/assistant, /api/roof-analyze and /api/ai-roof.
// Needs ANTHROPIC_API_KEY (Railway → Variables). Optional ANTHROPIC_MODEL (default claude-opus-5-5).
import Anthropic from '@anthropic-ai/sdk';

export const MODEL = () => process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';
export const NOKEY = 'ما في مفتاح Claude على السيرفر: ضيف ANTHROPIC_API_KEY بإعدادات Railway (Variables) وأعد النشر.';
let cl = null;
const client = () => cl || (cl = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 110000, maxRetries: 1 }));

/* one Messages API call. On the models that support it, a request their safety filter declines is re-run server-side on Anthropic's
   recommended fallback model (fallbacks "default"), so a roof photo or a design question is not lost to a false refusal. */
export async function ask(params) {
  const p = { model: MODEL(), max_tokens: 16000, ...params };
  if (/^claude-(opus-5|fable-5|sonnet-5-5)/.test(p.model)) return client().beta.messages.create({ ...p, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  return client().messages.create(p);
}

/* "data:image/jpeg;base64,...." → a Claude image block */
export const imageBlock = url => { const m = /^data:(image\/(?:jpeg|png|gif|webp));base64,(.+)$/s.exec(url || ''); return m ? { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } } : null; };
export const textOf = r => (r.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
export const refusal = r => r.stop_reason === 'refusal' ? 'Claude رفض الطلب' + (r.stop_details && r.stop_details.category ? ' (' + r.stop_details.category + ')' : '') : '';
export const errMsg = e => e instanceof Anthropic.APIError
  ? 'Claude ' + (e.status || '') + ': ' + String((e.error && e.error.error && e.error.error.message) || e.message || '').slice(0, 240)
  : 'ما قدرت أوصل لـ Claude: ' + e.message;
