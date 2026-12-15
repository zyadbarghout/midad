// Retained command name for existing users. The full reader requires HTTP modules,
// a PDF worker and real media files; the old embedded v0.2 app is retired.
import {writeFile} from 'node:fs/promises';
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Open Midad</title>
<style>body{margin:0;background:#f7f3ef;color:#292a3b;font:16px/1.7 system-ui,sans-serif;display:grid;min-height:100vh;place-items:center}main{max-width:620px;padding:40px;margin:24px;background:#fffefd;border:1px solid #eae2e1;border-radius:20px}h1{font:44px Georgia,serif;margin:0 0 18px}a{display:inline-block;background:#333a5c;color:#fff;text-decoration:none;padding:12px 20px;border-radius:9px}code{background:#f3edee;padding:3px 6px;border-radius:4px}small{color:#797585}li{margin-bottom:10px}</style></head>
<body><main><h1>مِداد · Midad</h1><p>Your study companion is in the full web app.</p><ol><li>Double-click <code>Start-Midad.cmd</code> in this folder. It starts the local server and opens the app.</li><li>If the server is already running, use the button below.</li></ol><p><a href="http://localhost:4173/">Open Midad →</a></p><p>Read two complete PDFs, listen to Arabic recordings, save page notes and bookmarks, and review six short study excerpts.</p><small>The old embedded demo has been retired. PDF rendering and offline downloads need the local web server. Your study data stays in the browser you use for the app.</small></main></body></html>`;
await writeFile(new URL('../midad-demo.html',import.meta.url),html);
console.log('Updated midad-demo.html launcher. Start-Midad.cmd opens the full app.');
