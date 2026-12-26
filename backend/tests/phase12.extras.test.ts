import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('Highlights, Bowling Spells & Interactive API Docs', () => {
  it('GET /api/docs and /api/docs.json serve interactive OpenAPI 3.0 reference', async () => {
    const jsonRes = await request(app).get('/api/docs.json');
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.openapi).toBe('3.0.3');
    expect(jsonRes.body.paths['/api/matches/{id}/highlights']).toBeDefined();

    const htmlRes = await request(app).get('/api/docs');
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.text).toContain('Krikbuzz Live 2.0');
  });

  it('GET /api/matches/demo/highlights returns real turning points and stats', async () => {
    const res = await request(app).get('/api/matches/demo/highlights');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.turningPoints)).toBe(true);
    expect(typeof res.body.stats.totalBalls).toBe('number');
  });

  it('GET /api/matches/demo/bowling-spells returns over-by-over economy breakdowns', async () => {
    const res = await request(app).get('/api/matches/demo/bowling-spells');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.spells)).toBe(true);
    if (res.body.spells.length > 0) {
      expect(Array.isArray(res.body.spells[0].overBreakdown)).toBe(true);
      expect(typeof res.body.spells[0].economy).toBe('number');
    }
  });
});

