// ============================================================================
// GLASSBOXD — Network Layer (Serverless /api/* + Pure-Browser Static Fallbacks)
// ============================================================================

import { STREAMING_SERVICES } from './catalog.js';

export const TMDB_IMG = 'https://image.tmdb.org/t/p';

export function slugifyFilmId(title, year) {
  const base = String(title || 'film')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return year ? `${base}-${year}` : base;
}

export function getLetterboxdUrl(film) {
  if (film.letterboxdUrl) return film.letterboxdUrl;
  if (film.slug) return `https://letterboxd.com/film/${film.slug}/`;
  if (film.tmdbId) return `https://letterboxd.com/tmdb/${film.tmdbId}`;
  return `https://letterboxd.com/search/${encodeURIComponent(film.title || '')}/`;
}

// Fetch user's public Letterboxd RSS feed via /api/letterboxd-rss (works on Vercel, Render & local server)
export async function fetchLetterboxdRss(username) {
  const clean = String(username || '').trim().replace(/^@/, '');
  const res = await fetch(`/api/letterboxd-rss?username=${encodeURIComponent(clean)}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('Live RSS proxy requires Vercel, Render, or local server.py — or import your Letterboxd ZIP export below!');
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Failed to fetch RSS (${res.status})`);
  }
  return data;
}

// Pure-browser ZIP reader using native DecompressionStream('deflate-raw') — zero dependencies!
async function unzipInBrowser(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const decoder = new TextDecoder('utf-8');
  const files = {};

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error('Invalid ZIP file.');

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  for (let n = 0; n < totalEntries; n++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localOffset = view.getUint32(cdOffset + 42, true);

    const fullName = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    const baseName = fullName.split('/').pop().toLowerCase();
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (!baseName.endsWith('.csv')) continue;

    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const slice = bytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      files[baseName] = decoder.decode(slice);
    } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(slice);
      writer.close();
      const out = await new Response(ds.readable).arrayBuffer();
      files[baseName] = decoder.decode(out);
    }
  }
  return files;
}

function buildParsedLetterboxdBundle(csvMap) {
  const result = { profile: {}, watched: [], ratings: [], diary: [], watchlist: [], reviews: [] };

  const profileRows = parseCsvText(csvMap['profile.csv'] || '');
  if (profileRows[0]) {
    const p = profileRows[0];
    result.profile = {
      username: p.Username || '',
      givenName: p['Given Name'] || '',
      familyName: p['Family Name'] || '',
      bio: p.Bio || '',
    };
  }

  for (const row of parseCsvText(csvMap['watched.csv'] || '')) {
    if (!row.Name) continue;
    result.watched.push({
      title: row.Name,
      year: /^\d{4}$/.test(row.Year || '') ? Number(row.Year) : null,
      date: row.Date || '',
      uri: row['Letterboxd URI'] || '',
    });
  }

  for (const row of parseCsvText(csvMap['ratings.csv'] || '')) {
    if (!row.Name) continue;
    result.ratings.push({
      title: row.Name,
      year: /^\d{4}$/.test(row.Year || '') ? Number(row.Year) : null,
      date: row.Date || '',
      rating: row.Rating ? Number(row.Rating) : null,
      uri: row['Letterboxd URI'] || '',
    });
  }

  for (const row of parseCsvText(csvMap['diary.csv'] || '')) {
    if (!row.Name) continue;
    result.diary.push({
      title: row.Name,
      year: /^\d{4}$/.test(row.Year || '') ? Number(row.Year) : null,
      watchedDate: row['Watched Date'] || row.Date || '',
      rating: row.Rating ? Number(row.Rating) : null,
      rewatch: (row.Rewatch || '').toLowerCase() === 'yes',
      uri: row['Letterboxd URI'] || '',
    });
  }

  for (const row of parseCsvText(csvMap['watchlist.csv'] || '')) {
    if (!row.Name) continue;
    result.watchlist.push({
      title: row.Name,
      year: /^\d{4}$/.test(row.Year || '') ? Number(row.Year) : null,
      date: row.Date || '',
      uri: row['Letterboxd URI'] || '',
    });
  }

  for (const row of parseCsvText(csvMap['reviews.csv'] || '')) {
    if (!row.Name) continue;
    result.reviews.push({
      title: row.Name,
      year: /^\d{4}$/.test(row.Year || '') ? Number(row.Year) : null,
      watchedDate: row['Watched Date'] || row.Date || '',
      review: row.Review || '',
      uri: row['Letterboxd URI'] || '',
    });
  }

  return result;
}

// Import official Letterboxd ZIP export (tries client-side native unzip first so it's instant & private, falls back to /api/import-zip)
export async function importLetterboxdZip(file) {
  const buf = await file.arrayBuffer();
  try {
    const csvMap = await unzipInBrowser(buf);
    if (Object.keys(csvMap).length > 0) {
      return buildParsedLetterboxdBundle(csvMap);
    }
  } catch {
    // Fall back to serverless endpoint
  }

  const res = await fetch('/api/import-zip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/zip' },
    body: buf,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not parse ZIP file');
  }
  return data;
}

// Pure client-side CSV parser for standalone Letterboxd CSV files
export function parseCsvText(text) {
  if (!text) return [];
  const rows = [];
  let cur = '';
  let row = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
      i++;
    } else if (ch === '\n') {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.length || row.length) {
    row.push(cur);
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.replace(/^\uFEFF/, '').trim());
  return rows
    .slice(1)
    .filter((r) => r.some((v) => v.trim()))
    .map((r) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = (r[idx] || '').trim();
      });
      return obj;
    });
}

// Free official movie poster lookup (/api/artwork with direct iTunes Search API fallback)
export async function fetchFreeArtwork(title, year) {
  try {
    const qs = new URLSearchParams({ title, year: year ? String(year) : '' });
    const res = await fetch(`/api/artwork?${qs.toString()}`);
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const data = await res.json();
      if (data.found) return data;
    }
  } catch {
    // Fall through to direct browser fetch
  }

  try {
    const iq = new URLSearchParams({ media: 'movie', entity: 'movie', limit: '5', term: title });
    const res = await fetch(`https://itunes.apple.com/search?${iq.toString()}`);
    if (!res.ok) return null;
    const payload = await res.json();
    const results = payload.results || [];
    const best =
      (year && results.find((r) => (r.releaseDate || '').startsWith(String(year)))) || results[0];
    if (best?.artworkUrl100) {
      return {
        found: true,
        posterUrl: best.artworkUrl100.replace(/\d+x\d+bb\./, '600x900bb.'),
        backdropUrl: best.artworkUrl100.replace(/\d+x\d+bb\./, '1200x1200bb.'),
      };
    }
  } catch {
    return null;
  }
  return null;
}

// TMDB helper: tries direct browser TMDB API first (TMDB supports CORS natively), falls back to /api/tmdb
async function tmdbFetch(path, params, apiKey) {
  const key = String(apiKey || '').trim();
  const forward = { ...(params || {}) };
  const headers = { Accept: 'application/json' };
  if (key.length > 45) headers.Authorization = `Bearer ${key}`;
  else forward.api_key = key;

  const qs = new URLSearchParams(forward).toString();
  const directUrl = `https://api.themoviedb.org/3${path}${qs ? `?${qs}` : ''}`;

  try {
    const res = await fetch(directUrl, { headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.status_message || `TMDB error (${res.status})`);
    return data;
  } catch {
    const pqs = new URLSearchParams({ path, ...(params || {}) });
    const res = await fetch(`/api/tmdb?${pqs.toString()}`, { headers: { 'X-TMDB-Key': key } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `TMDB error (${res.status})`);
    return data;
  }
}

export async function searchTmdbMovies(query, apiKey) {
  const data = await tmdbFetch('/search/movie', { query, include_adult: 'false', language: 'en-US' }, apiKey);
  return (data.results || []).slice(0, 14).map((m) => {
    const year = m.release_date ? Number(m.release_date.slice(0, 4)) : null;
    return {
      id: slugifyFilmId(m.title, year),
      tmdbId: m.id,
      title: m.title,
      year,
      director: 'TMDB Catalog',
      runtime: null,
      avgRating: m.vote_average ? Number((m.vote_average / 2).toFixed(1)) : null,
      genres: [],
      overview: m.overview || '',
      posterUrl: m.poster_path ? `${TMDB_IMG}/w500${m.poster_path}` : '',
      backdropUrl: m.backdrop_path ? `${TMDB_IMG}/w1280${m.backdrop_path}` : '',
      palette: ['#40bcf4', '#00e054', '#0b0d14'],
      providers: { stream: [], rent: [], buy: [] },
    };
  });
}

const TMDB_ID_TO_SERVICE = Object.values(STREAMING_SERVICES).reduce((acc, svc) => {
  acc[svc.tmdbId] = svc.id;
  return acc;
}, {});

function normalizeTmdbProvider(p) {
  const matchedId = TMDB_ID_TO_SERVICE[p.provider_id] || null;
  return {
    serviceId: matchedId,
    name: p.provider_name,
    logoUrl: p.logo_path ? `${TMDB_IMG}/w92${p.logo_path}` : '',
    tmdbProviderId: p.provider_id,
  };
}

export async function fetchTmdbWatchProviders(tmdbId, region, apiKey) {
  const data = await tmdbFetch(`/movie/${tmdbId}/watch/providers`, {}, apiKey);
  const regional = data.results?.[region] || data.results?.US || null;
  if (!regional) return { link: '', stream: [], rent: [], buy: [], region };
  return {
    link: regional.link || '',
    region,
    stream: (regional.flatrate || []).map(normalizeTmdbProvider),
    rent: (regional.rent || []).map(normalizeTmdbProvider),
    buy: (regional.buy || []).map(normalizeTmdbProvider),
  };
}

export async function fetchTmdbArtworkGallery(tmdbId, apiKey) {
  const data = await tmdbFetch(`/movie/${tmdbId}/images`, { include_image_language: 'en,null' }, apiKey);
  const posters = (data.posters || []).slice(0, 12).map((p) => ({
    url: `${TMDB_IMG}/w500${p.file_path}`,
    label: p.iso_639_1 ? `TMDB (${p.iso_639_1.toUpperCase()})` : 'Textless Art',
  }));
  const backdrops = (data.backdrops || []).slice(0, 8).map((b) => ({
    url: `${TMDB_IMG}/w1280${b.file_path}`,
    label: 'TMDB Backdrop',
  }));
  return { posters, backdrops };
}
