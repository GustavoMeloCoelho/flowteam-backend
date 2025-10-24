// back/src/server/routes/concierge_admin.ts
import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';

const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'dev_token';
const FILE = path.join(process.cwd(), 'data', 'concierge_hotel.json');

const Coords = z.object({ lat: z.number(), lng: z.number() });

const Item = z.object({
  name: z.string().min(1),
  group: z.string().min(1),
  subgroup: z.string().min(1),
  tags: z.array(z.string()).default([]),
  address: z.string().optional(),
  notes: z.string().optional(),
  // CORREÇÃO: Removida a validação .url() para ser mais flexível por enquanto
  linkIndicado: z.string().optional(), 
  // Outros campos opcionais
  coords: Coords.optional(),
  priceLevel: z.number().int().min(0).max(4).optional(),
  mustTry: z.string().optional(),
  goodFor: z.array(z.string()).optional(),
  reservationNeeded: z.boolean().optional(),
  website: z.string().url().optional(), // Mantido URL aqui, pois é um campo diferente
  phone: z.string().optional(),
  placeId: z.string().nullable().optional(),
});

const Doc = z.object({
  hotel: z.object({
    name: z.string().optional(),
    lat: z.number().optional(),
    lng: z.number().optional(),
    defaultRadiusKm: z.number().positive().optional(),
    aboutRegion: z.string().optional(), 
  }).default({}),
  tone: z.object({
    personality: z.string().optional(), 
    businessObjective: z.string().optional(), 
  }).default({}),
  preferences: z.object({
    preferTags: z.array(z.string()).default([]),
    avoidTags: z.array(z.string()).default([]),
    priceCap: z.number().int().min(0).max(4).default(4),
    openNow: z.boolean().default(false),
    dietary: z.array(z.string()).default([])
  }).default({}),
  catalog: z.array(Item).default([])
});

export const conciergeAdminRouter = Router();

function checkAuth(req: any, res: any) {
  const token = req.headers['x-admin-token'];
  if (token !== ADMIN_TOKEN) {
    res.status(401).json({ ok:false, error:'unauthorized' });
    return false;
  }
  return true;
}

conciergeAdminRouter.get('/admin/concierge', async (_req, res) => {
  try {
    const raw = await fs.readFile(FILE, 'utf-8');
    const docData = JSON.parse(raw);
    res.json({ ok:true, doc: docData });
  } catch {
    res.json({ ok:true, doc: {} });
  }
});

conciergeAdminRouter.post('/admin/concierge', async (req, res) => {
  if (!checkAuth(req, res)) return;
  try {
    const parsed = Doc.parse(req.body);
    await fs.writeFile(FILE, JSON.stringify(parsed, null, 2), 'utf-8');
    res.json({ ok:true });
  } catch (e:any) {
    console.error('[ADMIN CONCIERGE SAVE ERROR]', JSON.stringify(e.errors || e.message, null, 2));
    res.status(400).json({ ok:false, error: e.errors || String(e?.message || e) });
  }
});