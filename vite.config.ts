import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import {defineConfig, Plugin} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

function excludeAistudioAssets(): Plugin {
  return {
    name: 'exclude-aistudio-assets',
    closeBundle() {
      const distAistudio = path.resolve(__dirname, 'dist/assets/aistudio');
      if (fs.existsSync(distAistudio)) {
        fs.rmSync(distAistudio, {recursive: true, force: true});
      }
      const distAssets = path.resolve(__dirname, 'dist/assets');
      if (fs.existsSync(distAssets)) {
        const remaining = fs.readdirSync(distAssets);
        if (remaining.length === 0) {
          fs.rmdirSync(distAssets);
        }
      }
    },
  };
}

export default defineConfig(({command}) => {
  if (command === 'build') {
    process.env.NODE_ENV = 'production';
  }
  return {
    base: './',
    plugins: [react(), tailwindcss(), viteSingleFile(), excludeAistudioAssets()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
