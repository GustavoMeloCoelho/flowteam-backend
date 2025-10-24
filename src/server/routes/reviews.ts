// back/src/server/routes/reviews.ts
import { Router } from 'express';
import { z } from 'zod';
import * as mockAdapter from '../../services/google/mockReviewsAdapter.js';
import { promptSugerirResposta } from '../../services/reviews/prompts.js';
import { chat } from '../../services/llm/openaiClient.js';

export const reviewsRouter = Router();

// GET /reviews/list -> Retorna a lista de avaliações do nosso mock
reviewsRouter.get('/list', async (req, res) => {
  try {
    const reviews = await mockAdapter.getFakeReviews();
    res.json({ ok: true, reviews });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /reviews/:reviewId/suggest-reply -> Gera uma sugestão de resposta com IA
reviewsRouter.post('/:reviewId/suggest-reply', async (req, res) => {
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
      // AQUI ESTÁ A CORREÇÃO para evitar respostas cortadas.
      500
    );

    res.json({ ok: true, suggestion: suggestion.trim() });
  } catch (e: any) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /reviews/:reviewId/reply -> "Publica" a resposta (salva no nosso mock)
const ReplyBody = z.object({
    replyText: z.string().min(1)
});

reviewsRouter.post('/:reviewId/reply', async (req, res) => {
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