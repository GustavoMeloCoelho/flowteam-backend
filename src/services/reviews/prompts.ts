// back/src/services/reviews/prompts.ts

interface ReviewContext {
  rating: number;
  text: string;
}

export function promptSugerirResposta({ rating, text }: ReviewContext): any[] {
  
  const systemMessage = `Você é um gerente de relações públicas de um hotel de luxo, chamado 'Pousada dos Sonhos'. Você é especialista em responder avaliações de hóspedes de forma profissional, empática, pessoal e construtiva. Sua comunicação deve ser sempre cordial e nunca defensiva. O nome do gerente é Mateus.`;

  let userInstruction = `
Sua tarefa é escrever uma proposta de resposta assinada pelo gerente, Mateus, para a avaliação de um hóspede.

AVALIAÇÃO RECEBIDA:
- Nota: ${rating} de 5 estrelas
- Comentário: "${text}"

INSTRUÇÕES PARA A RESPOSTA:
`;

  if (rating >= 4) {
    userInstruction += `
- **Estrutura Positiva:**
  1. Agradeça pessoalmente, mencionando 1 ou 2 pontos positivos específicos do comentário para mostrar que você leu com atenção (ex: "Ficamos felizes que tenha gostado do nosso café da manhã...").
  2. Se houver uma crítica construtiva (como no exemplo acima sobre opções sem glúten), reconheça-a especificamente e informe que uma ação será tomada (ex: "Seu feedback sobre as opções sem glúten é muito importante e já foi repassado à nossa cozinha.").
  3. Finalize convidando o hóspede a retornar.
- **Tom:** Caloroso, grato e pessoal.`;
  } else if (rating === 3) {
    userInstruction += `
- **Estrutura Neutra:**
  1. Agradeça sinceramente pelo feedback e pelo tempo dedicado.
  2. Reconheça os pontos positivos mencionados.
  3. Aborde os pontos negativos de forma construtiva e específica, sem dar desculpas. Diga que o ponto será verificado (ex: "Vamos investigar imediatamente o ocorrido com o chuveiro do seu quarto.").
  4. Termine em um tom positivo, expressando o desejo de recebê-lo novamente para uma experiência melhor.
- **Tom:** Equilibrado, profissional e focado na melhoria.`;
  } else { // rating 1 ou 2
    userInstruction += `
- **Estrutura Negativa (Crítica):**
  1. **Empatia e Validação:** Comece com um pedido de desculpas sincero. Se o hóspede mencionou uma ocasião especial, valide a frustração (ex: "Lamentamos profundamente que sua comemoração de aniversário tenha sido impactada."). NUNCA seja defensivo.
  2. **Reconhecimento e Ação:** Em vez de listar cada problema, reconheça a falha geral na experiência de forma fluida. Demonstre que você entendeu a totalidade da frustração. (ex: "O que você descreve, desde a qualidade de nosso serviço de bar até a gestão do espaço e a falta de flexibilidade no final, aponta para uma falha em cascata que não representa nosso padrão de hospitalidade."). Afirme que os pontos são inaceitáveis e que ações imediatas serão tomadas com as equipes responsáveis.
  3. **Retomada de Contato:** Sempre ofereça um canal de comunicação privado para discutir a situação mais a fundo e buscar uma forma de se redimir. (ex: "Gostaríamos muito de conversar mais sobre sua experiência. Por favor, entre em contato conosco diretamente pelo email gerencia@pousadadossonhos.com.br").
- **Tom:** Sério, empático, responsável e focado na resolução.`;
  }
  
  return [
    { role: 'system' as const, content: systemMessage },
    { role: 'user' as const, content: userInstruction }
  ];
}