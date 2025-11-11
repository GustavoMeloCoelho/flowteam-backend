// back/src/server/routes/config.ts

import { Router } from 'express';
// Importe seu cliente admin do Supabase
// (Estou presumindo o caminho, ajuste se for diferente)
import { supabaseAdmin } from '../../lib/supabaseClient.js'; 

const configRoutes = Router();

const CONFIG_ID = 1; // ID fixo da nossa linha de configuração

/**
 * @route   GET /api/v1/config
 * @desc    Busca a configuração central do hotel
 */
configRoutes.get('/', async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('hotel_config')
      .select('*')
      .eq('id', CONFIG_ID)
      .single(); // .single() é perfeito, pois queremos apenas uma linha

    if (error) {
      throw error;
    }

    if (!data) {
      return res.status(404).json({ ok: false, error: 'Configuração não encontrada.' });
    }

    res.json({ ok: true, config: data });

  } catch (error: any) {
    console.error('[API GET /config] Erro:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * @route   POST /api/v1/config
 * @desc    Salva (atualiza) a configuração central do hotel
 */
configRoutes.post('/', async (req, res) => {
  try {
    const configDataToUpdate = req.body;

    // Remove 'id' e 'updated_at' do body se eles vierem, 
    // para não tentarmos atualizá-los
    delete configDataToUpdate.id;
    delete configDataToUpdate.updated_at;

    const { data, error } = await supabaseAdmin
      .from('hotel_config')
      .update({
        ...configDataToUpdate,
        updated_at: new Date(), // Força a atualização do 'updated_at'
      })
      .eq('id', CONFIG_ID)
      .select() // Pede ao Supabase para retornar a linha atualizada
      .single(); // .single() para pegar o objeto atualizado

    if (error) {
      throw error;
    }

    res.status(200).json({ ok: true, config: data });

  } catch (error: any) {
    console.error('[API POST /config] Erro:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

export default configRoutes;