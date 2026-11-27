#!/usr/bin/env node
// Builds the claude.ai-hosted page: page.html (content only; claude.ai adds the
// document skeleton) with the CSS inlined, plus app.js published beside it.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

execSync('npx vite build --mode artifact', { stdio: 'inherit' });
const dir = new URL('../dist-artifact/', import.meta.url);
const files = readdirSync(dir);
const css = files.filter((f) => f.endsWith('.css')).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
const page = `<title>MCAT Prep</title>
<meta name="theme-color" content="#1f5f8b">
<style>
${css.replace(/<\/style/gi, '<\\/style')}
</style>
<div id="root"></div>
<script type="module" src="app.js"></script>
`;
writeFileSync(new URL('page.html', dir), page);
console.log('dist-artifact/page.html + app.js ready', files.filter((f) => f.endsWith('.js')));
