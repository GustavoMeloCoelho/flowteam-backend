// back/src/server/routes/debug.ts
import { Router } from 'express';
import { sendZapiTextMessage } from '../../services/zapiService';

const debugRouter = Router();

debugRouter.get('/test-whatsapp', async (req, res) => {
  try {
    // 1. Configure o número de destino aqui (o seu número pessoal ou o da sua esposa)
    // APENAS DÍGITOS (ex: 554891712822)
    const TEST_PHONE_NUMBER = '5548996613849'; // <-- Seu número está aqui
    
    const TEST_MESSAGE = `Mensagem de TESTE enviada às ${new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`;

    // 2. Esta é a trava de segurança. Ela verifica se o número ACIMA
    //    ainda é a string original de placeholder.
    if (TEST_PHONE_NUMBER === 'COLOQUE_O_NUMERO_DA_SUA_ESPOSA_AQUI') {
      // Se for, retorna o erro (como fez antes)
      return res.status(400).json({ ok: false, error: 'Configure o TEST_PHONE_NUMBER no código da rota /debug/test-whatsapp' });
    }

    // 3. Se o número foi alterado, o IF acima será falso, e o código continua
    console.log(`[Debug] Forçando envio de teste para ${TEST_PHONE_NUMBER}`);
    await sendZapiTextMessage(TEST_PHONE_NUMBER, TEST_MESSAGE);

    res.json({ ok: true, message: 'Teste enviado. Verifique o console do backend.' });

  } catch (err: any) {
    console.error('[Debug] Erro na rota de teste:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

export default debugRouter;