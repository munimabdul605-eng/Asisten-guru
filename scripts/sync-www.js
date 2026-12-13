const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const wwwDir = path.join(root, 'www');

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(wwwDir, { recursive: true, force: true });
fs.mkdirSync(wwwDir, { recursive: true });

const items = ['index.html', 'manifest.json', 'sw.js', 'logo.png', 'logo-dark.png', 'icon-apple-180.png', 'icon-192.png', 'icon-512.png', 'libs'];
for (const item of items) {
  const srcPath = path.join(root, item);
  if (!fs.existsSync(srcPath)) {
    throw new Error('Missing required asset for www/: ' + item);
  }
  copyRecursive(srcPath, path.join(wwwDir, item));
  console.log('[SYNC]', item, '-> www/' + item);
}

console.log('www/ synchronization complete.');
