// Les icônes des projets : celle de l'appli (son /icon.svg, ex. https://news.lefeyer.fr/icon.svg), ou l'image glissée par Aymeric.
// L'icône d'un site est gardée en base : relue au plus une fois par semaine, et une heure après un échec.
import { getSiteIcon, setSiteIcon, type Icon } from './db.ts';
import { ICON_MAX_BYTES, ICON_TYPES } from '../shared/types.ts';

const FRESH_MS = 7 * 24 * 3600_000;
const RETRY_MS = 3600_000;
const TIMEOUT_MS = 5000;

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
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow', headers: { 'user-agent': 'Projets (icone de l appli)' } });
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

/** L'adresse de l'icône d'une appli : son icon.svg, à côté de sa page d'accueil. */
export function iconSvgUrl(site: string): string | null {
  try {
    const u = new URL(site);
    if (!/^https?:$/.test(u.protocol)) return null;
    if (!u.pathname.endsWith('/')) u.pathname += '/';
    u.search = ''; u.hash = '';
    return new URL('icon.svg', u).href;
  } catch { return null; }
}

/** Va chercher l'icon.svg d'une appli ; tout ce qui n'est pas un vrai SVG (page d'accueil renvoyée à la place, 404…) ne compte pas. */
export async function fetchSiteIcon(site: string): Promise<Icon | null> {
  const url = iconSvgUrl(site);
  if (!url) return null;
  const icon = await image(url);
  return icon?.type === 'image/svg+xml' ? icon : null;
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
