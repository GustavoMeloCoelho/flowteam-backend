// back/src/server/routes/webhook.ts
// --- VERSÃO 3.1 - Adiciona last_message_preview (Denormalização) ---

import { Router } from 'express';
import { agentService } from '../../agents/AgentService';
import { sendZapiTextMessage } from '../../services/zapiService';
import { supabaseAdmin } from '../../lib/supabaseClient.js';

const webhookRouter = Router();

// (A função 'splitMessage' continua a mesma)
function splitMessage(text: string, maxLength = 1000): string[] {
  // ... (código do splitMessage sem mudanças)
  const chunks: string[] = [];
  if (text.length <= maxLength) { return [text]; }
  let currentChunk = '';
  const lines = text.split('\n');
  for (const line of lines) {
    if (currentChunk.length + line.length + 1 > maxLength) {
      chunks.push(currentChunk.trim());
      currentChunk = '';
    }
    currentChunk += line + '\n';
  }
  if (currentChunk.trim().length > 0) {
    chunks.push(currentChunk.trim());
  }
  return chunks;
}

const SESSION_TIMEOUT_MINUTES = 15;

/**
 * @route POST /webhook/zapi
 * @desc Endpoint principal de recebimento de mensagens
 */
webhookRouter.post('/zapi', async (req, res) => {
  console.log('[Webhook] Mensagem recebida da Z-API!');
  
  try {
    const body = req.body;
    const messageText = body.text?.message || body.message;
    const senderPhone = (body.phone as string)?.replace(/\D/g, ''); 
    const senderName = body.chatName || 'Visitante'; 

    if (!messageText || !senderPhone) {
      console.warn('[Webhook] Payload Z-API inválido ou não é uma mensagem de texto.', body);
      return res.status(200).json({ ok: true, message: 'Não é uma mensagem de texto processável.' });
    }

    console.log(`[Webhook] Mensagem de ${senderPhone} (${senderName}): "${messageText}"`);

    // --- ETAPA 1: Lógica de Memória (Prioridade #1) ---
    const fifteenMinutesAgo = new Date(Date.now() - SESSION_TIMEOUT_MINUTES * 60 * 1000).toISOString();
    const { data: historyData, error: historyError } = await supabaseAdmin
      .from('chat_messages')
      .select('role, content')
      .eq('user_id', senderPhone)
      .gt('created_at', fifteenMinutesAgo) 
      .order('created_at', { ascending: true });

    if (historyError) {
      console.error('[Webhook] Erro ao buscar histórico:', historyError);
    }
    const history = (historyData || []);

    await supabaseAdmin.from('chat_messages').insert({
      user_id: senderPhone,
      role: 'user',
      content: messageText
    });
    
    // --- ETAPA 1.5 (Gerenciamento do Inbox - Prioridade #3) ---
    const { data: conversation, error: upsertError } = await supabaseAdmin
      .from('conversations')
      .upsert({ 
        user_id: senderPhone, 
        user_name: senderName,
        status: 'bot', 
        last_message_at: new Date().toISOString(),
        last_message_preview: messageText // <-- MUDANÇA (P3 Preview)
      }, { 
        onConflict: 'user_id' 
      })
      .select() 
      .single();

    if (upsertError) {
      console.error('[Webhook] Erro ao fazer UPSERT na tabela conversations:', upsertError);
    }
    
    if (conversation && conversation.status === 'human') {
      console.log(`[Webhook] Conversa ${senderPhone} está em modo 'human'. Ignorando IA.`);
      return res.status(200).json({ ok: true, message: 'Conversa em modo humano.' });
    }
    // --- FIM DA MUDANÇA (P3) ---

    // --- 2. Chamar o Agente (O Cérebro) ---
    const agent = agentService.getAgent('atendimento'); 
    const agentInput = {
      message: messageText,
      history: history, 
      userId: senderPhone,
      hotelId: 'pousada_dos_sonhos'
    };

    const agentOutput = await agent.handleMessage(agentInput);

    // --- 3. Lógica de Envio (P1 + P2) ---
    if (agentOutput.response) {
      let finalReply = agentOutput.response;
      if (agentOutput.meta?.deeplink) {
        console.log(`[Webhook] Anexando deeplink: ${agentOutput.meta.deeplink}`);
        finalReply += `\n${agentOutput.meta.deeplink}`;
      }
      
      const messageChunks = splitMessage(finalReply, 1000); 
      console.log(`[Webhook] Resposta da IA dividida em ${messageChunks.length} mensagens.`);

      let lastChunk = ''; // Variável para guardar o último chunk
      for (const chunk of messageChunks) {
        await sendZapiTextMessage(senderPhone, chunk);
        
        await supabaseAdmin.from('chat_messages').insert({
          user_id: senderPhone,
          role: 'assistant',
          content: chunk 
        });
        
        lastChunk = chunk; // Salva o chunk mais recente
        await new Promise(resolve => setTimeout(resolve, 500)); 
      }
      
      // --- MUDANÇA (P3 Preview): Atualiza o preview com a ÚLTIMA resposta do bot ---
      if(lastChunk) {
        await supabaseAdmin
          .from('conversations')
          .update({ 
            last_message_at: new Date().toISOString(),
            last_message_preview: lastChunk // <-- MUDANÇA (P3 Preview)
          })
          .eq('user_id', senderPhone);
      }

    } else {
      console.warn('[Webhook] O Agente não gerou resposta de texto.');
    }
    
    res.status(200).json({ ok: true, delivered: true });

  } catch (error: any) {
    console.error('[Webhook] Erro grave ao processar webhook:', error.message);
    res.status(200).json({ ok: false, error: error.message });
  }
});

export default webhookRouter;