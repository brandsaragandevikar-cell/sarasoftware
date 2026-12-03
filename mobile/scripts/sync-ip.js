/* global __dirname */
const fs = require('fs');
const path = require('path');
const os = require('os');

function getLocalIp() {
  const nets = os.networkInterfaces();
  let fallbackIp = null;
  for (const name of Object.keys(nets)) {
    // Skip virtual switches like WSL, Hyper-V, Docker, VMware
    const isVirtual = /vethernet|wsl|virtual|vmware|docker/i.test(name);
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        if (!isVirtual) {
          return net.address;
        }
        if (!fallbackIp) fallbackIp = net.address;
      }
    }
  }
  return fallbackIp || 'localhost';
}

/**
 * Reads BACKEND_PUBLIC_URL from the shell environment or from mobile/.env.local (git-ignored).
 * Used in tunnel mode, where the phone is not on the same network as this PC.
 */
function getPublicBackendUrl() {
  if (process.env.BACKEND_PUBLIC_URL) return process.env.BACKEND_PUBLIC_URL.trim();
  const localPath = path.resolve(__dirname, '..', '.env.local');
  if (!fs.existsSync(localPath)) return null;
  const match = fs.readFileSync(localPath, 'utf8').match(/^BACKEND_PUBLIC_URL\s*=\s*["']?([^"'\r\n]+)["']?\s*$/m);
  return match ? match[1].trim() : null;
}

const tunnelMode = process.argv.includes('--tunnel');
const currentIp = getLocalIp();
const envPath = path.resolve(__dirname, '..', '.env');
let backendUrl = `http://${currentIp}:3000`;

if (tunnelMode) {
  const publicUrl = getPublicBackendUrl();
  if (publicUrl) {
    backendUrl = publicUrl.replace(/\/api\/?$/, '').replace(/\/+$/, '');
  } else {
    console.warn(
      [
        '',
        '[sync-ip] WARNING: tunnel mode, but no public backend URL is configured.',
        '[sync-ip] The app will load through the Expo tunnel, but API calls will go to',
        `[sync-ip] ${backendUrl}, which a phone on mobile data / another Wi-Fi cannot reach.`,
        '[sync-ip] Fix: expose the backend publicly, e.g. in another terminal:',
        '[sync-ip]     npx localtunnel --port 3000        (or: cloudflared tunnel --url http://localhost:3000)',
        '[sync-ip] then put the printed https URL in mobile/.env.local:',
        '[sync-ip]     BACKEND_PUBLIC_URL=https://your-tunnel-url',
        '[sync-ip] and run "npm run tunnel" again.',
        '',
      ].join('\n'),
    );
  }
}

const backendLine = `EXPO_PUBLIC_BACKEND_URL=${backendUrl}`;

let envContent = '';
if (fs.existsSync(envPath)) {
  envContent = fs
    .readFileSync(envPath, 'utf8')
    .replace(/^REACT_NATIVE_PACKAGER_HOSTNAME=.*\r?\n?/gm, '')
    .trimEnd();
}

if (/EXPO_PUBLIC_BACKEND_URL=.*/.test(envContent)) {
  envContent = envContent.replace(/EXPO_PUBLIC_BACKEND_URL=.*/, backendLine) + '\n';
} else {
  envContent = (envContent ? envContent + '\n' : '') + backendLine + '\n';
}

fs.writeFileSync(envPath, envContent, 'utf8');
console.log(`[sync-ip] Updated mobile/.env: ${backendLine}`);
