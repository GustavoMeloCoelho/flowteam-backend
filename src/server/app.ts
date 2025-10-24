
import express from 'express';
import cors from 'cors';
import { healthRouter } from './routes/health.js';
import { llmRouter } from './routes/llm.js';
import { bookingRouter } from './routes/booking.js';
import { assistRouter } from './routes/assist.js';
import { reviewsRouter } from './routes/reviews.js';

// --- CORREÇÕES ---
// 1. Importar TODAS as rotas que estamos a usar.
import { adminRouter } from './routes/admin.js';
import { conciergeRouter } from './routes/concierge.js';
import { conciergeAdminRouter } from './routes/concierge_admin.js';

import { authRouter } from './routes/auth.js';

const allowed = (process.env.CORS_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map(s => s.trim());

const app = express();

app.use(cors({
  origin: allowed,
  methods: ['GET','POST','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','x-admin-token'],
}));

app.use(express.json({ limit: '1mb' }));

// --- ORGANIZAÇÃO DAS ROTAS ---
// Rotas públicas para os agentes e funcionalidades principais
app.use('/health', healthRouter);
app.use('/llm', llmRouter);
app.use('/booking', bookingRouter);
app.use('/assist', assistRouter);
app.use('/concierge', conciergeRouter); // Agora a rota do chat concierge está ATIVA.

// Rotas de administração
app.use('/admin', adminRouter); // <-- CORRIGIDO: Adicionado o prefixo /admin.
app.use(conciergeAdminRouter); // O conciergeAdminRouter já define o seu próprio caminho completo.
app.use('/reviews', reviewsRouter);

app.use('/auth', authRouter);

export default app;

