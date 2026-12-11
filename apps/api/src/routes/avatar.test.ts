import request from 'supertest';
import { describe, expect, it } from 'vitest';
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
