// back/src/server/routes/knowledge.ts

import { Router } from 'express';
import multer from 'multer';

// Serviços que vamos utilizar
// --- MUDANÇA: REMOVEMOS O FileExtractorService ---
import { knowledgeService } from '../../services/KnowledgeService.js';

const knowledgeRouter = Router();

// Configuração do Multer (a sua já estava ótima)
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 } // Limite de 10MB por arquivo
});

// --- ROTAS ---

/**
 * @route   GET /api/v1/knowledge/list/:space
 * @desc    Lista todos os arquivos de um 'space' (atendimento ou gestao)
 */
knowledgeRouter.get('/list/:space', async (req, res) => {
  try {
    const space = req.params.space;
    if (space !== 'atendimento' && space !== 'gestao') {
      return res.status(400).json({ ok: false, error: 'Space inválido. Use "atendimento" ou "gestao".' });
    }
    
    const files = await knowledgeService.listFiles(space);
    res.json({ ok: true, files });

  } catch (error: any) {
    console.error(`Erro em GET /list/${req.params.space}:`, error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * @route   POST /api/v1/knowledge/upload
 * @desc    Recebe um arquivo, salva no Storage e inicia o processamento em background.
 * @expects 'multipart/form-data' com um campo 'file' e um campo 'space'.
 */
knowledgeRouter.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    // --- MUDANÇA: Garantimos a tipagem do 'space' ---
    const space = req.body.space as 'atendimento' | 'gestao';

    // Validações iniciais
    if (!file) {
      return res.status(400).json({ ok: false, error: 'Nenhum arquivo (file) enviado.' });
    }
    if (space !== 'atendimento' && space !== 'gestao') {
      return res.status(400).json({ ok: false, error: 'Nenhum "space" (atendimento/gestao) válido foi enviado.' });
    }

    console.log(`[Route /upload] Recebido arquivo: ${file.originalname}, space: ${space}`);

    // --- MUDANÇA PRINCIPAL ---
    // A rota agora SÓ chama o 'uploadFile'.
    // A extração e o RAG acontecem em segundo plano dentro do 'knowledgeService'.
    const newFileRecord = await knowledgeService.uploadFile(file, space);

    // Retorna o arquivo com status 'pending'.
    // Isso é imediato e corrige a "tela branca" do frontend.
    res.status(201).json({ ok: true, file: newFileRecord });

  } catch (error: any) {
    console.error('Erro em POST /upload:', error);
    // Removemos o 'catch' específico de "Tipo de arquivo", 
    // pois isso agora é tratado no background.
    res.status(500).json({ ok: false, error: 'Erro interno no servidor ao processar o arquivo.' });
  }
});

/**
 * @route   DELETE /api/v1/knowledge/:fileId
 * @desc    Deleta um arquivo (do Storage e do DB)
 */
knowledgeRouter.delete('/:fileId', async (req, res) => {
  try {
    const fileId = req.params.fileId;
    if (!fileId) {
      return res.status(400).json({ ok: false, error: 'Nenhum fileId enviado.' });
    }

    const result = await knowledgeService.deleteFile(fileId);
    res.json(result);

  } catch (error: any) {
    console.error(`Erro em DELETE /${req.params.fileId}:`, error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

export { knowledgeRouter };