// ============================================================================
// GLASSBOXD — Persistence Layer (localStorage + IndexedDB for Custom Artwork)
// ============================================================================

const STORAGE_KEY = 'glassboxd_state_v1';
const IDB_NAME = 'glassboxd_media_db';
const IDB_STORE = 'artwork';

const DEFAULT_STATE = {
  profile: {
    username: '',
    displayName: 'Cinema Enthusiast',
    bio: 'AMOLED Dark • Liquid Glass Companion',
    lastRssSync: null,
    favoriteFour: [
      'in-the-mood-for-love-2000',
      'blade-runner-2049-2017',
      'parasite-2019',
      'dune-part-two-2024',
    ],
  },
  settings: {
    region: 'US',
    myServices: ['netflix', 'max', 'appletv', 'criterion'],
    tmdbKey: '',
    autoArtwork: true,
  },
  // Map filmId -> { watched, rating, liked, inWatchlist, customPoster, customBackdrop, notes }
  userFilms: {
    'dune-part-two-2024': { watched: true, rating: 4.5, liked: true, inWatchlist: false },
    'past-lives-2023': { watched: true, rating: 4.5, liked: true, inWatchlist: false },
    'blade-runner-2049-2017': { watched: true, rating: 5.0, liked: true, inWatchlist: false },
    'in-the-mood-for-love-2000': { watched: true, rating: 5.0, liked: true, inWatchlist: false },
    'parasite-2019': { watched: true, rating: 5.0, liked: true, inWatchlist: false },
    'whiplash-2014': { watched: true, rating: 4.5, liked: true, inWatchlist: false },
    'interstellar-2014': { watched: true, rating: 4.5, liked: false, inWatchlist: false },
    'arrival-2016': { watched: true, rating: 4.0, liked: true, inWatchlist: false },
    'anora-2024': { watched: false, rating: null, liked: false, inWatchlist: true },
    'the-substance-2024': { watched: false, rating: null, liked: false, inWatchlist: true },
    'portrait-of-a-lady-on-fire-2019': { watched: false, rating: null, liked: false, inWatchlist: true },
    'poor-things-2023': { watched: false, rating: null, liked: false, inWatchlist: true },
    'spirited-away-2001': { watched: false, rating: null, liked: false, inWatchlist: true },
    'drive-2011': { watched: false, rating: null, liked: false, inWatchlist: true },
    'her-2013': { watched: false, rating: null, liked: false, inWatchlist: true },
    'moonlight-2016': { watched: false, rating: null, liked: false, inWatchlist: true },
  },
  // Extra films added via Letterboxd RSS, ZIP/CSV export, or live TMDB Search
  extraFilms: {},
  // Diary log entries
  diary: [
    {
      id: 'seed-1',
      filmId: 'dune-part-two-2024',
      title: 'Dune: Part Two',
      year: 2024,
      watchedDate: '2026-11-28',
      rating: 4.5,
      liked: true,
      rewatch: true,
      review: 'Monolithic sound design and desert imagery that feels built for pure OLED black.',
      source: 'local',
    },
    {
      id: 'seed-2',
      filmId: 'in-the-mood-for-love-2000',
      title: 'In the Mood for Love',
      year: 2000,
      watchedDate: '2026-11-19',
      rating: 5.0,
      liked: true,
      rewatch: true,
      review: 'Every stairwell frame and slow-motion glance carries an entire lifetime of unspoken restraint.',
      source: 'local',
    },
    {
      id: 'seed-3',
      filmId: 'past-lives-2023',
      title: 'Past Lives',
      year: 2023,
      watchedDate: '2026-10-24',
      rating: 4.5,
      liked: true,
      rewatch: false,
      review: 'Quiet, devastatingly gentle meditation on the people we leave behind.',
      source: 'local',
    },
    {
      id: 'seed-4',
      filmId: 'parasite-2019',
      title: 'Parasite',
      year: 2019,
      watchedDate: '2026-10-08',
      rating: 5.0,
      liked: true,
      rewatch: true,
      review: 'Precision filmmaking where every floor, staircase, and comedic beat cuts deeper.',
      source: 'local',
    },
    {
      id: 'seed-5',
      filmId: 'blade-runner-2049-2017',
      title: 'Blade Runner 2049',
      year: 2017,
      watchedDate: '2026-09-14',
      rating: 5.0,
      liked: true,
      rewatch: true,
      review: 'Roger Deakins turns fog, amber dust, and rain into pure poetry.',
      source: 'local',
    },
  ],
  // Cached resolved artwork URLs (e.g. from iTunes / TMDB)
  artworkCache: {},
};

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      profile: { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) },
      settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
      userFilms: { ...DEFAULT_STATE.userFilms, ...(parsed.userFilms || {}) },
      extraFilms: parsed.extraFilms || {},
      diary: Array.isArray(parsed.diary) ? parsed.diary : structuredClone(DEFAULT_STATE.diary),
      artworkCache: parsed.artworkCache || {},
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save state to localStorage:', err);
  }
}

// ============================================================================
// IndexedDB Store for User-Uploaded Custom Posters & Backdrops (No 5MB limit)
// ============================================================================
let dbPromise = null;

function openMediaDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function saveCustomMedia(key, dataUrl) {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(dataUrl, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteCustomMedia(key) {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAllCustomMedia() {
  try {
    const db = await openMediaDB();
    return new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const map = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          map[cursor.key] = cursor.value;
          cursor.continue();
        } else {
          resolve(map);
        }
      };
      cursorReq.onerror = () => resolve({});
    });
  } catch {
    return {};
  }
}
