// back/src/services/concierge/prompts.ts

function getSystemMessage(personality?: string): string {
  // ... (função getSystemMessage permanece a mesma) ...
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

function formatCatalog(catalog: any[] = []): string {
  if (!catalog || catalog.length === 0) return 'Nenhum item cadastrado no catálogo.';
  // Formata com Markdown
  return catalog.map(item => {
    const name = `**${item.name}**`; // Negrito no nome
    const details = `(Grupo: ${item.group}/${item.subgroup})`;
    const address = item.address ? `Endereço: ${item.address}.` : '';
    const tags = item.tags?.length ? `Tags: ${item.tags.join(', ')}.` : '';
    const notes = item.notes ? `Nota do Hotel: ${item.notes}` : '';
    // Formata o link como Markdown
    const link = item.linkIndicado ? `[Ver Mais](${item.linkIndicado})` : ''; 
    return `* ${name} ${details} ${address} ${tags} ${notes} ${link}`; // Usa * para lista
  }).join('\n');
}

export function promptPrincipalConcierge(userInput: string, config: any) {
  const { hotel = {}, tone = {}, catalog = [] } = config;
  
  const systemMessage = getSystemMessage(tone.personality);

  const objective = tone.businessObjective === 'upsell'
    ? 'Seu objetivo secundário é promover ativamente serviços do próprio hotel (como spa, restaurante interno) ou parceiros comerciais que estejam no catálogo, quando for relevante.'
    : 'Seu objetivo é sempre focar na melhor recomendação para o hóspede, mesmo que não seja um parceiro comercial ou serviço do hotel.';

  const userPrompt = `
CONTEXTO SOBRE O HOTEL E A REGIÃO:
- Nome do Hotel: ${hotel.name || 'Não informado'}
- Descrição da Região: ${hotel.aboutRegion || 'Não informada.'}
- Objetivo de Negócio: ${objective}

BASE DE CONHECIMENTO (CATÁLOGO DE RECOMENDAÇÕES):
${formatCatalog(catalog)}

REGRAS DE RESPOSTA:
1.  Use a sua personalidade designada e FORMATE sua resposta usando Markdown (negrito **Texto**, listas com *, links [Texto](URL)).
2.  Baseie-se PRIMEIRO na BASE DE CONHECIMENTO.
3.  Leve em consideração o OBJETIVO DE NEGÓCIO.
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