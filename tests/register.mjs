import { register } from 'node:module';
register(new URL('./loader.mjs', import.meta.url).href);
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
