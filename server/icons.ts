// Les icônes des projets : celle du site (son favicon, lu dans sa page d'accueil), ou l'image glissée par Aymeric.
// L'icône d'un site est gardée en base : relue au plus une fois par semaine, et une heure après un échec.
import { getSiteIcon, setSiteIcon, type Icon } from './db.ts';
import { ICON_MAX_BYTES, ICON_TYPES } from '../shared/types.ts';

const FRESH_MS = 7 * 24 * 3600_000;
const RETRY_MS = 3600_000;
const TIMEOUT_MS = 5000;

/** Les icônes déclarées par une page, de la meilleure à la moins bonne : SVG, puis la plus grande, puis l'icône iOS. */
export function iconLinks(html: string, base: string): string[] {
  const found: { href: string; score: number }[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const attr = (name: string) => new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(1).find((v) => v !== undefined);
    const rel = (attr('rel') ?? '').toLowerCase().split(/\s+/);
    const href = attr('href');
    if (!href || rel.includes('mask-icon')) continue;
    let url: string;
    try { url = new URL(href.replace(/&amp;/g, '&'), base).href; } catch { continue; }
    if (!/^https?:/.test(url)) continue;
    const size = Math.max(0, ...(attr('sizes') ?? '').split(/\s+/).map((s) => Number(s.split('x')[0]) || 0));
    const svg = /svg/i.test(attr('type') ?? '') || /\.svg(\?|#|$)/i.test(new URL(url).pathname);
    if (rel.includes('icon')) found.push({ href: url, score: svg ? 10_000 : size || 16 });
    else if (rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed')) found.push({ href: url, score: 150 });
  }
  return [...new Set(found.sort((a, b) => b.score - a.score).map((f) => f.href))];
}

/** Ce qu'est vraiment l'image, d'après ses premiers octets (le type annoncé par un serveur n'est pas toujours juste). */
export function sniff(data: Uint8Array): string | null {
  const b = data;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x00 && b[1] === 0x00 && (b[2] === 0x01 || b[2] === 0x02) && b[3] === 0x00) return 'image/x-icon';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  const head = new TextDecoder().decode(b.subarray(0, 2048)).toLowerCase();
  if (head.includes('<svg')) return 'image/svg+xml';
  return null;
}

async function get(url: string): Promise<Response> {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow', headers: { 'user-agent': 'Projets (icône du site)' } });
  if (!r.ok) throw new Error(`${r.status}`);
  return r;
}

async function image(url: string): Promise<Icon | null> {
  try {
    const r = await get(url);
    const data = new Uint8Array(await r.arrayBuffer());
    if (!data.length || data.length > ICON_MAX_BYTES) return null;
    const type = sniff(data);
    return type ? { type, data } : null;
  } catch { return null; }
}

/** Va chercher l'icône d'un site : celles que déclare sa page d'accueil, sinon /favicon.ico. */
export async function fetchSiteIcon(site: string): Promise<Icon | null> {
  let candidates: string[] = [];
  try {
    const r = await get(site);
    candidates = iconLinks(await r.text(), r.url || site);
  } catch { /* page injoignable : on tente quand même /favicon.ico */ }
  try { candidates.push(new URL('/favicon.ico', site).href); } catch { return null; }
  for (const c of [...new Set(candidates)]) {
    const icon = await image(c);
    if (icon) return icon;
  }
  return null;
}

const pending = new Map<string, Promise<Icon | null>>();

/** L'icône du site, depuis le cache si elle est récente ; une icône déjà connue est gardée si le site ne répond plus. */
export function siteIcon(site: string, now = Date.now()): Promise<Icon | null> {
  const cached = getSiteIcon(site);
  if (cached && now - Date.parse(cached.fetchedAt) < (cached.icon ? FRESH_MS : RETRY_MS)) return Promise.resolve(cached.icon);
  let p = pending.get(site);
  if (!p) {
    p = fetchSiteIcon(site).then((icon) => {
      const kept = icon ?? cached?.icon ?? null;
      setSiteIcon(site, kept);
      return kept;
    }).finally(() => pending.delete(site));
    pending.set(site, p);
  }
  return p;
}

/** Une image glissée sur un projet, reçue en data URL : PNG, JPG ou SVG, 1 Mo au plus. */
export function readDataUrl(value: string): Icon | string {
  const m = /^data:([\w/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(value);
  if (!m) return 'Image illisible';
  if (!(ICON_TYPES as readonly string[]).includes(m[1]!)) return 'Image attendue en PNG, JPG ou SVG';
  const data = new Uint8Array(Buffer.from(m[2]!, 'base64'));
  if (!data.length) return 'Image vide';
  if (data.length > ICON_MAX_BYTES) return 'Image trop lourde : 1 Mo au plus';
  if (sniff(data) !== m[1]) return 'Ce fichier n’est pas l’image annoncée';
  return { type: m[1]!, data };
}
