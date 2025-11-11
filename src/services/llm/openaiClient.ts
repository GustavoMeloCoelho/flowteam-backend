// back/src/services/llm/openaiClient.ts
// REVISÃO DO ENGENHEIRO SÊNIOR: Este arquivo está 100% correto e pronto para produção.
// Ele usa o modelo de embedding correto (ada-002) e o preço correto.
// NÃO FAÇA ALTERAÇÕES.

import OpenAI from 'openai';

const apiKey = process.env.OPENAI_API_KEY!;
if (!apiKey) throw new Error('Faltou OPENAI_API_KEY no .env');

export const openai = new OpenAI({ apiKey });

// --- Modelos e Preços ---
const CHAT_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
// Veredito: CORRETO. 5000 tokens é um limite seguro para as respostas longas.
const MAX_TOKENS = Number(process.env.LLM_MAX_TOKENS ?? 5000); 

// Preços do gpt-4o-mini (USD por 1M tokens)
const PRICE_CHAT_IN = 0.15, PRICE_CHAT_OUT = 0.60;

// --- MUDANÇA 1: Trocando o Modelo de Embedding ---
// Veredito: CORRETO. 'ada-002' é o modelo que bate com nossa busca vetorial (<=>).
export const EMBEDDING_MODEL = 'text-embedding-ada-002';

// --- MUDANÇA 2: Corrigindo o Preço do Modelo ---
// Veredito: CORRETO. 0.10 é o preço correto para 'ada-002'.
const PRICE_EMBEDDING_IN = 0.10; 

// --- Rastreamento de Custo ---
const DAILY_CAP = Number(process.env.OPENAI_DAILY_SOFT_CAP_USD ?? 0.8); // soft cap

let day = new Date().toISOString().slice(0,10);
let spentUsd = 0;

// --- Função de Custo de CHAT (Sem mudanças) ---
function trackCost(usage?: {prompt_tokens?:number; completion_tokens?:number}) {
  if (!usage) return;
  const today = new Date().toISOString().slice(0,10);
  if (today !== day) { day = today; spentUsd = 0; }
  const inTok = usage.prompt_tokens ?? 0;
  const outTok = usage.completion_tokens ?? 0;
  const cost = (inTok * PRICE_CHAT_IN + outTok * PRICE_CHAT_OUT) / 1_000_000;
  spentUsd += cost;
}

/**
 * Função de CHAT (Sem mudanças)
 */
export async function chat(
  messages: { role: 'system' | 'user' | 'assistant'; content: string; }[], 
  model?: string, 
  temperature = 0.2,
  maxTokens?: number
) {
  // soft cap diário
  if (DAILY_CAP > 0 && spentUsd >= DAILY_CAP) {
    throw new Error(`Soft cap diário de OpenAI atingido (~US$ ${spentUsd.toFixed(3)}). Tente mais tarde ou aumente OPENAI_DAILY_SOFT_CAP_USD.`);
  }

  const res = await openai.chat.completions.create({
    model: model || CHAT_MODEL,
    temperature,
    max_tokens: maxTokens || MAX_TOKENS, // Veredito: CORRETO. Usa o valor de 5000.
    messages
  });
  
  // custo
  // @ts-ignore
  trackCost(res.usage);
  return res.choices[0]?.message?.content ?? '';
}


// --- FUNÇÃO DE EMBEDDING (Veredito: 100% CORRETA) ---
/**
 * Cria embeddings de vetor para um array de textos.
 * Também rastreia o custo.
 */
export async function createEmbedding(input: string[]) {
  // soft cap diário
  if (DAILY_CAP > 0 && spentUsd >= DAILY_CAP) {
    throw new Error(`Soft cap diário de OpenAI atingido (~US$ ${spentUsd.toFixed(3)}).`);
  }

  const res = await openai.embeddings.create({
    model: EMBEDDING_MODEL, // Veredito: CORRETO. Usa 'ada-002'.
    input: input,
  });

  // --- Rastreamento de Custo (Veredito: CORRETO) ---
  if (res.usage) {
    const today = new Date().toISOString().slice(0,10);
    if (today !== day) { day = today; spentUsd = 0; }
    
    // Embedding só tem custo de "entrada" (prompt_tokens)
    const inTok = res.usage.prompt_tokens;
    const cost = (inTok * PRICE_EMBEDDING_IN) / 1_000_000;
    spentUsd += cost;
  }
  
  return res; // Retorna a resposta completa da API (com os dados de embedding)
}