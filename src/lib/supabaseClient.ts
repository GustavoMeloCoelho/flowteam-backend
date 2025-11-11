// back/src/lib/supabaseClient.ts

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('--- ERRO FATAL ---');
  console.error('SUPABASE_URL ou SUPABASE_SERVICE_KEY não definidos no .env');
  console.error('O serviço de Knowledge (RAG) não funcionará.');
  // (Em um app de produção, poderíamos dar um 'process.exit(1)' aqui)
}

/**
 * Cliente Admin do Supabase
 *
 * Usa a Service Role Key para ter privilégios de administrador
 * (bypass RLS) para operações de backend, como salvar arquivos
 * e gerar embeddings.
 */
export const supabaseAdmin = createClient(
  supabaseUrl || '', 
  supabaseServiceKey || ''
);