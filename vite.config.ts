import tailwind from '@tailwindcss/postcss';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/* The build is one file, dist/index.html, with the script, the styles and the
   pictures inside it: it opens by itself on any device, with no server. */
function oneFile(): Plugin {
    return {
        name: 'one-file',
        apply: 'build',
        enforce: 'post',
        generateBundle: {
            // Last of all: until then Vite is still writing in the script.
            order: 'post',
            handler(_, bundle) {
                const page = bundle['index.html'];
                if (page?.type !== 'asset') return;
                let html = String(page.source);
                for (const [name, file] of Object.entries(bundle)) {
                    if (file.type === 'chunk') {
                        const code = file.code.replace(/<\/script/g, '<\\/script');
                        html = html.replace(/\s*<script type="module"[^>]*src="[^"]*"[^>]*><\/script>/, '');
                        html = html.replace('</body>', () => `<script type="module">${code}</script>\n  </body>`);
                        delete bundle[name];
                    } else if (name.endsWith('.css')) {
                        html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${String(file.source)}</style>`);
                        delete bundle[name];
                    } else if (name.endsWith('.png') && typeof file.source !== 'string') {
                        const bytes = Array.from(file.source, b => String.fromCharCode(b)).join('');
                        html = html.replaceAll(`./${name}`, `data:image/png;base64,${btoa(bytes)}`);
                        delete bundle[name];
                    }
                }
                // Something Vite meant to fill in and hadn't: a page that can't load its chapters.
                if (html.includes('__VITE_')) this.error('打包结果里还有没填好的占位符');
                page.source = html;
                // A build stops on any word in local/words.txt, one a line.
                const list = 'local/words.txt';
                if (!existsSync(list)) return;
                const found = readFileSync(list, 'utf8').split('\n').map(w => w.trim()).filter(w => w && html.toLowerCase().includes(w.toLowerCase()));
                if (found.length) this.error(`打包结果里有 local/words.txt 里的词：${found.join('、')}`);
            },
        },
    };
}

export default defineConfig({
    base: './',
    cacheDir: '.vite',
    plugins: [react(), oneFile()],
    css: { postcss: { plugins: [tailwind()] } },
    // The chapters to learn are fetched one by one while working on the site, and all in the one file here.
    build: { assetsInlineLimit: 10_000_000, modulePreload: false, chunkSizeWarningLimit: 10_000, rollupOptions: { output: { inlineDynamicImports: true } } },
});
