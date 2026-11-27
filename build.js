// Builds index.html (standalone / home-screen app) and dist/artifact.html (claude.ai page body).
const fs = require('fs'), path = require('path');
const dir = __dirname, src = p => fs.readFileSync(path.join(dir, 'src', p), 'utf8');
const js = ['art.js', 'store.js', 'cutout.js', 'app.js'].map(src).join('\n');
if (/<\/script/i.test(js)) throw new Error('JS contains a closing script tag');
// Background: the cheetah swatch, cropped to its repeat square and embedded as a data URI.
function cheetah() {
  let svg = src('cheetah.svg');
  const clip = /<clipPath[^>]*>\s*<rect[^>]*x="([\d.]+)"[^>]*y="([\d.]+)"[^>]*width="([\d.]+)"[^>]*height="([\d.]+)"/.exec(svg);
  if (clip) svg = svg.replace(/viewBox="[^"]*"/, `viewBox="${clip[1]} ${clip[2]} ${clip[3]} ${clip[4]}"`);
  svg = svg.replace(/<\?xml[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s+/g, ' ').trim();
  if (/<script|on\w+=|javascript:/i.test(svg)) throw new Error('cheetah.svg contains script');
  return 'data:image/svg+xml,' + svg.replace(/"/g, "'").replace(/[\r\n%#()<>?[\\\]^`{|}]/g, encodeURIComponent);
}
const page = src('template.html').replace('/*@JS*/', () => js).replace('/*@CHEETAH*/', () => cheetah());
fs.writeFileSync(path.join(dir, 'index.html'), page);
const a = page.indexOf('<!--CONTENT-->') + '<!--CONTENT-->'.length, b = page.indexOf('<!--/CONTENT-->');
const body = page.slice(a, b).replace('</head>\n<body>\n', '').trim() + '\n';
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist', 'artifact.html'), body);
console.log('index.html', page.length, 'bytes; dist/artifact.html', body.length, 'bytes');
