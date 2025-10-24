// back/src/services/places/google.ts
import { setTimeout as delay } from 'node:timers/promises';

// Se estiver usando Node 18+, já tem fetch global.
const API = 'https://maps.googleapis.com/maps/api/place';

export type Place = {
  place_id: string;
  name: string;
  types?: string[];
  rating?: number;
  user_ratings_total?: number;
  formatted_address?: string;
  geometry?: { location: { lat: number; lng: number } };
};

type SearchOpts = {
  lat: number;
  lng: number;
  radius?: number; // em metros
  type?: string;   // ex: 'restaurant', 'bar', 'cafe', 'night_club', 'tourist_attraction', 'park'
  keyword?: string;
  query?: string;  // para textsearch
  max?: number;    // quantos itens retornar
  language?: string;
};

function mapsUrl(place_id: string) {
  // Link “universal” do Google Maps por place_id
  return `https://www.google.com/maps/place/?q=place_id:${place_id}`;
}

// distância haversine simples em km
function distKm(a:{lat:number,lng:number}, b:{lat:number,lng:number}) {
  const R = 6371;
  const dLat = (b.lat - a.lat) * Math.PI/180;
  const dLng = (b.lng - a.lng) * Math.PI/180;
  const s1 = Math.sin(dLat/2)**2 + Math.cos(a.lat*Math.PI/180) * Math.cos(b.lat*Math.PI/180) * Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.sqrt(s1));
}

async function getJson(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function placesNearby(opts: SearchOpts) {
  const {
    lat, lng, radius = 4000, type, keyword, max = 8, language = 'pt-BR'
  } = opts;
  const key = process.env.GOOGLE_PLACES_KEY!;
  const url = new URL(`${API}/nearbysearch/json`);
  url.searchParams.set('key', key);
  url.searchParams.set('location', `${lat},${lng}`);
  url.searchParams.set('radius', String(radius));
  url.searchParams.set('language', language);
  if (type)    url.searchParams.set('type', type);
  if (keyword) url.searchParams.set('keyword', keyword);

  const data = await getJson(url.toString());

  const results: Place[] = (data.results || []).slice(0, max);
  return results.map(p => ({
    ...p,
    // auxílio para formatação
    _ft: {
      url: mapsUrl(p.place_id),
      distanceKm: p.geometry?.location ? distKm({lat, lng}, p.geometry.location) : undefined,
    }
  } as any));
}

export async function placesTextSearch(opts: SearchOpts) {
  const {
    lat, lng, radius = 4000, type, query, language='pt-BR', max=8
  } = opts;
  const key = process.env.GOOGLE_PLACES_KEY!;
  const url = new URL(`${API}/textsearch/json`);
  url.searchParams.set('key', key);
  if (query) url.searchParams.set('query', query);
  if (type)  url.searchParams.set('type', type);
  url.searchParams.set('language', language);
  if (lat && lng) {
    url.searchParams.set('location', `${lat},${lng}`);
    url.searchParams.set('radius', String(radius));
  }

  const data = await getJson(url.toString());
  const results: Place[] = (data.results || []).slice(0, max);
  return results.map(p => ({
    ...p,
    _ft: {
      url: mapsUrl(p.place_id),
      distanceKm: p.geometry?.location ? distKm({lat, lng}, p.geometry.location) : undefined,
    }
  } as any));
}
