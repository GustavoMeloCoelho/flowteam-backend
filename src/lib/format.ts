export function toBRL(n?: number) {
  if (typeof n !== 'number' || Number.isNaN(n)) return undefined;
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function parseBRDate(s: string): Date {
  // "DD/MM/AAAA" -> Date local
  const [d, m, y] = s.split('/').map(Number);
  return new Date(y, (m - 1), d);
}

export function diffNights(checkin: string, checkout: string): number {
  const ci = parseBRDate(checkin).getTime();
  const co = parseBRDate(checkout).getTime();
  return Math.max(1, Math.round((co - ci) / 86_400_000));
}

export function childrenSuffix(children?: number, ages?: number[]) {
  if (!children || children <= 0) return '';
  const agesTxt = ages && ages.length ? ` (idades: ${ages.join(', ')})` : '';
  return `, ${children} criança(s)${agesTxt}`;
}
