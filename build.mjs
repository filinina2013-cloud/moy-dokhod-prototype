import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const r = await build({
  entryPoints: ['src/main.tsx'], bundle: true, minify: true, write: false, format: 'iife',
  jsx: 'automatic', target: 'es2020', define: { 'process.env.NODE_ENV': '"production"' }, legalComments: 'none',
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('src/styles.css', 'utf8');
const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#F4F5F2">
<title>Мой доход — прототип</title>
${process.argv.includes('--telegram') ? '<script src="https://telegram.org/js/telegram-web-app.js"></script>\n' : ''}<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>`;
mkdirSync('docs', { recursive: true });
const out = process.argv.includes('--telegram') ? 'docs/telegram.html' : 'docs/index.html';
writeFileSync(out, html);
console.log(out, (html.length / 1024).toFixed(0), 'KB');
