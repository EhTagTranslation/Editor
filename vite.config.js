import { resolve } from 'node:path';
import { defineConfig, normalizePath } from 'vite';
import react from '@vitejs/plugin-react';

const root = resolve('src/browser');
const browserConfig = resolve('src/shared/ehentai/http/config.browser.ts');
const sharedHttpCore = normalizePath(resolve('src/shared/ehentai/http/core.ts'));

// Keep the shared Node HTTP adapter out of both browser entry points.
function browserHttp() {
    return {
        name: 'browser-http-config',
        enforce: 'pre',
        resolveId(source, importer) {
            if (source === './config.js' && importer === sharedHttpCore) return browserConfig;
        },
    };
}

function editorRoutes() {
    function install({ middlewares }) {
        middlewares.use((request, _response, next) => {
            // A raw tag can contain a period; Vite's default SPA fallback treats it as a file.
            if (request.headers.accept?.includes('text/html') && /^\/(?:edit|list)(?:[/?]|$)/.test(request.url)) {
                request.url = '/index.html';
            }
            next();
        });
    }
    return { name: 'editor-deep-links', configureServer: install, configurePreviewServer: install };
}

export default defineConfig({
    root,
    base: '/',
    plugins: [browserHttp(), editorRoutes(), react()],
    resolve: {
        alias: {
            '#browser': root,
            '#shared': resolve('src/shared'),
        },
    },
    build: {
        outDir: resolve('dist/browser'),
        emptyOutDir: true,
        manifest: true,
    },
    worker: { format: 'es', plugins: () => [browserHttp()] },
});
