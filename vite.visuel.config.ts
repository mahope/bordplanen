// Bygger rammen til den visuelle test med en fast config (tests/visuel/shipbymorning.visuel.json)
// i stedet for nattens shipbymorning.json. Så afhænger baselines hverken af nattens dato, sprog
// eller slug. Bruges kun af playwright.visuel.config.ts.
import path from 'node:path';
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import base from './vite.config';

const fast = path.resolve(__dirname, 'tests/visuel/shipbymorning.visuel.json');
const realConfig = path.resolve(__dirname, 'shipbymorning.json');

function fastConfig(): Plugin {
  return {
    name: 'shipbymorning-visuel-config',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!source.endsWith('shipbymorning.json')) return null;
      const r = await this.resolve(source, importer, { ...options, skipSelf: true });
      return r && path.resolve(r.id) === realConfig ? fast : null;
    },
  };
}

export default mergeConfig(base, defineConfig({ plugins: [fastConfig()] }));
