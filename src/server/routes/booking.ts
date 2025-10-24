import { Router } from 'express';
import { z } from 'zod';
import { getAvailability, buildDeepLink } from '../../services/hbook/adapter.js';

export const bookingRouter = Router();

const Body = z.object({
  checkin: z.string().min(8),   // "DD/MM/AAAA"
  checkout: z.string().min(8),
  adults: z.coerce.number().int().min(1),
  children: z.coerce.number().int().min(0).optional(),
  childrenAges: z.array(z.coerce.number().int().min(0)).optional(),
  language: z.enum(['pt','en','es']).optional()
});

bookingRouter.post('/availability', async (req, res) => {
  const params = Body.parse(req.body);
  try {
    const data = await getAvailability(params);
    res.json({ ok: true, ...data });
  } catch (e:any) {
    console.error('[booking/availability]', e);
    res.status(502).json({ ok: false, error: String(e?.message || e) });
  }
});

bookingRouter.post('/deeplink', (req, res) => {
  const params = Body.parse(req.body);
  const url = buildDeepLink(params);
  res.json({ ok: true, url });
});
