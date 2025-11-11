// back/src/services/zapiService.ts
import axios from 'axios';

// 1. Pega os TRÊS valores do seu arquivo .env
const INSTANCE_ID = process.env.ZAPI_INSTANCE_ID;
const INSTANCE_TOKEN = process.env.ZAPI_INSTANCE_TOKEN; 
const CLIENT_TOKEN = process.env.ZAPI_CLIENT_TOKEN;

// --- A MUDANÇA ESTÁ AQUI ---
// Corrigindo a URL de volta para a original (sem o '-g')
const ZAPI_URL = 'https://api.z-api.io/instances';

if (!INSTANCE_ID || !INSTANCE_TOKEN || !CLIENT_TOKEN) {
  console.warn('!!! AVISO: Credenciais da Z-API incompletas no .env.');
}

export async function sendZapiTextMessage(phone: string, message: string) {
  if (!INSTANCE_ID || !INSTANCE_TOKEN || !CLIENT_TOKEN) {
    console.error('[zapiService] Não é possível enviar. Credenciais faltando.');
    return;
  }
  
  // O resto do código está 100% CORRETO e usa as 3 variáveis
  const url = `${ZAPI_URL}/${INSTANCE_ID}/token/${INSTANCE_TOKEN}/send-text`;
  const formattedPhone = phone.replace(/\D/g, ''); 

  try {
    console.log(`[zapiService] Enviando resposta para ${formattedPhone} via ${url}`);
    console.log(`[zapiService] CONTEÚDO DA MENSAGEM: "${message}"`);

    const response = await axios.post(
      url, 
      {
        phone: formattedPhone, 
        message: message,
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Client-Token': CLIENT_TOKEN 
        }
      }
    );

    console.log('[zapiService] HTTP Status da Z-API:', response.status);
    console.log('[zapiService] Response data da Z-API:', JSON.stringify(response.data, null, 2));

    if (response.data && (response.data.error || response.data.status === 'error')) {
      console.error('[zapiService] A Z-API RETORNOU UM ERRO LÓGICO:', response.data);
      return;
    }

    console.log('[zapiService] Resposta enviada (aparentemente) com sucesso.');
    
  } catch (error: any) {
    console.error(`[zapiService] Erro CATASTRÓFICO ao enviar para ${formattedPhone}:`);
    if (error.response) {
      console.error('HTTP Status:', error.response.status);
      console.error('Body:', JSON.stringify(error.response.data, null, 2));
    } else {
      console.error(error.message);
    }
  }
}