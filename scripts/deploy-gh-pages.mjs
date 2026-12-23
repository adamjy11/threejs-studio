import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = process.cwd();
const distDir = path.join(root, 'dist');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run `npm run build` first.');
  process.exit(1);
}

const run = (cmd, cwd = root) =>
  execSync(cmd, { cwd, stdio: 'inherit' });

const remoteUrl = execSync('git remote get-url origin', { cwd: root })
  .toString()
  .trim();

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'threejs-studio-ghpages-'));

try {
  fs.cpSync(distDir, tmpDir, { recursive: true });
  // Prevent GitHub Pages Jekyll from ignoring files starting with _
  fs.writeFileSync(path.join(tmpDir, '.nojekyll'), '');

  run('git init -b gh-pages', tmpDir);
  run('git add -A', tmpDir);
  run('git commit -m "Deploy to GitHub Pages"', tmpDir);
  run(`git remote add origin "${remoteUrl}"`, tmpDir);
  run('git push -f origin gh-pages', tmpDir);

  console.log('\nDeployed dist/ to gh-pages branch successfully.');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
