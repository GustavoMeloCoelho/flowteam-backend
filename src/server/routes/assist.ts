// back/src/server/routes/assist.ts
import { Router } from 'express';
import { z } from 'zod';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chat } from '../../services/llm/openaiClient.js';
import { getAvailability, buildDeepLink } from '../../services/hbook/adapter.js';
import { diffNights } from '../../lib/format.js';
import {
  promptExtracaoDados,
  promptRespostaFAQ,
  promptRedacaoDisponivel,
  promptRedacaoSemDisponibilidade,
  promptPerguntaClarificacao
} from '../../services/assist/prompts.js';

export const assistRouter = Router();

const POLITICAS_FILE = path.join(process.cwd(), 'data', 'politicas_hotel.json');

// NOVO: Schema do corpo da requisição espera um histórico
const RequestBody = z.object({
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })),
  currentDateBra: z.string().optional(),
});

const ExtractionSchema = z.object({
  intent: z.enum(['FAQ', 'ORCAMENTO', 'CONCIERGE', 'OUTROS']),
  checkin: z.string().nullable(),
  checkout: z.string().nullable(),
  adults: z.number().int().nonnegative().default(0),
  askClarify: z.boolean().default(false),
  clarifyQuestion: z.string().nullable().optional().default(null as any),
});
type Extraction = z.infer<typeof ExtractionSchema>;

const hasFullYear = (s?: string | null) => !!s && /^\d{2}\/\d{2}\/\d{4}$/.test(s);

assistRouter.post('/reply', async (req, res) => {
  const { history, currentDateBra } = RequestBody.parse(req.body);
  const lastUserMessage = history.findLast(m => m.role === 'user')?.content || '';

  let politicasHotel = [];
  try {
    const raw = await fs.readFile(POLITICAS_FILE, 'utf-8');
    politicasHotel = JSON.parse(raw);
  } catch (e) { console.warn("Aviso: Não foi possível carregar o ficheiro de políticas do hotel."); }
  
  let extraction: Extraction;
  try {
    const extractionRaw = await chat(
      promptExtracaoDados(history, currentDateBra, politicasHotel), // NOVO: Passa o histórico
      process.env.OPENAI_MODEL, 0.1
    );
    const cleaned = extractionRaw.trim().replace(/```json|```/g, '');
    extraction = ExtractionSchema.parse(JSON.parse(cleaned));
  } catch (e) {
    console.error('[ASSIST] Erro na extração da LLM:', e);
    return res.status(422).json({ ok: false, kind: 'parse_error', error: 'LLM não retornou JSON válido' });
  }

  if (extraction.intent === 'FAQ') {
    const reply = await chat(promptRespostaFAQ(lastUserMessage, politicasHotel), process.env.OPENAI_MODEL);
    return res.json({ ok: true, kind: 'non_budget', extraction, reply });
  }
  if (extraction.intent !== 'ORCAMENTO') {
    return res.json({ ok: true, kind: 'non_budget', extraction, reply: 'Desculpe, não entendi como posso ajudar com isso. Posso ajudar com pedidos de orçamento ou dúvidas sobre o hotel.' });
  }

  if (extraction.askClarify) {
    const reply = await chat(
      promptPerguntaClarificacao(extraction.clarifyQuestion || 'Pode me dar mais detalhes?'),
      process.env.OPENAI_MODEL
    );
    return res.json({ ok: true, kind: 'clarify', extraction, reply });
  }
  
  const { checkin, checkout, adults } = extraction;

  if (!hasFullYear(checkin) || !hasFullYear(checkout) || adults < 1) {
    let question = 'Pode confirmar as datas (DD/MM/AAAA) e o número de adultos?';
    if (!hasFullYear(checkin) || !hasFullYear(checkout)) question = 'Por favor, informe as datas de check-in e check-out completas (DD/MM/AAAA).';
    else if (adults < 1) question = 'Para quantas pessoas adultas seria a reserva?';
    
    const reply = await chat(promptPerguntaClarificacao(question), process.env.OPENAI_MODEL);
    return res.json({ ok: true, kind: 'clarify', extraction, reply });
  }
  
  const nNoites = diffNights(checkin!, checkout!);
  if (!Number.isFinite(nNoites) || nNoites <= 0) {
     const reply = await chat(promptPerguntaClarificacao('Período inválido. Pode confirmar as datas?'), process.env.OPENAI_MODEL);
     return res.json({ ok: true, kind: 'clarify', extraction, reply });
  }

  try {
    const availability = await getAvailability({ checkin: checkin!, checkout: checkout!, adults, children: 0, childrenAges: [] });
    const deeplink = buildDeepLink({ checkin: checkin!, checkout: checkout!, adults });
    const ofertaveis = (availability.rooms || []).filter((r: any) => r.available || r.Availability > 0);
      
    if (ofertaveis.length > 0) {
      const reply = await chat(
        promptRedacaoDisponivel({ checkin: checkin!, checkout: checkout!, nNoites }),
        process.env.OPENAI_MODEL, 0.3
      );
      return res.json({ ok: true, kind: 'available', extraction, reply: reply.trim(), deeplink });
    } else {
      const reply = await chat(promptRedacaoSemDisponibilidade({ checkin: checkin!, checkout: checkout!, sugestoes: availability.suggestions }), process.env.OPENAI_MODEL, 0.3);
      return res.json({ ok: true, kind: 'unavailable', extraction, reply: reply.trim(), deeplink });
    }

  } catch (e: any) {
    console.error('[ASSIST] Erro na consulta HBOOK', e);
    const deeplink = buildDeepLink({ checkin: checkin!, checkout: checkout!, adults });
    const apology = `Tivemos uma instabilidade ao consultar as vagas. Você pode tentar diretamente no nosso site: ${deeplink}`;
    return res.status(502).json({ ok: false, kind: 'engine_error', extraction, error: String(e?.message || e), reply: apology, deeplink });
  }
});