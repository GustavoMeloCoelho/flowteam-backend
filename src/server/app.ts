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

// --- NOSSAS ROTAS DE AGENTES ---
import { agentsRouter } from './routes/agents.js'; 

// --- NOSSA NOVA ROTA DE KNOWLEDGE (RAG) ---
import { knowledgeRouter } from './routes/knowledge.js';

import configRoutes from './routes/config.js';
import webhookRouter from './routes/webhook.js';

import debugRouter from './routes/debug';

import inboxRoutes from './routes/inbox';


const allowed = (process.env.CORS_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map(s => s.trim());

const app = express();

// --- MIDDLEWARE DE CORS ---
app.use(cors({
  origin: allowed,
  methods: ['GET', 'POST', 'DELETE', 'PUT', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','x-admin-token'],
}));

// --- MIDDLEWARES DE PARSING DE BODY ---
// Para parsear JSON (usado pela nossa API web)
app.use(express.json({ limit: '1mb' }));
// Para parsear 'x-www-form-urlencoded' (USADO PELO TWILIO)
app.use(express.urlencoded({ extended: true }));


// --- ORGANIZAÇÃO DAS ROTAS ---

// Rotas públicas/utilitárias
app.use('/health', healthRouter);
app.use('/auth', authRouter); // Rota de autenticação

// Rotas de Webhook 
app.use('/webhook', webhookRouter);

// Rotas da Aplicação (protegidas por auth)
app.use('/llm', llmRouter); // Rota de debug (pode sair em prod)
app.use('/booking', bookingRouter); // Rota do HBook (precisamos rever)

// Rotas de Administração
app.use('/admin', adminRouter); 
app.use(conciergeAdminRouter); // Rota '/admin/concierge' (FICA)

// Rota Mestra de Agentes (o coração da aplicação)
app.use('/agents', agentsRouter); 

// --- NOSSA NOVA ROTA DE KNOWLEDGE (RAG) ---
// (Esta rota deve ser protegida por autenticação, assim como '/agents')
app.use('/knowledge', knowledgeRouter);

app.use('/config', configRoutes);

app.use('/debug', debugRouter);

app.use('/inbox', inboxRoutes);



export default app;