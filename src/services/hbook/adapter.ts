// back/src/services/hbook/adapter.ts
import { URLSearchParams } from 'node:url';

const COMPANY_ID = process.env.HBOOK_COMPANY_ID || '5b74833bc19a3b1fb82f5f24';
const HBOOK_API  = 'https://hbook.hsystem.com.br/Booking/GetAvailability';
const HBOOK_UI   = 'https://hbook.hsystem.com.br/Booking';

const DEBUG = String(process.env.HB_DEBUG || '').trim() === '1';

// Helpers de data (sem alterações)
function toDMY(date: string) {
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(date)) return date;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (m) {
    const [, y, mo, d] = m;
    return `${d}/${mo}/${y}`;
  }
  return date;
}

function toISO(date: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
  if (m) {
    const [, d, mo, y] = m;
    return `${y}-${mo}-${d}`;
  }
  return date;
}

// Tipos (sem alterações)
export type AvailabilityParams = {
  checkin: string;
  checkout: string;
  adults: number;
  children?: number;
  childrenAges?: number[];
  language?: 'pt'|'en'|'es';
};

export type AvailabilityResult = {
  ok: boolean;
  rooms: any[];
  suggestions: any[];
};

// --- ÚLTIMA TENTATIVA: MUDANÇA NO PAYLOAD ---
export async function getAvailability(p: AvailabilityParams): Promise<AvailabilityResult> {
  const children = Number(p.children || 0);
  const ages = Array.isArray(p.childrenAges) ? p.childrenAges.map(a => Number(a)) : [];
  
  const payload: any = {
    CompanyId: COMPANY_ID,
    ArrivalDateString: toDMY(p.checkin),
    DepartureDateString: toDMY(p.checkout),
    AmountAdults: Number(p.adults),
    AmountChildren: children,
    ChildrenAges: ages,
    Language: p.language || 'pt',
    // Parâmetros de "última tentativa" para obter dados completos
    GetFullObjects: true, 
    GetOffers: true,
  };

  if (DEBUG) console.log('[HBOOK] PAYLOAD API:', JSON.stringify(payload, null, 2));

  const resp = await fetch(HBOOK_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  
  if (!resp.ok) {
    console.error('[HBOOK] Erro na API:', resp.status, await resp.text());
    throw new Error(`A API do HBOOK retornou o erro ${resp.status}`);
  }

  const json: any = await resp.json().catch(() => ({}));
  
  if (DEBUG) console.log('[HBOOK] RESPOSTA API:', JSON.stringify(json, null, 2));

  const rooms = Array.isArray(json?.Rooms) ? json.Rooms : (Array.isArray(json?.Products) ? json.Products : []);
  if (json.Success === false && rooms.length === 0) {
      console.warn('[HBOOK] A API indicou falha ou não retornou quartos. Erros:', json.Errors);
  }

  return {
    ok: true,
    rooms: rooms,
    suggestions: Array.isArray(json?.Suggestions) ? json.Suggestions : []
  };
}


/**
 * PIVÔ ESTRATÉGICA: Função simplificada para gerar o deeplink.
 * Removemos a lógica de crianças e idades, enviando apenas check-in, check-out e adultos.
 */
export function buildDeepLink(p: AvailabilityParams): string {
  const hashParams = new URLSearchParams();
  hashParams.set('checkin', toDMY(p.checkin));
  hashParams.set('checkout', toDMY(p.checkout));
  hashParams.set('adults', String(p.adults));
  hashParams.set('children', '0'); // Simplificação da Pivô: sempre 0

  const q = new URLSearchParams();
  q.set('CompanyId', COMPANY_ID);
  q.set('utm_source', 'flowteam');
  q.set('utm_medium', 'agent');
  
  hashParams.forEach((value, key) => {
    q.append(key, value);
  });
  
  const base = `${HBOOK_UI}?${q.toString()}`;
  const hash = `#/availability?${hashParams.toString()}`;
  
  const url = `${base}${hash}`;
  if (DEBUG) console.log('[HBOOK] DEEPLINK GERADO:', url);

  return url;
}