// back/src/server/routes/agents.ts
import { Router } from 'express';
import { z } from 'zod';
import { agentService } from '../../agents/AgentService';
// TODO: Adicionar middleware de autenticação real
// import { authMiddleware } from '../middleware/authMiddleware'; 

// --- Imports para o Agente de Avaliações ---
import * as mockAdapter from '../../services/google/mockReviewsAdapter';
import { promptSugerirResposta } from '../../services/reviews/prompts';
import { chat } from '../../services/llm/openaiClient';

export const agentsRouter = Router();

// ==========================================================
// ROTA DE CHAT (Para Agentes de Conversa)
// ==========================================================
const ChatBody = z.object({
  message: z.string().min(1),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })).default([]),
});

// agentsRouter.post('/:agentId/chat', authMiddleware, async (req, res) => { // Descomentar quando auth estiver pronto
agentsRouter.post('/:agentId/chat', async (req, res) => {
  try {
    const { agentId } = req.params;
    const { message, history } = ChatBody.parse(req.body);

    // TODO: Obter dados do usuário real do req.user (do authMiddleware)
    const MOCK_USER_ID = 'user_123';
    const MOCK_HOTEL_ID = 'hotel_456';
    
    const agent = agentService.getAgent(agentId);
    if (!agent) {
      return res.status(404).json({ ok: false, error: `Agente '${agentId}' não encontrado.` });
    }

    const input = {
      message,
      history,
      userId: MOCK_USER_ID,
      hotelId: MOCK_HOTEL_ID,
    };

    const output = await agent.handleMessage(input);

    return res.json({ 
      ok: true, 
      response: output.response, 
      meta: output.meta 
    });

  } catch (error: any) {
    console.error(`[AgentsRouter Chat] Erro ao processar agente ${req.params.agentId}:`, error);
    if (error instanceof z.ZodError) {
      return res.status(400).json({ ok: false, error: 'Dados de entrada inválidos', details: error.errors });
    }
    return res.status(500).json({ ok: false, error: 'Erro interno do servidor ao processar o agente.' });
  }
});


// ==========================================================
// ROTAS DE WORKFLOW (Para Agente de Avaliações)
// ==========================================================

// GET /agents/reviews/list -> Retorna a lista de avaliações
// agentsRouter.get('/reviews/list', authMiddleware, async (req, res) => { // Descomentar quando auth estiver pronto
agentsRouter.get('/reviews/list', async (req, res) => {
  try {
    const reviews = await mockAdapter.getFakeReviews();
    res.json({ ok: true, reviews });
  } catch (e: any) {
    console.error('[AgentsRouter ListReviews] Erro:', e);
    res.status(500).json({ ok: false, error: e.message || 'Erro ao buscar avaliações.' });
  }
});

// --- P4a: Schema para validar o corpo da requisição de suggest-reply ---
const SuggestBody = z.object({
    // Espera uma string opcional, com default se não vier
    personality: z.string().optional().default('Cordial & Prestativo') 
});

// POST /agents/reviews/:reviewId/suggest-reply -> Gera uma sugestão de resposta com IA
// agentsRouter.post('/reviews/:reviewId/suggest-reply', authMiddleware, async (req, res) => { // Descomentar quando auth estiver pronto
agentsRouter.post('/reviews/:reviewId/suggest-reply', async (req, res) => {
  const { reviewId } = req.params;
  try {
    // --- P4a: Validar e extrair 'personality' do corpo da requisição ---
    const { personality } = SuggestBody.parse(req.body);

    const review = await mockAdapter.findFakeReviewById(reviewId);
    if (!review) {
      return res.status(404).json({ ok: false, error: 'Avaliação não encontrada' });
    }

    const suggestion = await chat(
      // --- P4a: Passar 'personality' para a função do prompt ---
      promptSugerirResposta({ 
        rating: review.rating, 
        text: review.text,
        personality: personality // Passa o valor validado
      }),
      process.env.OPENAI_MODEL, // Considerar um modelo específico para reviews?
      0.5, // Temperatura pode ser ajustada
      500  // Max tokens (bom valor)
    );

    res.json({ ok: true, suggestion: suggestion.trim() });
  } catch (e: any) {
     // --- P4a: Tratamento de erro aprimorado ---
    console.error(`[AgentsRouter SuggestReply] Erro para review ${reviewId}:`, e);
    if (e instanceof z.ZodError) {
      return res.status(400).json({ ok: false, error: 'Dados de entrada inválidos (personality)', details: e.errors });
    }
    res.status(500).json({ ok: false, error: e.message || 'Erro ao gerar sugestão.' });
  }
});

// POST /agents/reviews/:reviewId/reply -> "Publica" a resposta
const ReplyBody = z.object({
    replyText: z.string().min(1)
});

// agentsRouter.post('/reviews/:reviewId/reply', authMiddleware, async (req, res) => { // Descomentar quando auth estiver pronto
agentsRouter.post('/reviews/:reviewId/reply', async (req, res) => {
    const { reviewId } = req.params;
    try {
        const { replyText } = ReplyBody.parse(req.body);
        const result = await mockAdapter.postFakeReply(reviewId, replyText);
        if (!result.ok) {
            // O adapter já retorna o status correto aqui (404)
            return res.status(404).json(result); 
        }
        res.json(result);
    } catch (e: any) {
        console.error(`[AgentsRouter PostReply] Erro para review ${reviewId}:`, e);
        if (e instanceof z.ZodError) {
          return res.status(400).json({ ok: false, error: 'Dados de entrada inválidos (replyText)', details: e.errors });
        }
        res.status(500).json({ ok: false, error: e.message || 'Erro ao postar resposta.' });
    }
});