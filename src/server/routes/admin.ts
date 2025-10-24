import { Router } from 'express';

export const adminRouter = Router();

adminRouter.get('/usage', (req, res) => {
  res.json({
    ok: true,
    usage: {
      day: new Date().toISOString().slice(0, 10),
      spentUsd: 0.0,          // pode trocar por valor real futuramente
      dailySoftCap: 0.20      // por ex., US$ 0,50/dia como limite “macio”
    }
  });
});
