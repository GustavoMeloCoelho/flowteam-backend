// back/src/services/KnowledgeService.ts

import { supabaseAdmin } from '../lib/supabaseClient.js';
import { v4 as uuidv4 } from 'uuid';
import { Buffer } from 'buffer';
import { createRequire } from 'node:module';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { createEmbedding } from './llm/openaiClient.js';

// --- MUDANÇA: NOVAS IMPORTAÇÕES ---
import mammoth from 'mammoth'; // Para ler .docx
import * as xlsx from 'xlsx'; // Para ler .xlsx

// --- 2. CRIAMOS A NOSSA PRÓPRIA FUNÇÃO 'require' LOCAL ---
const require = createRequire(import.meta.url);

const BUCKET_NAME = process.env.SUPABASE_BUCKET_NAME || 'knowledge-files';

// Configuração do "Quebrador de Texto" (sem mudanças)
const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1000,
  chunkOverlap: 200,
});

class KnowledgeService {
  /**
   * Lista todos os arquivos de um determinado "space". (Sem mudanças)
   */
  public async listFiles(space: 'atendimento' | 'gestao') {
    // ... (seu código original, sem mudanças) ...
    const { data, error } = await supabaseAdmin
      .from('knowledge_files')
      .select('id, file_name, file_type, status, char_count, created_at')
      .eq('space', space)
      .order('created_at', { ascending: false });
    if (error) { throw new Error(error.message); }
    return data;
  }

  /**
   * Recebe um arquivo do Multer, faz o upload para o Supabase Storage
   * e registra na tabela 'knowledge_files'. (Sem mudanças)
   */
  public async uploadFile(
    file: Express.Multer.File,
    space: 'atendimento' | 'gestao'
  ) {
    // ... (seu código original, sem mudanças) ...
    if (!file) { throw new Error('Nenhum arquivo enviado.'); }
    const fileExt = file.originalname.split('.').pop() || 'txt';
    const uniqueId = uuidv4();
    const filePath = `${space}/${uniqueId}.${fileExt}`;

    // 1. Upload
    const { data: storageData, error: storageError } = await supabaseAdmin
      .storage
      .from(BUCKET_NAME)
      .upload(filePath, file.buffer, { contentType: file.mimetype, upsert: false });
    if (storageError) { throw new Error(storageError.message); }

    // 2. Registrar
    const { data: dbData, error: dbError } = await supabaseAdmin
      .from('knowledge_files')
      .insert({
        file_name: file.originalname,
        file_path: storageData.path,
        file_type: file.mimetype,
        space: space,
        status: 'pending',
        char_count: 0, // Inicia com 0, será atualizado no fim do processing
      })
      .select()
      .single();
    if (dbError) {
      await supabaseAdmin.storage.from(BUCKET_NAME).remove([filePath]);
      throw new Error(dbError.message);
    }

    // 3. "FIRE-AND-FORGET" (Sem mudanças)
    // Dispara o processamento em segundo plano
    this.processFileInBackground(dbData.id, dbData.file_path, file.mimetype);

    return dbData; // Retorna o registro 'pending' para o frontend
  }

  /**
   * Deleta um arquivo do Storage e do banco de dados. (Sem mudanças)
   */
  public async deleteFile(fileId: string) {
    // ... (seu código original, sem mudanças) ...
    const { data: fileRecord, error: selectError } = await supabaseAdmin.from('knowledge_files').select('file_path').eq('id', fileId).single();
    if (selectError || !fileRecord) { throw new Error('Arquivo não encontrado.'); }
    const { error: storageError } = await supabaseAdmin.storage.from(BUCKET_NAME).remove([fileRecord.file_path]);
    if (storageError) { console.error('Erro ao deletar arquivo do Storage:', storageError); }
    const { error: dbError } = await supabaseAdmin.from('knowledge_files').delete().eq('id', fileId);
    if (dbError) { throw new Error(dbError.message); }
    return { ok: true, message: 'Arquivo deletado com sucesso.' };
  }

  /**
   * Busca na base de conhecimento (RAG) por chunks relevantes.
   * @param queryText A pergunta do usuário (ex: "horário do café?")
   * @returns Uma lista de chunks de texto relevantes.
   */
  public async searchKnowledge(queryText: string) {
    console.log(`[KnowledgeService] Recebida busca RAG por: "${queryText}"`);

    try {
      // 1. Vetorizar a pergunta do usuário
      // Usamos a mesma função que usamos para criar os chunks
      const embeddingResponse = await createEmbedding([queryText]);
      if (!embeddingResponse.data || embeddingResponse.data.length === 0) {
        throw new Error('Falha ao gerar embedding para a pergunta.');
      }
      
      const queryEmbedding = embeddingResponse.data[0].embedding;

      // 2. Chamar a função RPC no Supabase
  
      const { data: chunks, error } = await supabaseAdmin.rpc(
        'match_knowledge_chunks', 
        {
          query_embedding: queryEmbedding, // O vetor da pergunta
          match_threshold: 0.0,           // O quão similar (0.0 a 1.0)
          match_count: 5                   // Quantos chunks retornar
        }
      );

      if (error) {
        console.error('[KnowledgeService] Erro ao buscar chunks:', error);
        throw new Error(`Falha na busca vetorial: ${error.message}`);
      }

      if (!chunks || chunks.length === 0) {
       
        console.log('[KnowledgeService] Nenhum chunk encontrado (mesmo sem filtro).');
        return [];
      }
      
      // --- MUDANÇA: Log de Depuração ---
      // Vamos ver o que o banco de dados *realmente* encontrou
      //console.log(`[KnowledgeService] Top ${chunks.length} chunks encontrados:`);
      //chunks.forEach((chunk: any, index: number) => {
       // console.log(`  #${index + 1}: Similaridade: ${chunk.similarity}`);
        // Loga os primeiros 50 caracteres do chunk
        //console.log(`     Conteúdo: "${chunk.content.substring(0, 50)}..."`);
     // });
      // --- Fim do Log de Depuração ---


      // --- MUDANÇA: Aplicar o filtro AQUI, no código, e não no SQL ---
      const highSimilarityChunks = chunks.filter(
        (chunk: any) => chunk.similarity > 0.5 // <- Nosso filtro de 0.5 agora está aqui
      );
      
      if (highSimilarityChunks.length === 0) {
        console.log('[KnowledgeService] Chunks encontrados, mas nenhum atingiu o threshold de 0.5');
        return [];
      }

      console.log(`[KnowledgeService] ${highSimilarityChunks.length} chunks acima do threshold.`);
      
      // 3. Retornar apenas o conteúdo de texto
      return highSimilarityChunks.map((chunk: any) => chunk.content);

    } catch (error) {
      console.error('[KnowledgeService] Erro em searchKnowledge:', error);
      return []; // Em caso de erro, retorna um array vazio
    }
  }

  // --- MÉTODOS PRIVADOS (A "ESTEIRA DE IA") ---

  /**
   * Orquestrador principal do processamento em segundo plano. (Sem mudanças)
   */
  private async processFileInBackground(
    fileId: string,
    filePath: string,
    fileType: string
  ) {
    // ... (seu código original, sem mudanças) ...
    console.log(`[KnowledgeService] Iniciando processamento (RAG) para: ${fileId}`);
    try {
      await this._updateFileStatus(fileId, 'processing');
      const textContent = await this._extractTextFromFile(filePath, fileType);
      await this._generateAndStoreChunks(fileId, textContent);
      await this._updateFileStatus(fileId, 'ready', textContent.length);
      console.log(`[KnowledgeService] Processamento (RAG) concluído para: ${fileId}`);
    } catch (error: any) {
      console.error(`[KnowledgeService] FALHA no processamento (RAG) para ${fileId}:`, error);
      await this._updateFileStatus(fileId, 'error');
    }
  }

  /**
   * Atualiza o status (e opcionalmente char_count) de um arquivo. (Sem mudanças)
   */
  private async _updateFileStatus(
    fileId: string,
    status: 'pending' | 'processing' | 'ready' | 'error',
    charCount?: number
  ) {
    // ... (seu código original, sem mudanças) ...
    const updateData: { status: string; char_count?: number } = { status };
    if (charCount !== undefined) { 
      updateData.char_count = charCount; 
    }
    const { error } = await supabaseAdmin.from('knowledge_files').update(updateData).eq('id', fileId);
    if (error) { console.error(`Falha ao atualizar status para ${status} no fileId ${fileId}:`, error); }
  }

  /**
   * Baixa o arquivo do Storage e extrai o texto (o "Roteador" de tipo). (Sem mudanças)
   */
  private async _extractTextFromFile(filePath: string, fileType: string): Promise<string> {
    const { data: fileData, error: downloadError } = await supabaseAdmin
      .storage
      .from(BUCKET_NAME)
      .download(filePath);

    if (downloadError) {
      throw new Error(`Falha ao baixar arquivo do Storage: ${downloadError.message}`);
    }
    const buffer = Buffer.from(await fileData.arrayBuffer());

    console.log(`[KnowledgeService] Extraindo texto para tipo: ${fileType}`);

    // --- MUDANÇA: ADICIONAMOS SUPORTE A DOCX E XLSX ---

    if (fileType === 'application/pdf') {
      // PDF (Seu código original, sem mudanças)
      const pdf = require('pdf-parse');
      // @ts-ignore
      const pdfData = await pdf.default(buffer);
      // @ts-ignore
      return pdfData.text;

    } else if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      // DOCX (.docx)
      const docxResult = await mammoth.extractRawText({ buffer });
      const cleanText = docxResult.value
      .replace(/#/g, '')         // Remove todos os símbolos '#'
      .replace(/\n\s*\n/g, '\n'); // Remove linhas em branco excessivas
      
    console.log(`[KnowledgeService] Texto limpo (docx), ${cleanText.length} caracteres.`);
    return cleanText;

    } else if (fileType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
      // EXCEL (.xlsx)
      const workbook = xlsx.read(buffer, { type: 'buffer' });
      let fullText = '';
      // Itera por cada planilha (sheet) no arquivo
      workbook.SheetNames.forEach(sheetName => {
        fullText += `Planilha: ${sheetName}\n\n`;
        // Converte a planilha para um formato CSV (texto simples)
        const csvText = xlsx.utils.sheet_to_csv(workbook.Sheets[sheetName]);
        fullText += csvText + '\n\n';
      });
      return fullText;

    } else if (fileType === 'text/plain') {
      // TXT (Seu código original, sem mudanças)
      return buffer.toString('utf-8');

    } else {
      // TIPO NÃO SUPORTADO
      console.warn(`[KnowledgeService] Tipo de arquivo não suportado (${fileType}), tentando ler como TXT.`);
      // Tenta ler como texto puro como última opção
      return buffer.toString('utf-8');
    }
  }

  /**
   * Recebe um texto longo, quebra, gera embeddings e salva no DB. (Sem mudanças)
   */
  private async _generateAndStoreChunks(fileId: string, textContent: string) {
    // ... (seu código original, sem mudanças) ...
    const chunks = await textSplitter.splitText(textContent);
    console.log(`[KnowledgeService] Arquivo ${fileId} quebrado em ${chunks.length} pedaços.`);

    const embeddingResponses = await createEmbedding(chunks);

    const chunksToInsert = embeddingResponses.data.map((embedding, index) => {
      const textChunk = chunks[index];
      return {
        file_id: fileId,
        content: textChunk,
        token_count: textChunk.length, // (Idealmente, isso seria a contagem de tokens, não de caracteres)
        embedding: embedding.embedding,
      };
    });

    const { error: insertError } = await supabaseAdmin
      .from('knowledge_chunks')
      .insert(chunksToInsert);
    if (insertError) {
      throw new Error(`Falha ao salvar os chunks no DB: ${insertError.message}`);
    }
    console.log(`[KnowledgeService] ${chunksToInsert.length} chunks salvos para ${fileId}.`);
  }
}

/**
 * Exportamos uma única instância (Singleton) do nosso serviço
 * para ser usada em toda a aplicação.
 */
export const knowledgeService = new KnowledgeService();