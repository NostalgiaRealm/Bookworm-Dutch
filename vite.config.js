import { defineConfig } from 'vite';
import { assetPacks } from './scripts/asset-packs.mjs';

export function gameConfig(root, production) {
  return {
    root, base: './',
    plugins: production ? [assetPacks(root)] : [],
    build: {
      outDir: 'dist', emptyOutDir: true, target: 'es2022',
      // Include the dialog decorations in CSS. They must survive a busy server too.
      assetsInlineLimit: file => file.endsWith('.png') ? true : undefined,
    },
  };
}

export default defineConfig(({command}) => gameConfig(process.cwd(), command === 'build'));
