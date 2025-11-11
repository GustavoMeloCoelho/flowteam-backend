// back/src/agents/AgentService.ts
import { IAgent } from './IAgent';

// (Em breve, vamos importar nossas classes de agente aqui)
import { AttendanceAgent } from './impl/AttendanceAgent';
import { ConciergeAgent } from './impl/ConciergeAgent';

class AgentService {
  /**
   * Um 'Map' que armazena as instâncias de todos os nossos agentes de chat.
   * A chave (string) é o 'agentId' (ex: "atendimento", "concierge").
   * O valor (IAgent) é a classe do agente.
   */
  private agents: Map<string, IAgent>;

  constructor() {
    this.agents = new Map();

    // -- PASSO FUTURO: Registrar nossos agentes --
    // (Vamos descomentar e adicionar isso nos próximos passos)
    console.log('[AgentService] Registrando agentes de chat...');
    this.agents.set('atendimento', new AttendanceAgent());
    this.agents.set('concierge', new ConciergeAgent());
    console.log(`[AgentService] ${this.agents.size} agentes registrados.`);
  }

  /**
   * Encontra e retorna um agente de chat com base no seu ID.
   */
  public getAgent(agentId: string): IAgent | undefined {
    return this.agents.get(agentId);
  }
}

/**
 * Exportamos uma única instância (Singleton) do nosso serviço
 * para ser usada em toda a aplicação.
 */
export const agentService = new AgentService();