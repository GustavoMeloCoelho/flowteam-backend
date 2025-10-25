// back/src/agents/impl/AttendanceAgent.ts
import { Router } from 'express';
import { z } from 'zod';
import fs from 'node:fs/promises';
import path from 'node:path';
import { IAgent, AgentInput, AgentOutput } from '../IAgent';
import { chat } from '../../services/llm/openaiClient';
import { getAvailability, buildDeepLink } from '../../services/hbook/adapter';
import { diffNights } from '../../lib/format'; // Importamos a função de data

// --- Constantes e Schemas (Copiados de routes/assist.ts) ---
const POLITICAS_FILE = path.join(process.cwd(), 'data', 'politicas_hotel.json');

const ExtractionSchema = z.object({
  intent: z.enum(['FAQ', 'ORCAMENTO', 'CONCIERGE', 'OUTROS']),
  checkin: z.string().nullable(),
  checkout: z.string().nullable(),
  adults: z.number().int().nonnegative().default(0),
  askClarify: z.boolean().default(false),
  clarifyQuestion: z.string().nullable().optional().default(null as any),
});
type Extraction = z.infer<typeof ExtractionSchema>;

const hasFullYear = (s?: string | null) => !!s && /^\d{2}\/\d{2}\/\d{4}$/.test(s);

// --- Início da Classe do Agente ---
export class AttendanceAgent implements IAgent {
  
  // O método principal que a nossa interface IAgent exige.
  public async handleMessage(input: AgentInput): Promise<AgentOutput> {
    
    // 1. Montar o histórico completo (o que a API /assist/reply esperava)
    const fullHistory = [
      ...input.history,
      { role: 'user' as const, content: input.message }
    ];
    const lastUserMessage = input.message;

    // 2. Gerar a data atual (lógica que estava em api.ts no frontend)
    const currentDateBra = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

    // 3. Carregar Políticas (lógica de routes/assist.ts)
    let politicasHotel = [];
    try {
      const raw = await fs.readFile(POLITICAS_FILE, 'utf-8');
      politicasHotel = JSON.parse(raw);
    } catch (e) { 
      console.warn("Aviso: Não foi possível carregar o ficheiro de políticas do hotel.");
    }

    // 4. Extração da LLM (lógica de routes/assist.ts)
    let extraction: Extraction;
    try {
      const extractionRaw = await chat(
        this.promptExtracaoDados(fullHistory, currentDateBra, politicasHotel), // Chama o método privado
        process.env.OPENAI_MODEL, 0.1
      );
      const cleaned = extractionRaw.trim().replace(/```json|```/g, '');
      extraction = ExtractionSchema.parse(JSON.parse(cleaned));
    } catch (e) {
      console.error('[AttendanceAgent] Erro na extração da LLM:', e);
      return { response: 'Desculpe, tive um problema ao processar sua solicitação de extração.' };
    }

    // 5. Roteamento de Intenção (lógica de routes/assist.ts)
    if (extraction.intent === 'FAQ') {
      const reply = await chat(this.promptRespostaFAQ(lastUserMessage, politicasHotel), process.env.OPENAI_MODEL);
      return { response: reply, meta: { agent: 'atendimento', kind: 'non_budget' } };
    }
    if (extraction.intent !== 'ORCAMENTO') {
      const reply = 'Desculpe, não entendi como posso ajudar com isso. Posso ajudar com pedidos de orçamento ou dúvidas sobre o hotel.';
      return { response: reply, meta: { agent: 'atendimento', kind: 'non_budget' } };
    }

    // 6. Roteamento de Clarificação (lógica de routes/assist.ts)
    if (extraction.askClarify) {
      const reply = await chat(
        this.promptPerguntaClarificacao(extraction.clarifyQuestion || 'Pode me dar mais detalhes?'),
        process.env.OPENAI_MODEL
      );
      return { response: reply, meta: { agent: 'atendimento', kind: 'clarify' } };
    }
    
    // 7. Validação de Dados (lógica de routes/assist.ts)
    const { checkin, checkout, adults } = extraction;
    if (!hasFullYear(checkin) || !hasFullYear(checkout) || adults < 1) {
      let question = 'Pode confirmar as datas (DD/MM/AAAA) e o número de adultos?';
      if (!hasFullYear(checkin) || !hasFullYear(checkout)) question = 'Por favor, informe as datas de check-in e check-out completas (DD/MM/AAAA).';
      else if (adults < 1) question = 'Para quantas pessoas adultas seria a reserva?';
      
      const reply = await chat(this.promptPerguntaClarificacao(question), process.env.OPENAI_MODEL);
      return { response: reply, meta: { agent: 'atendimento', kind: 'clarify' } };
    }
    
    // 8. Validação de Período (lógica de routes/assist.ts)
    const nNoites = diffNights(checkin!, checkout!);
    if (!Number.isFinite(nNoites) || nNoites <= 0) {
        const reply = await chat(this.promptPerguntaClarificacao('Período inválido. Pode confirmar as datas?'), process.env.OPENAI_MODEL);
        return { response: reply, meta: { agent: 'atendimento', kind: 'clarify' } };
    }

    // 9. Lógica de Consulta HBook (lógica de routes/assist.ts)
    try {
      const availability = await getAvailability({ checkin: checkin!, checkout: checkout!, adults, children: 0, childrenAges: [] });
      const deeplink = buildDeepLink({ checkin: checkin!, checkout: checkout!, adults });
      const ofertaveis = (availability.rooms || []).filter((r: any) => r.available || r.Availability > 0);
        
      if (ofertaveis.length > 0) {
        const reply = await chat(
          this.promptRedacaoDisponivel({ checkin: checkin!, checkout: checkout!, nNoites }),
          process.env.OPENAI_MODEL, 0.3
        );
        // Retornamos o deeplink no 'meta' para o frontend usar
        return { response: reply.trim(), meta: { agent: 'atendimento', kind: 'available', deeplink } };
      } else {
        const reply = await chat(this.promptRedacaoSemDisponibilidade({ checkin: checkin!, checkout: checkout!, sugestoes: availability.suggestions }), process.env.OPENAI_MODEL, 0.3);
        return { response: reply.trim(), meta: { agent: 'atendimento', kind: 'unavailable', deeplink } };
      }

    } catch (e: any) {
      console.error('[AttendanceAgent] Erro na consulta HBOOK', e);
      const deeplink = buildDeepLink({ checkin: checkin!, checkout: checkout!, adults });
      const apology = `Tivemos uma instabilidade ao consultar as vagas. Você pode tentar diretamente no nosso site.`;
      // Retornamos o erro e o deeplink
      return { response: apology, meta: { agent: 'atendimento', kind: 'engine_error', deeplink, error: String(e?.message || e) } };
    }
  }


  // --- MÉTODOS PRIVADOS (CÉREBRO DO AGENTE) ---
  // A seguir, copiamos TODAS as funções que estavam em 'services/assist/prompts.ts'
  // e as transformamos em métodos privados (private) desta classe.

  private pluralNoites(n: number): string {
    return n === 1 ? '1 noite' : `${n} noites`;
  }
  
  private promptRedacaoDisponivel(ctx: {
    checkin: string; checkout: string; nNoites: number;
  }) {
    const noites = this.pluralNoites(ctx.nNoites); // Usa this.pluralNoites
  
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

  private promptExtracaoDados(
    chatHistory: { role: 'user' | 'assistant', content: string }[],
    currentDateBra?: string,
    politicas?: any[]
  ) {
    const sys = 'Sua função é extrair dados de uma conversa para preencher um formulário JSON. Responda APENAS com o JSON válido.';
  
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
  
  private promptRespostaFAQ(pergunta: string, politicas: any[]) {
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
  
  private promptRedacaoSemDisponibilidade(ctx: {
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
  
  private promptPerguntaClarificacao(faltando: string) {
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
}