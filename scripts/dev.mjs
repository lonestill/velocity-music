/**
 * Dev script: find free port, update tauri.conf.json, run tauri dev.
 * So if 5174 is busy, we use 5175, 5176, ... and everything works.
 */

import { createServer } from 'net';
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const configPath = join(rootDir, 'src-tauri', 'tauri.conf.json');

const PORT_START = 5174;
const PORT_END = 5199;

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = createServer(() => {});
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close();
      resolve(true);
    });
    server.listen(port, '127.0.0.1');
  });
}

async function findFreePort() {
  for (let port = PORT_START; port <= PORT_END; port++) {
    if (await isPortFree(port)) return port;
  }
  throw new Error(`No free port in range ${PORT_START}-${PORT_END}`);
}

function updateTauriConfig(port) {
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  config.build.devUrl = `http://localhost:${port}`;
  config.build.beforeDevCommand = `npx serve ui -p ${port}`;
  writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
}

async function main() {
  const port = await findFreePort();
  console.log(`Using port ${port} for dev server`);
  updateTauriConfig(port);

  const child = spawn('npx', ['tauri', 'dev'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: true,
  });

  child.on('exit', (code) => process.exit(code ?? 0));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
