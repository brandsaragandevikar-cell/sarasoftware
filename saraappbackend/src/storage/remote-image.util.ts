import { BadRequestException } from '@nestjs/common';
import { lookup } from 'node:dns';
import * as http from 'node:http';
import * as https from 'node:https';
import * as net from 'node:net';
import * as path from 'node:path';
import sharp from 'sharp';
import { optimizeProductImage } from './product-image.util';

const MAX_MB = 15;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

/** This server, private networks and reserved ranges: never asked for a photo, whatever address is typed. */
const internal = new net.BlockList();
for (const [ip, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) internal.addSubnet(ip, bits, 'ipv4');
for (const [ip, bits] of [['::', 127], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) internal.addSubnet(ip, bits, 'ipv6');

export function isPublicAddress(ip: string): boolean {
  const family = net.isIP(ip);
  return family !== 0 && !internal.check(ip, family === 6 ? 'ipv6' : 'ipv4');
}

type IsAllowed = (ip: string) => boolean;
const notAllowed = () => new BadRequestException('This photo address cannot be used.');
const notLoaded = (reason: string) => new BadRequestException(`The photo could not be loaded from this address (${reason}).`);

function parse(address: string, base?: URL): URL {
  const url = URL.parse(address.trim(), base);
  if (!url || !['http:', 'https:'].includes(url.protocol)) throw new BadRequestException('The photo address must start with https:// or http://');
  return url;
}

/** One request. The name is looked up here and that same IP address is used, so it cannot change after the check. */
function request(url: URL, isAllowed: IsAllowed): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const literal = url.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(literal) && !isAllowed(literal)) return reject(notAllowed());
    const checkedLookup: net.LookupFunction = (hostname, options, callback) =>
      lookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return callback(error, '');
        if (!addresses.every((a) => isAllowed(a.address))) return callback(notAllowed(), '');
        if (options.all) return callback(null, addresses);
        return callback(null, addresses[0].address, addresses[0].family);
      });
    const req = (url.protocol === 'https:' ? https : http).get(
      url,
      { lookup: checkedLookup, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: 'image/*', 'User-Agent': 'SARA-CMS' } },
      resolve,
    );
    req.on('error', (error) =>
      reject(error instanceof BadRequestException ? error : notLoaded(error.name === 'TimeoutError' || error.name === 'AbortError' ? 'no answer in time' : 'no connection')),
    );
  });
}

async function read(res: http.IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  let size = 0;
  try {
    for await (const part of res as AsyncIterable<Buffer>) {
      size += part.length;
      if (size > MAX_MB * 1024 * 1024) throw new BadRequestException(`The photo is larger than ${MAX_MB} MB.`);
      parts.push(part);
    }
  } catch (error) {
    throw error instanceof BadRequestException ? error : notLoaded('the connection was lost');
  } finally {
    res.destroy();
  }
  return Buffer.concat(parts);
}

/**
 * Gets a photo from a web address, ready to be stored like an uploaded one. The website shows only photos from our own
 * storage, and a copy stays when the other site removes its photo.
 */
export async function imageFromAddress(address: string, isAllowed: IsAllowed = isPublicAddress) {
  let url = parse(String(address ?? ''));
  for (let redirects = 0; ; redirects++) {
    const res = await request(url, isAllowed);
    const { statusCode = 0, headers } = res;
    if (statusCode >= 300 && statusCode < 400 && headers.location) {
      res.destroy();
      if (redirects === MAX_REDIRECTS) throw notLoaded('it keeps moving to another address');
      url = parse(headers.location, url);
      continue;
    }
    if (statusCode !== 200) {
      res.destroy();
      throw notLoaded(`error ${statusCode}`);
    }
    const data = await read(res);
    const { format } = await sharp(data).metadata().catch(() => ({ format: undefined }));
    if (!format || format === 'svg') throw new BadRequestException('There is no photo at this address. Open it in a browser: only the photo itself should appear.');
    const name = path.posix.basename(url.pathname) || 'photo';
    return { name, ...(await optimizeProductImage(name, data)) };
  }
}
