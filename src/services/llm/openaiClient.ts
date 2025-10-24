// back/src/services/llm/openaiClient.ts
import OpenAI from 'openai';

const apiKey = process.env.OPENAI_API_KEY!;
if (!apiKey) throw new Error('Faltou OPENAI_API_KEY no .env');

export const openai = new OpenAI({ apiKey });

const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const MAX_TOKENS = Number(process.env.LLM_MAX_TOKENS ?? 220); // saída curta padrão
const DAILY_CAP = Number(process.env.OPENAI_DAILY_SOFT_CAP_USD ?? 0.8); // soft cap

let day = new Date().toISOString().slice(0,10);
let spentUsd = 0;

// preços aproximados do gpt-4o-mini (USD por 1M tokens)
const PRICE_IN = 0.15, PRICE_OUT = 0.60;

function trackCost(usage?: {prompt_tokens?:number; completion_tokens?:number}) {
  if (!usage) return;
  const today = new Date().toISOString().slice(0,10);
  if (today !== day) { day = today; spentUsd = 0; }
  const inTok = usage.prompt_tokens ?? 0;
  const outTok = usage.completion_tokens ?? 0;
  const cost = (inTok * PRICE_IN + outTok * PRICE_OUT) / 1_000_000;
  spentUsd += cost;
}

export async function chat(
  messages: { role: 'system' | 'user' | 'assistant'; content: string; }[], 
  model?: string, 
  temperature = 0.2,
  // NOVO: Adicionado um 4º parâmetro opcional para maxTokens
  maxTokens?: number
) {
  // soft cap diário
  if (DAILY_CAP > 0 && spentUsd >= DAILY_CAP) {
    throw new Error(`Soft cap diário de OpenAI atingido (~US$ ${spentUsd.toFixed(3)}). Tente mais tarde ou aumente OPENAI_DAILY_SOFT_CAP_USD.`);
  }

  const res = await openai.chat.completions.create({
    model: model || MODEL,
    temperature,
    // CORREÇÃO: Usa o maxTokens recebido, ou o padrão MAX_TOKENS se nenhum for passado.
    max_tokens: maxTokens || MAX_TOKENS,
    messages
  });
  
  // custo
  // @ts-ignore
  trackCost(res.usage);
  return res.choices[0]?.message?.content ?? '';
}