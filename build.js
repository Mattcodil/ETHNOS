// ساخت یک فایل HTML یکپارچه از منابع
const fs = require('fs');
const p = (f) => fs.readFileSync(__dirname + '/src/' + f, 'utf8');
const esc = (s) => s.replace(/<\/script/gi, '<\\/script');
let html = p('index.html');
html = html.replace('/*__CSS__*/', () => p('style.css'));
html = html.replace('/*__ENGINE__*/', () => esc(p('engine.js')));
html = html.replace('/*__AI__*/', () => esc(p('ai.js')));
html = html.replace('/*__UI__*/', () => esc(p('ui.js')));
fs.mkdirSync(__dirname + '/dist', { recursive: true });
fs.writeFileSync(__dirname + '/dist/index.html', html);
console.log('dist/index.html', (html.length / 1024).toFixed(1) + ' KB');
