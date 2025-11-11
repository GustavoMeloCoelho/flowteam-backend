// back/src/server/routes/inbox.ts
import { Router } from 'express';
import { supabaseAdmin } from '../../lib/supabaseClient.js'; 

// --- MUDANÇA: Importamos o zapiService ---
import { sendZapiTextMessage } from '../../services/zapiService.js';

const inboxRoutes = Router();

/**
 * @route   GET /api/v1/inbox/stats
 * @desc    Busca os KPIs (gráficos) para o topo do dashboard.
 */
inboxRoutes.get('/stats', async (req, res) => {
  console.log('[API GET /stats] Buscando estatísticas do Inbox...');
  try {
    const [botRes, humanRes] = await Promise.all([
      supabaseAdmin.from('conversations').select('id', { count: 'exact', head: true }).eq('status', 'bot'),
      supabaseAdmin.from('conversations').select('id', { count: 'exact', head: true }).eq('status', 'human')
    ]);

    if (botRes.error) throw botRes.error;
    if (humanRes.error) throw humanRes.error;

    const botCount = botRes.count || 0;
    const humanCount = humanRes.count || 0;

    const stats = {
      bot: botCount,
      human: humanCount,
      total: botCount + humanCount
    };

    res.json({ ok: true, stats });

  } catch (error: any) {
    console.error('[API GET /stats] Erro:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * @route   GET /api/v1/inbox/conversations
 * @desc    Busca a lista de conversas para as "filas" (ex: ?status=bot)
 */
inboxRoutes.get('/conversations', async (req, res) => {
  try {
    const status = req.query.status === 'human' ? 'human' : 'bot';
    console.log(`[API GET /conversations] Buscando fila: ${status}`);

    const { data, error } = await supabaseAdmin
      .from('conversations')
      .select('*') 
      .eq('status', status)
      .order('last_message_at', { ascending: false }); 

    if (error) {
      throw error;
    }
    res.json({ ok: true, conversations: data });

  } catch (error: any) {
    console.error('[API GET /conversations] Erro:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

// --- MUDANÇA: 3 NOVAS ROTAS ADICIONADAS ABAIXO ---

/**
 * @route   GET /api/v1/inbox/messages/:userId
 * @desc    Busca o histórico completo de um chat específico.
 */
inboxRoutes.get('/messages/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    console.log(`[API GET /messages] Buscando histórico para ${userId}`);

    const { data, error } = await supabaseAdmin
      .from('chat_messages')
      .select('*') // Pega tudo (id, created_at, role, content)
      .eq('user_id', userId)
      .order('created_at', { ascending: true }); // Em ordem cronológica

    if (error) {
      throw error;
    }
    res.json({ ok: true, messages: data });

  } catch (error: any) {
    console.error('[API GET /messages] Erro:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * @route   POST /api/v1/inbox/conversation/:userId/status
 * @desc    Muda o status de uma conversa (takeover).
 */
inboxRoutes.post('/conversation/:userId/status', async (req, res) => {
  try {
    const { userId } = req.params;
    const { status } = req.body; // Deve ser 'bot' ou 'human'

    if (status !== 'bot' && status !== 'human') {
      return res.status(400).json({ ok: false, error: "Status inválido. Use 'bot' ou 'human'." });
    }

    console.log(`[API POST /status] Mudando status de ${userId} para ${status}`);

    const { data, error } = await supabaseAdmin
      .from('conversations')
      .update({ status: status })
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      throw error;
    }
    res.json({ ok: true, conversation: data });

  } catch (error: any) {
    console.error('[API POST /status] Erro:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * @route   POST /api/v1/inbox/conversation/:userId/reply
 * @desc    Envia uma resposta como HUMANO (takeover).
 */
inboxRoutes.post('/conversation/:userId/reply', async (req, res) => {
  try {
    const { userId } = req.params;
    const { messageText } = req.body;

    if (!messageText) {
      return res.status(400).json({ ok: false, error: "messageText está vazio." });
    }

    console.log(`[API POST /reply] Hoteleiro enviando "${messageText}" para ${userId}`);

    // 1. Envia a mensagem humana para o WhatsApp
    await sendZapiTextMessage(userId, messageText);

    // 2. Salva a mensagem humana no histórico do chat
    // (Usamos 'assistant' como 'role' para que apareça do lado direito do chat,
    // mas poderíamos criar um role 'human' se quiséssemos diferenciar)
    await supabaseAdmin.from('chat_messages').insert({
      user_id: userId,
      role: 'assistant', // <- O hoteleiro "assume" o papel do assistente
      content: messageText
    });
    
    // 3. Atualiza o 'last_message_at' da conversa
    await supabaseAdmin
      .from('conversations')
      .update({ last_message_at: new Date().toISOString() })
      .eq('user_id', userId);

    res.json({ ok: true, message: 'Resposta humana enviada.' });

  } catch (error: any) {
    console.error('[API POST /reply] Erro:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});


export default inboxRoutes;