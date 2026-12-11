import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { errorHandler, HttpError } from './errors.js';

describe('errorHandler with Express 5 async routes', () => {
  const app = express();
  app.get('/zod', async () => {
    z.object({ a: z.string() }).parse({});
  });
  app.get('/http', async () => {
    throw new HttpError(418, 'teapot');
  });
  app.get('/boom', async () => {
    throw new Error('secret internals');
  });
  app.use(errorHandler);

  it('maps a rejected ZodError to 400 with issues', async () => {
    const res = await request(app).get('/zod');
    expect(res.status).toBe(400);
    expect(res.body.issues[0].path).toBe('a');
  });

  it('maps HttpError status and message', async () => {
    const res = await request(app).get('/http');
    expect(res.status).toBe(418);
    expect(res.body.error).toBe('teapot');
  });

  it('hides internal messages on 500', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal Server Error');
  });
});
