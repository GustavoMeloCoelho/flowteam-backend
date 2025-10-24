import fs from 'fs';

type KBRow = { id: string; topic?: string; text: string; policyLink?: string; vector: number[] };
type KBData = { model: string; kb: KBRow[] };

let KB: KBData | null = null;

export function loadConciergeKB() {
  if (!KB) {
    KB = JSON.parse(fs.readFileSync('data/concierge_kb.json', 'utf-8'));
  }
  return KB!;
}

export function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i=0; i<a.length; i++) {
    dot += a[i]*b[i]; na += a[i]*a[i]; nb += b[i]*b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export type Retrieved = { score: number; id: string; text: string; policyLink?: string; topic?: string };
export function topK(queryVec: number[], kb: KBRow[], k=3): Retrieved[] {
  const scored = kb.map(row => ({ 
    score: cosine(queryVec, row.vector),
    id: row.id, text: row.text, policyLink: row.policyLink, topic: row.topic
  }));
  return scored.sort((a,b)=> b.score - a.score).slice(0, k);
}
