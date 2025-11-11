// back/src/agents/IAgent.ts

/**
 * Define a estrutura de entrada padronizada para qualquer agente de chat.
 */
export interface AgentInput {
  message: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  // IDs de contexto para sabermos quem está perguntando
  userId: string; 
  hotelId: string;
  // Outros metadados que podemos adicionar no futuro
  // ex: personality, preferences...
}

/**
 * Define a estrutura de saída padronizada.
 */
export interface AgentOutput {
  response: string;
  // 'meta' pode ser usado para retornar dados extras, como o deeplink
  meta?: Record<string, any>; 
}

/**
 * A Interface (O Contrato).
 * Todo Agente de Chat (Atendimento, Concierge, etc.) DEVE implementar esta interface.
 */
export interface IAgent {
  /**
   * Processa a entrada do usuário e retorna a resposta do agente.
   */
  handleMessage(input: AgentInput): Promise<AgentOutput>;
}