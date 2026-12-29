import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const distDir = path.join(rootDir, 'dist');
const distServerFile = path.join(rootDir, 'dist-server', 'server.mjs');
const appCjsFile = path.join(rootDir, 'app.cjs');
const rootPackageJsonPath = path.join(rootDir, 'package.json');
const deployDir = path.join(rootDir, 'cpanel-deploy');

if (!fs.existsSync(distDir)) {
  console.error('Error: dist/ not found. Run `npm run build:cpanel` from the project root.');
  process.exit(1);
}

if (!fs.existsSync(distServerFile)) {
  console.error('Error: dist-server/server.mjs not found. Run `npm run build:cpanel` from the project root.');
  process.exit(1);
}

const rootPkg = JSON.parse(fs.readFileSync(rootPackageJsonPath, 'utf8'));
const allDeps = {
  ...(rootPkg.dependencies || {}),
  ...(rootPkg.devDependencies || {}),
};

const serverRuntimeDeps = ['express', 'dotenv', '@google/genai', 'nodemailer'];
const minimalDependencies = {};
for (const dep of serverRuntimeDeps) {
  if (!allDeps[dep]) {
    console.error(`Error: Required runtime dependency "${dep}" is missing from package.json.`);
    process.exit(1);
  }
  minimalDependencies[dep] = allDeps[dep];
}

// Recreate clean cpanel-deploy/ directory
fs.rmSync(deployDir, { recursive: true, force: true });
fs.mkdirSync(path.join(deployDir, 'dist-server'), { recursive: true });

// Copy compiled frontend, server bundle, and cPanel startup file
fs.cpSync(distDir, path.join(deployDir, 'dist'), { recursive: true });
// Keep bundled app logo/image assets in assets/aistudio while excluding non-image reference files
const aistudioAssetsDir = path.join(deployDir, 'dist', 'assets', 'aistudio');
if (fs.existsSync(aistudioAssetsDir)) {
  const allowedImageExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico']);
  for (const entry of fs.readdirSync(aistudioAssetsDir, { withFileTypes: true })) {
    const ext = path.extname(entry.name).toLowerCase();
    if (!entry.isFile() || !allowedImageExts.has(ext)) {
      fs.rmSync(path.join(aistudioAssetsDir, entry.name), { recursive: true, force: true });
    }
  }
}
fs.copyFileSync(distServerFile, path.join(deployDir, 'dist-server', 'server.mjs'));
fs.copyFileSync(appCjsFile, path.join(deployDir, 'app.cjs'));

// Write minimal server-only package.json (excludes firebase, react, vite, typescript, etc.)
const serverPkg = {
  name: rootPkg.name || 'auranav-marine-pilot',
  private: true,
  version: rootPkg.version || '0.0.0',
  type: 'module',
  scripts: {
    start: 'NODE_ENV=production node dist-server/server.mjs',
  },
  dependencies: minimalDependencies,
};

fs.writeFileSync(
  path.join(deployDir, 'package.json'),
  JSON.stringify(serverPkg, null, 2) + '\n',
  'utf8'
);

// Write production .env.example reminder for the VPS
const serverEnvExample = [
  'NODE_ENV=production',
  'PORT=3000',
  'GEMINI_API_KEY=your_gemini_api_key_here',
  '# Optional SMTP email delivery for the in-app Feedback & Request form (defaults recipient to ootoout@gmail.com)',
  'ADMIN_AUDIT_EMAIL=ootoout@gmail.com',
  'SMTP_HOST=smtp.gmail.com',
  'SMTP_PORT=465',
  'SMTP_SECURE=true',
  'SMTP_USER=ootoout@gmail.com',
  'SMTP_PASS=your_16_char_google_app_password_here',
  'SMTP_FROM="AuraNav by Ooto" <ootoout@gmail.com>',
  '# Note: VITE_GOOGLE_MAPS_API_KEY is embedded into dist/ when you run `npm run build:cpanel` locally.',
  '',
].join('\n');

fs.writeFileSync(path.join(deployDir, '.env.example'), serverEnvExample, 'utf8');

function countFiles(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      count += countFiles(fullPath);
    } else {
      count += 1;
    }
  }
  return count;
}

const fileCount = countFiles(deployDir);
console.log(`\nPrepared cpanel-deploy/ (${fileCount} files, server-only runtime dependencies).`);
console.log('Upload the contents of cpanel-deploy/ to /home/<cpanel-user>/auranav (outside public_html).');
console.log('Then create .env on the VPS with GEMINI_API_KEY and run `npm install --omit=dev` (or click "Run NPM Install" in cPanel).\n');
