// back/src/server/routes/concierge.ts
import { Router } from 'express';
import { z } from 'zod';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chat } from '../../services/llm/openaiClient.js';
import { promptPrincipalConcierge } from '../../services/concierge/prompts.js';

export const conciergeRouter = Router();

const CONCIERGE_CONFIG_FILE = path.join(process.cwd(), 'data', 'concierge_hotel.json');

const RequestBody = z.object({
  text: z.string().min(1),
  // No futuro, podemos passar o histórico aqui também se necessário
});

conciergeRouter.post('/reply', async (req, res) => {
  const { text } = RequestBody.parse(req.body);

  let conciergeConfig: any = {};
  try {
    const raw = await fs.readFile(CONCIERGE_CONFIG_FILE, 'utf-8');
    conciergeConfig = JSON.parse(raw);
  } catch (e) {
    console.warn("Aviso: Não foi possível carregar o ficheiro de configuração do concierge.");
  }
  
  try {
    const reply = await chat(
      promptPrincipalConcierge(text, conciergeConfig), // Passa toda a configuração para o prompt
      process.env.OPENAI_CONCIERGE_MODEL || process.env.OPENAI_MODEL, // Permite usar um modelo diferente para o concierge
      0.4 // Um pouco mais criativo
    );
    return res.json({ ok: true, kind: 'concierge', reply: reply.trim() });
  } catch (e) {
    console.error('[CONCIERGE] Erro na resposta da LLM:', e);
    return res.status(500).json({ ok: false, error: 'Não foi possível gerar uma resposta no momento.' });
  }
});