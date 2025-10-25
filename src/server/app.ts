// back/src/server/app.ts

import express from 'express';
import cors from 'cors';

// --- NOSSAS ROTAS ATUAIS ---
import { healthRouter } from './routes/health.js';
import { llmRouter } from './routes/llm.js';
import { bookingRouter } from './routes/booking.js';
import { adminRouter } from './routes/admin.js';
import { conciergeAdminRouter } from './routes/concierge_admin.js';
import { authRouter } from './routes/auth.js';

// --- NOSSA NOVA ROTA MESTRA DE AGENTES ---
import { agentsRouter } from './routes/agents.js'; 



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
app.use('/health', healthRouter);
app.use('/llm', llmRouter); // Rota de debug (pode sair em prod)
app.use('/booking', bookingRouter); // Rota do HBook (precisamos rever)
app.use('/auth', authRouter); // Rota de autenticação

// --- ROTAS DE ADMINISTRAÇÃO ---
app.use('/admin', adminRouter); 
app.use(conciergeAdminRouter); // Rota '/admin/concierge' (FICA)

// --- ROTA MESTRA DE AGENTES ---
app.use('/agents', agentsRouter); // <-- 1. ADICIONAMOS A NOVA ROTA

export default app;