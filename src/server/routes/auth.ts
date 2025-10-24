// back/src/server/routes/auth.ts
import { Router } from 'express';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const jwtSecret = process.env.JWT_SECRET;

// Logs para verificar carregamento do .env (Mantidos)
console.log('DEBUG: SUPABASE_URL:', supabaseUrl ? 'Carregada' : 'NÃO CARREGADA!!!');
console.log('DEBUG: JWT_SECRET:', jwtSecret ? 'Carregada' : 'NÃO CARREGADA!!!');


if (!supabaseUrl || !supabaseServiceKey || !jwtSecret) {
  throw new Error('Supabase URL, Service Key ou JWT Secret não estão configurados no .env');
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

export const authRouter = Router();

const LoginBody = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
});

authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = LoginBody.parse(req.body);
    
    console.log(`DEBUG: Tentativa de login para email: ${email}`); // Log Mantido

    const { data: user, error: dbError } = await supabase
      .from('users')
      .select('id, email, password_hash, plan') 
      .eq('email', email)
      .single(); 

    if (dbError) {
      console.error('DEBUG: Erro do Supabase ao buscar usuário:', dbError); // Log Mantido
    } else {
      console.log('DEBUG: Usuário encontrado no DB:', user ? `ID: ${user.id}` : 'Nenhum usuário encontrado.'); // Log Mantido
    }

    if (dbError || !user) {
      return res.status(401).json({ ok: false, error: 'Credenciais inválidas (usuário não encontrado ou erro no DB)' });
    }

    console.log('DEBUG: Usuário encontrado, comparando senha...'); // Log Mantido
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    
    console.log('DEBUG: Resultado da comparação de senha:', isPasswordValid); // Log Mantido

    if (!isPasswordValid) {
      return res.status(401).json({ ok: false, error: 'Credenciais inválidas (senha incorreta)' });
    }

    console.log('DEBUG: Senha válida! Gerando token JWT...'); // Log Mantido
    const tokenPayload = {
      userId: user.id,
      email: user.email,
      plan: user.plan,
    };

    const token = jwt.sign(
        tokenPayload, 
        jwtSecret, 
        { expiresIn: '1d' } 
    );

    res.json({ ok: true, token });

  } catch (e: any) {
    if (e instanceof z.ZodError) {
        console.error('DEBUG: Erro de validação Zod:', e.errors);
        return res.status(400).json({ ok: false, error: 'Dados inválidos', details: e.errors });
    }
    console.error('[AUTH LOGIN ERROR]', e);
    res.status(500).json({ ok: false, error: 'Erro interno no servidor' });
  }
});