import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createLocalBucket } from '../media/localBucket.js';
import { testApp } from '../test/testApp.js';
import { SECURITY_HEADERS, securityHeaders } from './securityHeaders.js';

const lower = Object.entries(SECURITY_HEADERS).map(([k, v]) => [k.toLowerCase(), v] as const);

describe('security headers', () => {
  it.each([
    ['a normal answer', 'get', '/api/health', 200],
    ['a public list', 'get', '/api/v2/pulse/dossiers', 200],
    ['a refused write', 'post', '/api/v2/pulse/dossiers', 401],
    ['an unknown route', 'get', '/nope', 404],
    ['a preflight', 'options', '/api/v2/posts', 204],
  ] as const)('are on %s', async (_name, method, path, status) => {
    const res = await request(testApp())[method](path);
    expect(res.status).toBe(status);
    for (const [name, value] of lower) expect(res.headers[name], name).toBe(value);
  });

  it('deny everything in the CSP and ask for HTTPS on every subdomain', () => {
    expect(SECURITY_HEADERS['Content-Security-Policy']).toMatch(/^default-src 'none';/);
    expect(SECURITY_HEADERS['Strict-Transport-Security']).toMatch(/max-age=\d{8,}; includeSubDomains; preload/);
  });

  it('the dev bucket lets other origins load media, and keeps nosniff', async () => {
    const { driver, router } = createLocalBucket({ publicBaseUrl: 'http://127.0.0.1:4000', dir: mkdtempSync(join(tmpdir(), 'bucket-')) });
    const app = express().use(securityHeaders, router);
    const body = Buffer.from('clip');
    const { uploadUrl, publicUrl } = await driver.presignPut('reels/u/1.mp4', 'video/mp4', body.length);
    const path = (url: string) => url.replace('http://127.0.0.1:4000', '');
    expect((await request(app).put(path(uploadUrl)).set('Content-Type', 'video/mp4').send(body)).status).toBe(200);
    const res = await request(app).get(path(publicUrl));
    expect(res.status).toBe(200);
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
