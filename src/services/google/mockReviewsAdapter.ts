// back/src/services/google/mockReviewsAdapter.ts

// NOVO: Definimos os tipos corretos para uma Resposta e uma Avaliação.
// A propriedade 'reply' agora pode ser um objeto 'ReviewReply' OU 'null'.
type ReviewReply = {
    text: string;
    updateTime: string;
};

type Review = {
    id: string;
    authorName: string;
    rating: number;
    text: string;
    publishTime: string;
    reply: ReviewReply | null; // AQUI ESTÁ A CORREÇÃO
};

// APLICADO: Usamos o tipo 'Review' para garantir que nosso array esteja correto.
const fakeReviewsDb: Review[] = [
    {
        id: "review1",
        authorName: "Juliana Moraes",
        rating: 5,
        text: "Simplesmente perfeito! A pousada é um charme, o café da manhã delicioso e a equipe nos tratou com muito carinho. Voltaremos no próximo ano, com certeza!",
        publishTime: "2025-10-09T10:00:00Z",
        reply: null
    },
    {
        id: "review2",
        authorName: "Ricardo Gomes",
        rating: 3,
        text: "A localização é ótima, bem perto da praia. O quarto era um pouco menor do que eu esperava pelas fotos e o chuveiro demorou um pouco para esquentar. No geral, foi uma estadia ok.",
        publishTime: "2025-10-08T15:30:00Z",
        reply: null
    },
    {
        id: "review3",
        authorName: "Fernanda Lima",
        rating: 1,
        text: "Decepcionante. O quarto tinha um cheiro forte de mofo e a limpeza deixava a desejar. Wi-fi não funcionava direito. Não recomendo.",
        publishTime: "2025-10-07T20:45:00Z",
        reply: null
    },
    {
        id: "review4",
        authorName: "Fernanda Lima",
        rating: 1,
        text: "It doesn't look like the pictures at all. the room was disgusting full off aunts and bugs sheets was dirty and stained and shower dirty.And more.Girl in the reception named Simone was so rude and didnt even offer us another room or someone to clean the room.So we wanted to cancel as soon as we got in.She said we will be charged the full value - even tho by booking canceling is 50 % value so i just canceled from booking and so she had no other option but to give us a refund of the 50 %So disgusting honestly",
        publishTime: "2025-10-07T20:45:00Z",
        reply: null
    },
    {
        id: "review5",
        authorName: "Fernanda Lima",
        rating: 1,
        text: "Moramos em Garopaba/SC e estávamos comemorando nossos 10 anos de casamento. Fui a Porto Alegre buscar minha sogra na quarta-feira anterior para ficar com nossa filha de 3 anos, e recebi um e-mail nos avisando que teria um casamento na pousada. Imediatamente ligamos e nos foi informado q nada mudaria. Apenas o acesso do restaurante estaria restrito e teria barulho até as 23h. Até aí tudo bem.Chegamos na sexta-feira e estava tudo ok. Pedimos um Moscow Mule e uma caipirinha, ambos extremamente aguados. Acho q custou 45 reias casa. Usamos jacuzzi e saímos.No sábado pela manhã o café da manhã muito fraco. Café 3 corações de baixa qualidade (lembrando q estávamos pagando mais de 2mil reais da diária fora de temporada).Fomos à praia e pedimos ao meio dia um prato chamado Surf and Turf, que custou 160 reais e veio em uma marmita de alumínio, que estava dentro de uma sacola de plástico branca, sem talheres (nos ofereceram de plástico), sem guardanapo, sem pratos. Nada!A tarde quando começaram a montar o casamento, jogaram todos os móveis que não seriam utilizados no evento na área que sobrou para os hóspedes. Área essa que, durante o casamento, foi ocupada pelos funcionários do evento. Impossibilitando a utilização dos hóspedes. Pq não só bloqueavam o acesso como nos deixaram extremamente constrangidos, uma vez que é praia e utilizamos roupa de banho para a plateia de funcionários do casamento. Bizarro!No domingo ó checkout era as 11h. Tomamos café em uma cafeteria muito bacana de um casal russo, chamada de OVO. Ali sim um café da manhã de qualidade.Na volta gostaríamos de remar de caiaque e solicitei na recepção nosso checkout às 11:30. Nos negaram, mesmo eu tendo explicado todo o ocorrido.Lamentável!",
        publishTime: "2025-10-07T20:45:00Z",
        reply: null
    },
    {
        id: "review6",
        authorName: "Fernanda Lima",
        rating: 5,
        text: "Excelente estadia, lugar lindo, quartos aconchegantes, único porém é o café da manhã que achei pouca opção, sem gluten e Lácteos não tem nada, precisa solicitar antes e mesmo assim achei super fraco.",
        publishTime: "2025-10-07T20:45:00Z",
        reply: null
    }
];


export async function getFakeReviews(): Promise<Review[]> {
    console.log('[MOCK] Buscando avaliações falsas...');
    return Promise.resolve(fakeReviewsDb);
}

export async function findFakeReviewById(reviewId: string): Promise<Review | null> {
    const review = fakeReviewsDb.find(r => r.id === reviewId);
    return Promise.resolve(review || null);
}

export async function postFakeReply(reviewId: string, replyText: string) {
    console.log(`[MOCK] Postando resposta para a avaliação ${reviewId}...`);
    const review = fakeReviewsDb.find(r => r.id === reviewId);
    if (review) {
        // Agora esta atribuição é válida, pois o tipo de 'reply' permite um objeto.
        review.reply = {
            text: replyText,
            updateTime: new Date().toISOString()
        };
        console.log(`[MOCK] Resposta salva para a avaliação de ${review.authorName}.`);
        return Promise.resolve({ ok: true, updatedReview: review });
    }
    return Promise.resolve({ ok: false, error: "Avaliação não encontrada" });
}