import { copyFile, mkdir } from 'node:fs/promises';
import * as esbuild from 'esbuild';

import { buildBanner, devMetadata, metadata } from './metadata.mjs';

// `--dev` writes a local-only build (see devMetadata). It goes to dist-dev/, not dist/,
// because collect-pages.mjs publishes everything in dist/ to GitHub Pages.
const dev = process.argv.includes('--dev');
const outDir = dev ? 'dist-dev' : 'dist';
// Pages deploy-order test: this line exists only on dev, to see whether a main deploy that
// follows a dev deploy replaces the dev page.
// The dev build lives under its own dev/ folder on Pages, so it keeps the plain file name.
const outFile = 'Script.user.js';
const meta = dev ? devMetadata : metadata;

await mkdir(outDir, { recursive: true });

await esbuild.build({
    entryPoints: ['src/main.ts'],
    outfile: `${outDir}/${outFile}`,
    bundle: true,
    format: 'iife',
    target: 'es2020',
    charset: 'utf8',
    // Deliberately unminified: Tampermonkey shows this file to the user as-is.
    minify: false,
    banner: { js: buildBanner(meta) },
});

await copyFile('favicon.ico', `${outDir}/favicon.ico`);

console.log(`Built ${meta.name} v${meta.version} -> ${outDir}/${outFile}`);
