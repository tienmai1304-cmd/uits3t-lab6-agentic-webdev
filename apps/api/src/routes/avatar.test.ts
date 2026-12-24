import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { fixture } from '../test/fixtures.js';
import { AUTH, PNG, testApp } from '../test/testApp.js';

const EXE = Buffer.from('MZ\x90\x00 this program cannot be run in DOS mode', 'binary');

describe('POST /api/v2/avatar (Multer + magic bytes)', () => {
  it('accepts a real PNG', async () => {
    const res = await request(testApp())
      .post('/api/v2/avatar')
      .set('Authorization', AUTH)
      .attach('avatar', PNG, { filename: 'me.png', contentType: 'image/png' });
    expect(res.status).toBe(201);
    expect(res.body.detected).toBe('image/png');
  });

  it('rejects an executable renamed to .png with a spoofed MIME type', async () => {
    const res = await request(testApp())
      .post('/api/v2/avatar')
      .set('Authorization', AUTH)
      .attach('avatar', EXE, { filename: 'evil.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/does not match/);
  });

  it.each([
    ['plain.gif', 'image/gif', 'GIF'],
    ['plain.gif', 'image/png', 'GIF'],
    ['plain.avif', 'image/avif', 'AVIF'],
    ['plain.avif', 'image/jpeg', 'AVIF'],
  ])('refuses %s sent as %s and names it %s', async (name, contentType, label) => {
    const res = await request(testApp())
      .post('/api/v2/avatar')
      .set('Authorization', AUTH)
      .attach('avatar', fixture(name), { filename: name, contentType });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(`${label} images are not allowed. Use JPEG, PNG or WebP.`);
  });

  it('names both types when the claim and the content differ', async () => {
    const res = await request(testApp())
      .post('/api/v2/avatar')
      .set('Authorization', AUTH)
      .attach('avatar', fixture('lossy.webp'), { filename: 'me.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('The file was sent as JPEG but its content is WebP');
  });

  it('accepts a photo with XMP and EXIF metadata', async () => {
    const res = await request(testApp())
      .post('/api/v2/avatar')
      .set('Authorization', AUTH)
      .attach('avatar', fixture('metadata.jpg'), { filename: 'photo.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(201);
    expect(res.body.detected).toBe('image/jpeg');
  });

  it('refuses a valid image that hides a script', async () => {
    const polyglot = Buffer.concat([fixture('plain.jpg'), Buffer.from('<?php phpinfo(); ?>')]);
    const res = await request(testApp())
      .post('/api/v2/avatar')
      .set('Authorization', AUTH)
      .attach('avatar', polyglot, { filename: 'me.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('The JPEG image also contains a script, so it was refused');
  });

  it('still refuses any other declared type before reading it', async () => {
    const res = await request(testApp())
      .post('/api/v2/avatar')
      .set('Authorization', AUTH)
      .attach('avatar', PNG, { filename: 'me.svg', contentType: 'image/svg+xml' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Unsupported file type');
  });

  it('rejects files over 5MB with 400', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await request(testApp())
      .post('/api/v2/avatar')
      .set('Authorization', AUTH)
      .attach('avatar', big, { filename: 'big.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
  });

  it('rejects unauthenticated uploads with 401', async () => {
    await request(testApp())
      .post('/api/v2/avatar')
      .attach('avatar', PNG, { filename: 'me.png', contentType: 'image/png' })
      .expect(401);
  });
});
