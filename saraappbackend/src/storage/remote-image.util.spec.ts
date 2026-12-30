import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { imageFromAddress, isPublicAddress } from './remote-image.util';

describe('isPublicAddress', () => {
  it('refuses this server, private networks and the cloud metadata address', () => {
    for (const ip of ['127.0.0.1', '10.29.86.128', '172.16.0.1', '192.168.1.5', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', 'not-an-ip']) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
  });
  it('allows addresses on the internet', () => {
    for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) expect(isPublicAddress(ip), ip).toBe(true);
  });
});

/** A real web server, so the real download is tested. It runs on this computer, so the tests allow that address. */
describe('imageFromAddress', () => {
  let server: http.Server;
  let base: string;
  let photo: Buffer;
  let requests: string[] = [];
  const here = (ip: string) => ip === '127.0.0.1' || ip === '::1';

  beforeAll(async () => {
    photo = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#c90' } }).png().toBuffer();
    server = http.createServer((req, res) => {
      requests.push(req.url!);
      const path = req.url!.split('?')[0];
      if (path === '/ring.png') return res.writeHead(200, { 'Content-Type': 'image/png' }).end(photo);
      if (path === '/moved') return res.writeHead(302, { Location: '/ring.png' }).end();
      if (path === '/inside') return res.writeHead(302, { Location: 'http://10.0.0.1/secret.png' }).end();
      if (path === '/round') return res.writeHead(302, { Location: '/round' }).end();
      if (path === '/page.jpg') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html>Not a photo</html>');
      if (path === '/broken.jpg') return res.writeHead(200, { 'Content-Type': 'image/jpeg' }).end('not really a jpeg');
      if (path === '/drawing.svg') return res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>');
      if (path === '/huge.jpg') {
        res.writeHead(200, { 'Content-Type': 'image/jpeg' });
        const chunk = Buffer.alloc(1024 * 1024);
        const more = () => { while (!res.destroyed && res.write(chunk)); };
        res.on('drain', more).on('close', () => res.destroy());
        return more();
      }
      return res.writeHead(404).end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });
  beforeEach(() => {
    requests = [];
  });

  it('brings the photo as a WebP of at most 2000 pixels, named after the address', async () => {
    const image = await imageFromAddress(`${base}/ring.png?width=9000`, here);
    expect([image.name, image.extension]).toEqual(['ring.png', '.webp']);
    expect(await sharp(image.data).metadata()).toMatchObject({ format: 'webp', width: 2000, height: 1000 });
  });

  it('follows an address that has moved', async () => {
    expect((await imageFromAddress(`${base}/moved`, here)).name).toBe('ring.png');
  });

  it('never asks a private address, given directly, by name or through a redirect', async () => {
    await expect(imageFromAddress(`${base}/ring.png`)).rejects.toThrow('cannot be used');
    await expect(imageFromAddress(base.replace('127.0.0.1', 'localhost') + '/ring.png')).rejects.toThrow('cannot be used');
    expect(requests).toEqual([]);
    await expect(imageFromAddress(`${base}/inside`, here)).rejects.toThrow('cannot be used');
  });

  it('refuses anything that is not a web address', async () => {
    for (const address of ['', 'ring.jpg', 'ftp://example.com/a.jpg', 'file:///etc/passwd', 'data:image/png;base64,AAAA']) {
      await expect(imageFromAddress(address, here), address).rejects.toThrow('https://');
    }
  });

  it('says so when there is no photo at the address', async () => {
    await expect(imageFromAddress(`${base}/gone.jpg`, here)).rejects.toThrow('404');
    for (const path of ['/page.jpg', '/broken.jpg', '/drawing.svg']) await expect(imageFromAddress(base + path, here), path).rejects.toThrow('no photo');
    await expect(imageFromAddress(`${base}/round`, here)).rejects.toThrow('could not be loaded');
  });

  it('stops reading a file that is too large', async () => {
    await expect(imageFromAddress(`${base}/huge.jpg`, here)).rejects.toThrow('larger than');
  });
});
