// back/src/server/routes/agents.ts
import { Router } from 'express';
import { z } from 'zod';
import { agentService } from '../../agents/AgentService';
import { authMiddleware } from '../middleware/authMiddleware'; // TODO: Precisamos criar este middleware de autenticação

// --- Imports para o Agente de Avaliações ---
import * as mockAdapter from '../../services/google/mockReviewsAdapter';
import { promptSugerirResposta } from '../../services/reviews/prompts';
import { chat } from '../../services/llm/openaiClient';

export const agentsRouter = Router();

// ==========================================================
// ROTA DE CHAT (Para Agentes de Conversa como Atendimento/Concierge)
// ==========================================================
const ChatBody = z.object({
  message: z.string().min(1),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })).default([]),
});

// NOTA: No futuro, vamos adicionar o 'authMiddleware' aqui para proteger a rota
// agentsRouter.post('/:agentId/chat', authMiddleware, async (req, res) => {
agentsRouter.post('/:agentId/chat', async (req, res) => {
  try {
    const { agentId } = req.params;
    const { message, history } = ChatBody.parse(req.body);

    // --- TODO: Obter dados do usuário logado ---
    // Substitua estes valores 'mockados' pelos dados reais do usuário 
    // que virão do 'authMiddleware' (ex: req.user.id)
    const MOCK_USER_ID = 'user_123';
    const MOCK_HOTEL_ID = 'hotel_456';
    
    // 1. Encontrar o agente no nosso serviço
    const agent = agentService.getAgent(agentId);
    if (!agent) {
      return res.status(404).json({ error: `Agente '${agentId}' não encontrado.` });
    }

    // 2. Montar o input padronizado
    const input = {
      message,
      history,
      userId: MOCK_USER_ID,
      hotelId: MOCK_HOTEL_ID,
    };

    // 3. Delegar para o agente (Atendimento ou Concierge)
    const output = await agent.handleMessage(input);

    // 4. Retornar a resposta padronizada
    return res.json({ 
      ok: true, 
      response: output.response, 
      meta: output.meta 
    });

  } catch (error: any) {
    console.error(`[AgentsRouter] Erro ao processar agente ${req.params.agentId}:`, error);
    // Trata erros de validação do Zod
    if (error instanceof z.ZodError) {
      return res.status(400).json({ ok: false, error: 'Dados de entrada inválidos', details: error.errors });
    }
    return res.status(500).json({ ok: false, error: 'Erro interno do servidor ao processar o agente.' });
  }
});


// ==========================================================
// ROTAS DE WORKFLOW (Para Agente de Avaliações)
// (Lógica copiada de routes/reviews.ts)
// ==========================================================

// GET /agents/reviews/list -> Retorna a lista de avaliações
agentsRouter.get('/reviews/list', async (req, res) => {
  try {
    const reviews = await mockAdapter.getFakeReviews();
    res.json({ ok: true, reviews });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /agents/reviews/:reviewId/suggest-reply -> Gera uma sugestão de resposta com IA
agentsRouter.post('/reviews/:reviewId/suggest-reply', async (req, res) => {
  const { reviewId } = req.params;
  try {
    const review = await mockAdapter.findFakeReviewById(reviewId);
    if (!review) {
      return res.status(404).json({ ok: false, error: 'Avaliação não encontrada' });
    }

    const suggestion = await chat(
      promptSugerirResposta({ rating: review.rating, text: review.text }),
      process.env.OPENAI_MODEL,
      0.5,
      500 
    );

    res.json({ ok: true, suggestion: suggestion.trim() });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /agents/reviews/:reviewId/reply -> "Publica" a resposta
const ReplyBody = z.object({
    replyText: z.string().min(1)
});

agentsRouter.post('/reviews/:reviewId/reply', async (req, res) => {
    const { reviewId } = req.params;
    try {
        const { replyText } = ReplyBody.parse(req.body);
        const result = await mockAdapter.postFakeReply(reviewId, replyText);
        if (!result.ok) {
            return res.status(404).json(result);
        }
        res.json(result);
    } catch (e: any) {
        res.status(500).json({ ok: false, error: e.message });
    }
});