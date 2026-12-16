import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDist = path.resolve(__dirname, '..', 'dist');
const targetWeb = path.resolve(__dirname, 'web');

if (!fs.existsSync(rootDist)) {
  console.error('Error: ../dist folder not found. Run "npm run build" in the root folder first.');
  process.exit(1);
}

fs.rmSync(targetWeb, { recursive: true, force: true });
fs.cpSync(rootDist, targetWeb, { recursive: true, force: true });
console.log(`Prepared desktop web bundle at: ${targetWeb}`);
