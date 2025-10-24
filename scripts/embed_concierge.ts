import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';
import 'dotenv/config';

type Item = { topic?: string; keys: string[]; answer: string; policyLink?: string };
type KBItem = { id: string; topic?: string; text: string; policyLink?: string; vector: number[] };

async function main() {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });
  const srcPath = path.resolve('data/concierge.json');
  const outPath = path.resolve('data/concierge_kb.json');
  const raw = fs.readFileSync(srcPath, 'utf-8');
  const items: Item[] = JSON.parse(raw);

  // Prepara “chunks” (um por item, simples)
  const texts = items.map((it, i) => ({
    id: `concierge-${i+1}`,
    topic: it.topic,
    text: it.answer.trim(),
    policyLink: it.policyLink
  }));

  // Embeddings em lote
  const embeddingRes = await client.embeddings.create({
    model: 'text-embedding-3-small',
    input: texts.map(t => t.text)
  });

  const kb: KBItem[] = texts.map((t, idx) => ({
    ...t,
    vector: embeddingRes.data[idx].embedding
  }));

  fs.writeFileSync(outPath, JSON.stringify({ model: 'text-embedding-3-small', kb }, null, 2));
  console.log(`OK: ${kb.length} itens → ${outPath}`);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
