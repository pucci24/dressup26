// Builds index.html (standalone / home-screen app) and dist/artifact.html (claude.ai page body).
const fs = require('fs'), path = require('path');
const dir = __dirname, src = p => fs.readFileSync(path.join(dir, 'src', p), 'utf8');
const js = ['art.js', 'store.js', 'cutout.js', 'app.js'].map(src).join('\n');
if (/<\/script/i.test(js)) throw new Error('JS contains a closing script tag');
const page = src('template.html').replace('/*@JS*/', () => js);
fs.writeFileSync(path.join(dir, 'index.html'), page);
const a = page.indexOf('<!--CONTENT-->') + '<!--CONTENT-->'.length, b = page.indexOf('<!--/CONTENT-->');
const body = page.slice(a, b).replace('</head>\n<body>\n', '').trim() + '\n';
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist', 'artifact.html'), body);
console.log('index.html', page.length, 'bytes; dist/artifact.html', body.length, 'bytes');
