import fs from 'node:fs';
import path from 'node:path';

const rootPublic = path.resolve('public');
const appDirs = [
    'apps/web',
    'apps/pos',
    'apps/kitchen',
    'restaurant-storefront-demo',
];

if (!fs.existsSync(rootPublic)) {
    fs.mkdirSync(rootPublic, { recursive: true });
}

const files = fs.readdirSync(rootPublic);
for (const appDir of appDirs) {
    if (!fs.existsSync(appDir)) continue;
    const targetPublic = path.join(appDir, 'public');
    fs.mkdirSync(targetPublic, { recursive: true });
    for (const file of files) {
        const src = path.join(rootPublic, file);
        const dest = path.join(targetPublic, file);
        if (fs.statSync(src).isFile()) {
            fs.copyFileSync(src, dest);
        }
    }
}

console.log(`[sync-public] Synced ${files.length} file(s) from /public to all web apps.`);
