import axios from 'axios';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';

interface ExpoManifestExtras {
  manifest?: { debuggerHost?: string };
  manifest2?: {
    extra?: {
      expoGo?: { debuggerHost?: string };
      expoClient?: { hostUri?: string };
    };
  };
  linkingUri?: string;
}

function isLocalLanHost(host: string): boolean {
  const clean = host.trim().toLowerCase();
  if (!clean || clean === 'localhost' || clean === '127.0.0.1') {
    return false;
  }
  // Ignore Expo Go tunnel / cloud proxy hosts so --tunnel keeps using LAN/configured backend URL
  if (
    clean.endsWith('.exp.direct') ||
    clean.endsWith('.expo.dev') ||
    clean.includes('.ngrok') ||
    clean.includes('.loca.lt')
  ) {
    return false;
  }
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(clean) || clean.endsWith('.local');
}

/** True for URLs that are reachable from outside the LAN (HTTPS or a known tunnel host). */
function isPublicBackendUrl(url: string): boolean {
  if (url.startsWith('https://')) return true;
  return /\.(ngrok(-free)?\.(io|app|dev)|loca\.lt|trycloudflare\.com)(:\d+)?(\/|$)/i.test(url);
}

/**
 * Extracts the dev server / Metro bundler IP address dynamically from Expo runtime.
 * This guarantees the mobile app always talks to the machine currently hosting Metro
 * on LAN, even when the host PC's IP address changes across DHCP renewals.
 */
function getDevServerIp(): string | null {
  const constantsWithLegacy = Constants as typeof Constants & ExpoManifestExtras;

  // 1. Standard Expo SDK 49+ hostUri (e.g. "192.168.10.113:8081")
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const hostIp = hostUri.split(':')[0];
    if (hostIp && isLocalLanHost(hostIp)) {
      return hostIp;
    }
  }

  // 2. Expo Go v2 manifest
  const manifest2 = constantsWithLegacy.manifest2;
  const debuggerHost =
    manifest2?.extra?.expoGo?.debuggerHost ||
    manifest2?.extra?.expoClient?.hostUri;
  if (debuggerHost) {
    const hostIp = String(debuggerHost).split(':')[0];
    if (hostIp && isLocalLanHost(hostIp)) {
      return hostIp;
    }
  }

  // 3. Classic Expo Go manifest
  const manifest = constantsWithLegacy.manifest;
  if (manifest?.debuggerHost) {
    const hostIp = String(manifest.debuggerHost).split(':')[0];
    if (hostIp && isLocalLanHost(hostIp)) {
      return hostIp;
    }
  }

  // 4. Experience URL or linking URI (fallback for Expo Go deep links)
  const uri = Constants.experienceUrl || constantsWithLegacy.linkingUri;
  if (typeof uri === 'string') {
    const match = uri.match(/^exp:\/\/([^:/]+)/);
    if (match && match[1] && isLocalLanHost(match[1])) {
      return match[1];
    }
  }

  return null;
}

/**
 * Dynamically resolves the backend URL.
 * Automatically adapts across:
 * - Physical mobile devices (Expo Go / Dev Client via Metro IP)
 * - Android Emulator (10.0.2.2 or Metro IP)
 * - iOS Simulator (localhost)
 * - Web browsers (localhost)
 * - Remote / tunnel environments (ngrok, cloudflare, production)
 */
export function resolveBackendUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_API_URL;
  const cleanEnvUrl = envUrl ? envUrl.replace(/\/api\/?$/, '').replace(/\/+$/, '') : null;

  // 1. In production builds, strictly use the configured environment variable
  if (!__DEV__) {
    return cleanEnvUrl || 'http://localhost:3000';
  }

  // 2. If explicitly pointed to a public tunnel / HTTPS URL in development (set by `npm run tunnel`)
  if (cleanEnvUrl && isPublicBackendUrl(cleanEnvUrl)) {
    return cleanEnvUrl;
  }

  // 3. Web platform always uses localhost
  if (Platform.OS === 'web') {
    return 'http://localhost:3000';
  }

  // 4. Dynamic Metro bundler host (works seamlessly on physical phones and emulators)
  const devServerIp = getDevServerIp();
  if (devServerIp) {
    return `http://${devServerIp}:3000`;
  }

  // 5. Android Emulator without detected Metro host
  if (Platform.OS === 'android' && !Device.isDevice) {
    return 'http://10.0.2.2:3000';
  }

  // 6. Configured LAN URL from .env if present
  if (cleanEnvUrl) {
    return cleanEnvUrl;
  }

  // 7. Fallback based on OS
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3000';
  }
  return 'http://localhost:3000';
}

export const BACKEND_URL = resolveBackendUrl();
console.log('[API] Backend URL resolved to:', BACKEND_URL);

const BASE_URL = `${BACKEND_URL}/api`;

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let cachedToken: string | null = null;
export function setApiAuthToken(token: string | null) {
  cachedToken = token;
}

// Interceptor to add auth token
api.interceptors.request.use(
  async (config) => {
    if (cachedToken) {
      config.headers.Authorization = `Bearer ${cachedToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let lastNetworkWarnTime = 0;

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config ? `${error.config.baseURL || ''}${error.config.url || ''}` : 'unknown';
    if (error.message === 'Network Error' || error.code === 'ERR_NETWORK') {
      const now = Date.now();
      if (now - lastNetworkWarnTime > 15000) {
        lastNetworkWarnTime = now;
        console.info(`[API] Backend unreachable at ${BACKEND_URL} — using offline fallback data.`);
      }
    } else {
      console.warn(`[API Error] ${error.response?.status || error.code || 'Failed'}: ${url}`);
    }
    return Promise.reject(error);
  }
);

