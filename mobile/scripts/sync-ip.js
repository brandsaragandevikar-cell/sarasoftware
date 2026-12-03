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

const currentIp = getLocalIp();
const envPath = path.resolve(__dirname, '..', '.env');
const backendLine = `EXPO_PUBLIC_BACKEND_URL=http://${currentIp}:3000`;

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
