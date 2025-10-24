// back/src/services/assist/prompts.ts
import { toBRL } from '../../lib/format.js';

// Helper to pluralize "noite"
function pluralNoites(n: number): string {
  return n === 1 ? '1 noite' : `${n} noites`;
}

/**
 * PIVÔ ESTRATÉGICA: Prompt simplificado que apenas confirma a disponibilidade.
 */
export function promptRedacaoDisponivel(ctx: {
  checkin: string; checkout: string; nNoites: number;
}) {
  const noites = pluralNoites(ctx.nNoites);

  return [
    {
      role: 'system' as const,
      content:
        'Você é o Atendente Virtual do hotel. PT-BR, tom cordial e objetivo. ' +
        'Não invente números ou políticas. NÃO use markdown, links, ou emojis.'
    },
    {
      role: 'user' as const,
      content:
`CONTEXTO:
Período: ${ctx.checkin} a ${ctx.checkout} (${noites})

INSTRUÇÕES (estritas):
1) Escreva uma mensagem curta (2-3 linhas) confirmando que TEMOS disponibilidade para o período informado.
2) NÃO mencione hóspedes, nomes de quartos, preços ou qualquer detalhe.
3) Convide o cliente a clicar no link para ver as opções e finalizar a reserva.
4) Termine com a frase EXATA: "Valores e disponibilidade sujeitos a alteração."`
    }
  ];
}


/**
 * NOVO: promptExtracaoDados reescrito para usar histórico de conversa
 */
export function promptExtracaoDados(
  chatHistory: { role: 'user' | 'assistant', content: string }[],
  currentDateBra?: string,
  politicas?: any[]
) {
  const sys = 'Sua função é extrair dados de uma conversa para preencher um formulário JSON. Responda APENAS com o JSON válido.';

  // Formata o histórico para o prompt
  const historyText = chatHistory
    .map(m => `${m.role === 'user' ? 'CLIENTE' : 'ATENDENTE'}: ${m.content}`)
    .join('\n');

  const politicasText = (politicas || [])
    .map(p => `- Tópico: ${p.topico}, Conteúdo: ${p.conteudo}`)
    .join('\n');

  const user = `
CONTEXTO DA POUSADA:
- Data Atual (America/Sao_Paulo) = ${currentDateBra}
- Políticas do Hotel: ${politicasText || 'Nenhuma.'}

REGRAS DE EXTRAÇÃO:
1.  Analise TODA a CONVERSA ATÉ AGORA para extrair os dados.
2.  Se alguma informação essencial (check-in, check-out, adultos) ainda estiver faltando, defina "askClarify": true e formule uma pergunta CLARA e OBJETIVA em "clarifyQuestion".
3.  REGRA DE DATA: As datas DEVEM ter um ano de 4 dígitos. Se o cliente fornecer um dia/mês sem o ano, sua pergunta de clarificação DEVE ser sobre o ano.
4.  REGRA DE CRIANÇAS: IGNORE completamente qualquer menção a crianças.
5.  INTENÇÃO: Use "ORCAMENTO" se a conversa for sobre reservas. Use "FAQ" se for sobre políticas do hotel.

CONVERSA ATÉ AGORA:
"""
${historyText}
"""

SAÍDA JSON (com base em TODA a conversa):
{
  "intent": "ORCAMENTO",
  "checkin": "DD/MM/AAAA|null",
  "checkout": "DD/MM/AAAA|null",
  "adults": 0,
  "askClarify": false,
  "clarifyQuestion": null
}`.trim();

  return [
    { role: 'system' as const, content: sys },
    { role: 'user' as const, content: user }
  ];
}

export function promptRespostaFAQ(pergunta: string, politicas: any[]) {
  const politicasText = (politicas || [])
    .map(p => `- Tópico: ${p.topico}, Conteúdo: ${p.conteudo}`)
    .join('\n');

  return [
    {
      role: 'system' as const,
      content: 'Você é o Atendente Virtual do hotel. Responda de forma cordial, objetiva e em PT-BR, usando apenas a base de conhecimento fornecida. Não invente informações.'
    },
    {
      role: 'user' as const,
      content: `
BASE DE CONHECIMENTO:
${politicasText}

PERGUNTA DO HÓSPEDE: "${pergunta}"

Com base estritamente na BASE DE CONHECIMENTO, formule uma resposta clara e concisa para a pergunta do hóspede.`
    }
  ]
}

export function promptRedacaoSemDisponibilidade(ctx: {
  checkin: string; checkout: string;
  sugestoes: { name: string; nextAvailabilityDate: string }[];
}) {
  const sug = ctx.sugestoes.length
    ? ctx.sugestoes.slice(0, 3).map(s => `• ${s.name}: a partir de ${s.nextAvailabilityDate}`).join('\n')
    : '';
  return [
    {
      role: 'system' as const,
      content: 'Você é o Atendente Virtual. PT-BR, breve e cordial. Não use markdown ou links.'
    },
    {
      role: 'user' as const,
      content:
`CONTEXTO:
Sem disponibilidade para ${ctx.checkin} a ${ctx.checkout}.
${sug ? `Sugestões do motor:\n${sug}` : ''}

INSTRUÇÕES:
1) Informe objetivamente que não há vagas para o período.
2) Se houver sugestões, inclua-as. Se não, sugira tentar outras datas.
3) Termine com a frase EXATA: "Você pode verificar outras datas diretamente no nosso site."`
    }
  ];
}

export function promptPerguntaClarificacao(faltando: string) {
  return [
    {
      role: 'system' as const,
      content: 'Você é o Atendente Virtual. Gere UMA única pergunta objetiva quando faltar um dado essencial. PT-BR, sem markdown.'
    },
    {
      role: 'user' as const,
      content:
`Faltou: ${faltando}.
Regras:
- Se for sobre DATAS, peça o formato completo (DD/MM/AAAA).
- Se for sobre ADULTOS, peça o NÚMERO de adultos.
- Seja direto e cordial.`
    }
  ];
}