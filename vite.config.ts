import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Serves and bundles ONNX Runtime Web, Rive, and DotLottie WASM assets locally
 * so Kokoro-82M, Rive state machines, and DotLottie bursts resolve reliably
 * in both local Vite dev and Vercel production builds.
 */
function localWasmAssetsPlugin(): Plugin {
  const publicDir = path.resolve(__dirname, 'public');
  const transformersOrtDist = path.resolve(
    __dirname,
    'node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist'
  );
  const rootOrtDist = path.resolve(__dirname, 'node_modules/onnxruntime-web/dist');
  const ortDist = fs.existsSync(transformersOrtDist) ? transformersOrtDist : rootOrtDist;
  const riveDist = path.resolve(__dirname, 'node_modules/@rive-app/canvas');
  const lottieDist = path.resolve(__dirname, 'node_modules/@lottiefiles/dotlottie-web/dist');

  const mimeFor = (filename: string) => {
    if (filename.endsWith('.wasm')) return 'application/wasm';
    if (filename.endsWith('.mjs') || filename.endsWith('.js')) return 'application/javascript; charset=utf-8';
    return 'application/octet-stream';
  };

  return {
    name: 'studentos-local-wasm-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0];
        let sourceFile: string | null = null;

        if (cleanUrl.startsWith('/ort-wasm/')) {
          const name = path.basename(cleanUrl);
          const inPublic = path.join(publicDir, 'ort-wasm', name);
          if (fs.existsSync(inPublic) && fs.statSync(inPublic).isFile()) {
            sourceFile = inPublic;
          } else if (name === 'ort-wasm.wasm' || name === 'ort-wasm-simd.wasm') {
            sourceFile = path.join(ortDist, 'ort-wasm-simd-threaded.wasm');
          } else if (name === 'ort-wasm.mjs') {
            sourceFile = path.join(ortDist, 'ort-wasm-simd-threaded.mjs');
          } else if (name.startsWith('ort-wasm')) {
            sourceFile = path.join(ortDist, name);
          }
        } else if (cleanUrl.startsWith('/rive/')) {
          const name = path.basename(cleanUrl);
          const inPublic = path.join(publicDir, 'rive', name);
          if (fs.existsSync(inPublic) && fs.statSync(inPublic).isFile()) {
            sourceFile = inPublic;
          } else if (name === 'rive.wasm' || name === 'rive_fallback.wasm') {
            sourceFile = path.join(riveDist, name);
          }
        } else if (cleanUrl.startsWith('/dotlottie/')) {
          const name = path.basename(cleanUrl);
          const inPublic = path.join(publicDir, 'dotlottie', name);
          if (fs.existsSync(inPublic) && fs.statSync(inPublic).isFile()) {
            sourceFile = inPublic;
          } else if (name === 'dotlottie-player.wasm') {
            sourceFile = path.join(lottieDist, name);
          }
        }

        if (sourceFile && fs.existsSync(sourceFile) && fs.statSync(sourceFile).isFile()) {
          res.setHeader('Content-Type', mimeFor(sourceFile));
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          fs.createReadStream(sourceFile).pipe(res);
          return;
        }
        next();
      });
    },
    writeBundle(options) {
      const outDir = options.dir ? path.resolve(options.dir) : path.resolve(__dirname, 'dist');

      if (fs.existsSync(ortDist)) {
        const targetOrt = path.join(outDir, 'ort-wasm');
        fs.mkdirSync(targetOrt, { recursive: true });
        for (const entry of fs.readdirSync(ortDist)) {
          if (entry.startsWith('ort-wasm') && (entry.endsWith('.wasm') || entry.endsWith('.mjs'))) {
            fs.copyFileSync(path.join(ortDist, entry), path.join(targetOrt, entry));
          }
        }
        const threadedWasm = path.join(ortDist, 'ort-wasm-simd-threaded.wasm');
        if (fs.existsSync(threadedWasm)) {
          fs.copyFileSync(threadedWasm, path.join(targetOrt, 'ort-wasm.wasm'));
          fs.copyFileSync(threadedWasm, path.join(targetOrt, 'ort-wasm-simd.wasm'));
        }
        const threadedMjs = path.join(ortDist, 'ort-wasm-simd-threaded.mjs');
        if (fs.existsSync(threadedMjs)) {
          fs.copyFileSync(threadedMjs, path.join(targetOrt, 'ort-wasm.mjs'));
        }
      }

      if (fs.existsSync(riveDist)) {
        const targetRive = path.join(outDir, 'rive');
        fs.mkdirSync(targetRive, { recursive: true });
        for (const entry of ['rive.wasm', 'rive_fallback.wasm']) {
          const src = path.join(riveDist, entry);
          if (fs.existsSync(src)) {
            fs.copyFileSync(src, path.join(targetRive, entry));
          }
        }
      }

      if (fs.existsSync(lottieDist)) {
        const targetLottie = path.join(outDir, 'dotlottie');
        fs.mkdirSync(targetLottie, { recursive: true });
        const src = path.join(lottieDist, 'dotlottie-player.wasm');
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(targetLottie, 'dotlottie-player.wasm'));
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), localWasmAssetsPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    optimizeDeps: {
      exclude: ['phonon-tts'],
    },
    worker: {
      format: 'es' as any,
    },
    build: {
      chunkSizeWarningLimit: 4000,
      rollupOptions: {
        external: ['phonon-tts'],
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
