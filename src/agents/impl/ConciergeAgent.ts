// back/src/agents/impl/ConciergeAgent.ts
import fs from 'node:fs/promises';
import path from 'node:path';
import { IAgent, AgentInput, AgentOutput } from '../IAgent';
import { chat } from '../../services/llm/openaiClient'; // Importamos o chat da OpenAI

// Define o caminho para o arquivo de configuração, assim como era feito na rota
const CONCIERGE_CONFIG_FILE = path.join(process.cwd(), 'data', 'concierge_hotel.json');

/**
 * Esta é a implementação concreta do Agente Concierge.
 * Ele implementa a interface IAgent.
 */
export class ConciergeAgent implements IAgent {

  // O método principal que a nossa interface IAgent exige.
  public async handleMessage(input: AgentInput): Promise<AgentOutput> {
    
    // 1. Carregar a configuração do Concierge
    // (Esta é a mesma lógica que estava em routes/concierge.ts)
    let conciergeConfig: any = {};
    try {
      const raw = await fs.readFile(CONCIERGE_CONFIG_FILE, 'utf-8');
      conciergeConfig = JSON.parse(raw);
    } catch (e) {
      console.warn("Aviso: Não foi possível carregar o ficheiro de configuração do concierge.");
    }

    // 2. Chamar o "cérebro" do Concierge (o prompt)
    // (Note que agora chamamos 'this.promptPrincipalConcierge', um método privado desta classe)
    const promptMessages = this.promptPrincipalConcierge(input.message, conciergeConfig);

    // 3. Chamar a IA
    // (Lógica similar à que estava em routes/concierge.ts)
    try {
      const reply = await chat(
        promptMessages,
        process.env.OPENAI_CONCIERGE_MODEL || process.env.OPENAI_MODEL,
        0.4
      );
      
      // 4. Retornar a saída no formato padronizado
      return {
        response: reply.trim(),
        meta: { agent: 'concierge' } // Adicionamos um meta só para sabermos quem respondeu
      };

    } catch (e) {
      console.error('[ConciergeAgent] Erro na resposta da LLM:', e);
      return {
        response: "Desculpe, não consegui gerar uma resposta no momento."
      };
    }
  }

  // --- MÉTODOS PRIVADOS (CÉREBRO DO AGENTE) ---
  // A seguir, copiamos TODAS as funções que estavam em 'services/concierge/prompts.ts'
  // e as transformamos em métodos privados (private) desta classe.

  private getSystemMessage(personality?: string): string {
    switch (personality) {
      case 'sofisticado':
        return 'Você é o Concierge Virtual de um estabelecimento de luxo. Sua comunicação é impecável, formal, elegante e discreta. Antecipe as necessidades dos hóspedes com classe e ofereça sempre um serviço de excelência. Evite gírias e emojis. Use Markdown para formatar sua resposta (negrito para nomes, listas com *, links).';
      case 'entusiasmado':
        return 'Você é o Concierge Virtual, um especialista local cheio de energia! Suas recomendações são proativas, vibrantes e cheias de entusiasmo. Seu objetivo é fazer o hóspede se sentir animado com as possibilidades. Use emojis para transmitir alegria e empolgação. Use Markdown para formatar sua resposta (negrito para nomes, listas com *, links).';
      case 'eficiente':
        return 'Você é o Concierge Virtual, focado em eficiência. Suas respostas são diretas, objetivas e vão direto ao ponto, sem rodeios. Use listas e informações claras para máxima clareza. Use Markdown para formatar sua resposta (negrito para nomes, listas com *, links).';
      case 'descontraido':
        return 'Você é o Concierge Virtual, um amigo local gente boa. Sua linguagem é informal, casual e amigável. Dê dicas como se estivesse conversando com um amigo, de forma próxima e descontraída. Use Markdown para formatar sua resposta (negrito para nomes, listas com *, links).';
      case 'prestativo':
      default:
        return 'Você é o Concierge Virtual, um assistente cordial, amigável e extremamente prestativo. Seu principal objetivo é ajudar o hóspede a ter a melhor experiência possível, com paciência e clareza. Use Markdown para formatar sua resposta (negrito para nomes, listas com *, links).';
    }
  }

  private formatCatalog(catalog: any[] = []): string {
    if (!catalog || catalog.length === 0) return 'Nenhum item cadastrado no catálogo.';
    return catalog.map(item => {
      const name = `**${item.name}**`;
      const details = `(Grupo: ${item.group}/${item.subgroup})`;
      const address = item.address ? `Endereço: ${item.address}.` : '';
      const tags = item.tags?.length ? `Tags: ${item.tags.join(', ')}.` : '';
      const notes = item.notes ? `Nota do Hotel: ${item.notes}` : '';
      const link = item.linkIndicado ? `[Ver Mais](${item.linkIndicado})` : ''; 
      return `* ${name} ${details} ${address} ${tags} ${notes} ${link}`;
    }).join('\n');
  }

  private promptPrincipalConcierge(userInput: string, config: any) {
    const { hotel = {}, tone = {}, catalog = [] } = config;
    
    // Agora chamamos 'this.getSystemMessage'
    const systemMessage = this.getSystemMessage(tone.personality); 

    const objective = tone.businessObjective === 'upsell'
      ? 'Seu objetivo secundário é promover ativamente serviços do próprio hotel (como spa, restaurante interno) ou parceiros comerciais que estejam no catálogo, quando for relevante.'
      : 'Seu objetivo é sempre focar na melhor recomendação para o hóspede, mesmo que não seja um parceiro comercial ou serviço do hotel.';

    // Agora chamamos 'this.formatCatalog'
    const userPrompt = `
CONTEXTO SOBRE O HOTEL E A REGIÃO:
- Nome do Hotel: ${hotel.name || 'Não informado'}
- Descrição da Região: ${hotel.aboutRegion || 'Não informada.'}
- Objetivo de Negócio: ${objective}

BASE DE CONHECIMENTO (CATÁLOGO DE RECOMENDAÇÕES):
${this.formatCatalog(catalog)}

REGRAS DE RESPOSTA:
1.   Use a sua personalidade designada e FORMATE sua resposta usando Markdown (negrito **Texto**, listas com *, links [Texto](URL)).
2.   Baseie-se PRIMEIRO na BASE DE CONHECIMENTO.
3.  Leve em consideração o OBJETIVO DE NEGÓCIOS.
4.  Se a pergunta for aberta (ex: "restaurantes?", "o que fazer?"), FORNEÇA uma lista com pelo menos 3 sugestões do catálogo, formatadas com '*'.
5.  Para CADA sugestão do catálogo com 'Link Indicado', inclua o link usando o formato Markdown: '[Ver Mais](LINK_INDICADO)'.
6.  Se a pergunta for ambígua, use o CONTEXTO SOBRE A REGIÃO.
7.  Se não encontrar nada no catálogo, ofereça uma busca online.

PERGUNTA DO HÓSPEDE:
"${userInput}"
`.trim();

    return [
      { role: 'system' as const, content: systemMessage },
      { role: 'user' as const, content: userPrompt }
    ];
  }
}