import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * The preview renders the *real* Evorez Ai components — the ones that ship
 * in the APK — through react-native-web, so what you see in the browser is
 * what the phone draws.
 *
 * The native modules have no browser equivalent, so they are aliased to
 * small stubs. The components the preview shows do not use them: they are
 * presentational and take their data as props.
 */
export default defineConfig({
  plugins: [react()],

  resolve: {
    // One React, one react-dom — otherwise the hooks break.
    dedupe: ['react', 'react-dom'],
    alias: [
      // Force every import (including the ones inside app/src) onto this
      // project's copies.
      { find: /^react$/, replacement: path.resolve(here, 'node_modules/react') },
      {
        find: /^react-dom$/,
        replacement: path.resolve(here, 'node_modules/react-dom'),
      },
      {
        // react-native-web, with the window reported as a phone.
        find: /^react-native$/,
        replacement: path.resolve(here, 'src/shims/react-native.ts'),
      },
      { find: /^react-native-safe-area-context$/, replacement: path.resolve(here, 'src/shims/safe-area-context.tsx') },
      { find: /^llama\.rn$/, replacement: path.resolve(here, 'src/shims/llama.ts') },
      {
        find: /^react-native-image-picker$/,
        replacement: path.resolve(here, 'src/shims/image-picker.ts'),
      },
      {
        find: /^@dr\.pogodin\/react-native-fs$/,
        replacement: path.resolve(here, 'src/shims/fs.ts'),
      },
      {
        find: /^@react-native-async-storage\/async-storage$/,
        replacement: path.resolve(here, 'src/shims/async-storage.ts'),
      },
      {
        find: /^@react-native-documents\/picker$/,
        replacement: path.resolve(here, 'src/shims/documents-picker.ts'),
      },
      // These two ship a Babel-style CommonJS build where the function sits
      // on `exports.default`. Node's native ESM→CJS interop does not
      // unwrap that, so a native ESM import of them gets an object rather
      // than the function. Point every deep import at the ESM build.
      {
        find: /^inline-style-prefixer\/lib\/(.*)$/,
        replacement: path.resolve(
          here,
          'node_modules/inline-style-prefixer/es/$1',
        ),
      },
      {
        find: /^inline-style-prefixer$/,
        replacement: path.resolve(
          here,
          'node_modules/inline-style-prefixer/es/index.js',
        ),
      },
      {
        find: /^css-in-js-utils\/lib\/(.*)$/,
        replacement: path.resolve(here, 'node_modules/css-in-js-utils/es/$1'),
      },
      {
        find: /^css-in-js-utils$/,
        replacement: path.resolve(here, 'node_modules/css-in-js-utils/es/index.js'),
      },
    ],
  },

  build: {
    // The render check runs the built bundle inside jsdom, and jsdom does
    // not understand module scripts. One self-contained IIFE file does.
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'preview.js',
      },
    },
    modulePreload: false,
    assetsInlineLimit: 0,
  },

  server: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    // The preview is served from a sandbox hostname, not localhost.
    allowedHosts: true,
    fs: {
      // The Drive assets live in design/ — one level above the preview.
      allow: ['..'],
    },
  },

  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    allowedHosts: true,
  },
});
