// back/src/server/routes/llm.ts
import { Router } from 'express';
import { z } from 'zod';
import { chat } from '../../services/llm/openaiClient.js';

export const llmRouter = Router();

/**
 * POST /llm/test
 * body: { prompt?: string }
 * -> retorna uma resposta da OpenAI (hello world)
 */
llmRouter.post('/test', async (req, res) => {
  const Body = z.object({ prompt: z.string().optional().default('Confirme que a API está funcionando.') });
  const { prompt } = Body.parse(req.body);

  try {
    const content = await chat([
      { role: 'system', content: 'Responda em PT-BR, curto e claro.' },
      { role: 'user', content: prompt }
    ]);
    res.json({ ok: true, provider: 'openai', model: process.env.OPENAI_MODEL, reply: content });
  } catch (err: any) {
    console.error('[llm/test] error', err);
    res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

/**
 * POST /llm/extract
 * body: { text: string, currentDateBra?: string }
 * -> classifica intenção e extrai campos (JSON)
 *
 * REGRAS (importantes p/ nosso motor):
 * - Se datas vierem sem ANO (ex.: "12 a 14/10"), NÃO presumir. Pedir confirmação (askClarify=true).
 * - Se houver crianças (children>0), EXIGIR childrenAges[] com o MESMO tamanho de children.
 * - Responder APENAS com JSON válido, sem texto extra.
 */
llmRouter.post('/extract', async (req, res) => {
  const Body = z.object({
    text: z.string().min(1),
    currentDateBra: z.string().optional() // ex: "08/09/2025"
  });
  const { text, currentDateBra } = Body.parse(req.body);

  // —— PROMPT DE EXTRAÇÃO (atualizado) ——
  const system = `
Você é um extrator de intenções para orçamento de hospedagem (hotelaria).
Sua saída deve ser APENAS um JSON válido (sem comentários, sem Markdown).
Se não tiver certeza, seja conservador e solicite confirmação.
`.trim();

  const user = `
INSTRUÇÕES (PT-BR):
1) Classifique a intenção do usuário em: ["FAQ","ORCAMENTO","CONCIERGE","OUTROS"].
2) Para ORCAMENTO, extraia:
   - checkin (formato "DD/MM/AAAA" ou null)
   - checkout (formato "DD/MM/AAAA" ou null)
   - adults (número inteiro >=0)
   - children (número inteiro >=0)
   - childrenAges (array de inteiros; vazio se children=0)
   - roomTypePreference (string ou null)
   - askClarify (boolean) e clarifyQuestion (string ou null)
   - notes (string ou null)
   - confidence (0..1)

REGRAS IMPORTANTES:
A) Datas sem ANO (ex.: "12 a 14/10") ou ambíguas -> NÃO presuma o ano. Marque askClarify=true e
   escreva uma pergunta objetiva: "Pode confirmar as datas completas com ano (DD/MM/AAAA a DD/MM/AAAA)?"
B) Crianças: se children>0 e childrenAges estiver vazio ou com tamanho diferente de children,
   defina askClarify=true e pergunte: "Quais as idades das crianças? (ex.: 5 e 9 anos)".
C) Normalize números em texto ("duas crianças" -> children=2). Coloque idades como inteiros.
D) Se a mensagem não pedir orçamento, não force ORCAMENTO; use FAQ/CONCIERGE/OUTROS.
E) Seja conservador: só coloque askClarify=false quando TUDO essencial estiver presente.

Contexto de data atual (fuso America/Sao_Paulo): CURRENT_DATE=${currentDateBra ?? '(defina no backend)'}.
Não é obrigatório converter datas relativas; se houver risco de erro, prefira askClarify=true.

MENSAGEM DO CLIENTE:
"""
${text}
"""

FORMATO DE SAÍDA (APENAS JSON):
{
  "intent": "FAQ|ORCAMENTO|CONCIERGE|OUTROS",
  "checkin": "DD/MM/AAAA|null",
  "checkout": "DD/MM/AAAA|null",
  "adults": 0,
  "children": 0,
  "childrenAges": [],
  "roomTypePreference": null,
  "askClarify": false,
  "clarifyQuestion": null,
  "notes": null,
  "confidence": 0
}
`.trim();

  try {
    const raw = await chat([
      { role: 'system', content: system },
      { role: 'user', content: user }
    ], process.env.OPENAI_MODEL);

    // Tenta parsear JSON (a LLM foi instruída a retornar só JSON)
    let parsed: unknown;
    try {
      const cleaned = raw.trim().replace(/```json|```/g, '');
      parsed = JSON.parse(cleaned);
    } catch {
      return res.status(422).json({ ok: false, error: 'LLM não retornou JSON válido', raw });
    }
    res.json({ ok: true, data: parsed });
  } catch (err: any) {
    console.error('[llm/extract] error', err);
    res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});
