// ============================================================================
// GLASSBOXD — Interactive Controller, Liquid Glass Physics & Account Sync
// ============================================================================

import { STARTER_FILMS } from './catalog.js';
import {
  deleteCustomMedia,
  loadAllCustomMedia,
  loadState,
  saveCustomMedia,
  saveState,
} from './storage.js';
import {
  checkServerCapabilities,
  fetchFreeArtwork,
  fetchLetterboxdRss,
  fetchTmdbArtworkGallery,
  fetchTmdbWatchProviders,
  importLetterboxdZip,
  parseCsvText,
  searchFreeGlobalMovies,
  searchTmdbMovies,
  slugifyFilmId,
} from './api.js';
import {
  renderDiaryView,
  renderFilmDetailSheet,
  renderHomeView,
  renderLogSheet,
  renderProfileView,
  renderSearchSheet,
  renderServicesSheet,
  renderStatsView,
  renderWatchlistView,
} from './views.js';

const appMain = document.getElementById('app-main');
const floatingDock = document.getElementById('floating-dock');
const dockLens = document.getElementById('dock-lens');
const dockTabs = [...document.querySelectorAll('.dock-tab')];
const sheetOverlay = document.getElementById('sheet-overlay');
const glassSheet = document.getElementById('glass-sheet');
const sheetContent = document.getElementById('sheet-content');
const sheetGrabber = document.getElementById('sheet-grabber');
const toastEl = document.getElementById('island-toast');
const toastDot = document.getElementById('island-toast-dot');
const toastText = document.getElementById('island-toast-text');

const ctx = {
  state: loadState(),
  customMedia: {},
  tempSearchFilms: {},
  serverTmdbEnabled: false,
  ui: {
    tab: 'home',
    heroIndex: 0,
    homeServiceFilter: 'all',
    watchlistOnlyMyServices: false,
    watchlistServiceFilter: 'all',
    watchlistSort: 'default',
    activeSheet: null, // { type: 'film'|'log'|'search'|'services', filmId, showPosterStudio, liveProviders, tmdbGallery, mode }
  },
  getAllFilms() {
    const map = new Map();
    for (const f of STARTER_FILMS) map.set(f.id, f);
    for (const f of Object.values(this.state.extraFilms || {})) {
      const existing = map.get(f.id);
      map.set(f.id, existing ? { ...existing, ...f } : f);
    }
    return [...map.values()];
  },
  getFilmById(id) {
    if (this.state.extraFilms?.[id]) {
      const base = STARTER_FILMS.find((f) => f.id === id);
      return base ? { ...base, ...this.state.extraFilms[id] } : this.state.extraFilms[id];
    }
    return STARTER_FILMS.find((f) => f.id === id) || this.tempSearchFilms[id] || null;
  },
};

function persist() {
  saveState(ctx.state);
}

// ============================================================================
// DYNAMIC ISLAND TOAST
// ============================================================================
let toastTimer = null;
function showToast(message, tone = 'green') {
  toastText.textContent = message;
  toastDot.className = `island-toast-dot ${tone === 'green' ? '' : tone}`;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('visible');
  }, 2600);
}

// ============================================================================
// MORPHING DOCK LENS (Zero pointermove layout thrash — 120fps)
// ============================================================================
function positionDockLens(animateStretch = false) {
  const activeBtn = dockTabs.find((b) => b.dataset.tab === ctx.ui.tab) || dockTabs[0];
  if (!activeBtn || !dockLens) return;
  const x = activeBtn.offsetLeft - 6;
  const w = activeBtn.offsetWidth;
  if (animateStretch) {
    dockLens.classList.add('stretching');
    setTimeout(() => dockLens.classList.remove('stretching'), 180);
  }
  dockLens.style.width = `${w}px`;
  dockLens.style.transform = `translate3d(${x}px, 0, 0)`;
}

window.addEventListener('resize', () => positionDockLens(false));

// ============================================================================
// TOP HEADER SYNC
// ============================================================================
function updateTopHeader() {
  const flagEl = document.getElementById('region-flag');
  const countEl = document.getElementById('my-services-count');
  if (flagEl) flagEl.textContent = ctx.state.settings.region || 'US';
  const n = (ctx.state.settings.myServices || []).length;
  if (countEl) countEl.textContent = `${n} Service${n === 1 ? '' : 's'}`;
}

// ============================================================================
// MAIN VIEW RENDERING
// ============================================================================
function renderApp() {
  updateTopHeader();
  dockTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === ctx.ui.tab));
  positionDockLens(false);

  switch (ctx.ui.tab) {
    case 'watchlist':
      appMain.innerHTML = renderWatchlistView(ctx);
      break;
    case 'diary':
      appMain.innerHTML = renderDiaryView(ctx);
      break;
    case 'stats':
      appMain.innerHTML = renderStatsView(ctx);
      break;
    case 'profile':
      appMain.innerHTML = renderProfileView(ctx);
      bindProfileInputs();
      break;
    case 'home':
    default:
      appMain.innerHTML = renderHomeView(ctx);
      break;
  }
}

function switchTab(tab) {
  if (ctx.ui.tab === tab) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  ctx.ui.tab = tab;
  dockTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
  positionDockLens(true);
  renderApp();
  window.scrollTo(0, 0);
}

// ============================================================================
// LIQUID GLASS MODAL SHEETS (FILM DETAIL, LOG, SEARCH, SERVICES)
// ============================================================================
function openSheet(html) {
  sheetContent.innerHTML = html;
  sheetOverlay.classList.add('open');
  sheetOverlay.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  sheetContent.scrollTop = 0;
}

function closeSheet() {
  ctx.ui.activeSheet = null;
  sheetOverlay.classList.remove('open');
  sheetOverlay.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  glassSheet.style.transform = '';
}

sheetOverlay.addEventListener('click', (e) => {
  if (e.target === sheetOverlay) closeSheet();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetOverlay.classList.contains('open')) closeSheet();
});

// Swipe-to-dismiss gesture on sheet grabber
let dragStartY = null;
let dragDeltaY = 0;
sheetGrabber.addEventListener('pointerdown', (e) => {
  dragStartY = e.clientY;
  dragDeltaY = 0;
  glassSheet.style.transition = 'none';
  sheetGrabber.setPointerCapture(e.pointerId);
});
sheetGrabber.addEventListener('pointermove', (e) => {
  if (dragStartY === null) return;
  dragDeltaY = Math.max(0, e.clientY - dragStartY);
  glassSheet.style.transform = `translateY(${dragDeltaY}px)`;
});
sheetGrabber.addEventListener('pointerup', () => {
  if (dragStartY === null) return;
  glassSheet.style.transition = '';
  if (dragDeltaY > 110) {
    closeSheet();
  } else {
    glassSheet.style.transform = '';
  }
  dragStartY = null;
});

async function openFilmSheet(filmId, { showPosterStudio = false } = {}) {
  let film = ctx.getFilmById(filmId);
  if (!film) return;
  // Save film into extraFilms if it came from a temporary TMDB search
  if (ctx.tempSearchFilms[filmId] && !ctx.state.extraFilms[filmId]) {
    ctx.state.extraFilms[filmId] = film;
    persist();
  }

  const sheetState = {
    type: 'film',
    filmId,
    showPosterStudio,
    liveProviders: null,
    tmdbGallery: null,
  };
  ctx.ui.activeSheet = sheetState;
  openSheet(renderFilmDetailSheet(ctx, film, sheetState));
  bindStarScrubber();

  // If user configured a TMDB key (or server TMDB_API_KEY env var) and film has a tmdbId, fetch live Watch Providers & Posters
  const apiKey = ctx.state.settings.tmdbKey?.trim();
  const canUseTmdb = Boolean(apiKey || ctx.serverTmdbEnabled);
  if (canUseTmdb && film.tmdbId) {
    fetchTmdbWatchProviders(film.tmdbId, ctx.state.settings.region, apiKey)
      .then((providers) => {
        if (ctx.ui.activeSheet?.type === 'film' && ctx.ui.activeSheet.filmId === filmId) {
          ctx.ui.activeSheet.liveProviders = providers;
          refreshActiveFilmSheet();
        }
      })
      .catch(() => {});

    if (showPosterStudio) {
      loadTmdbGalleryForActiveSheet(film, apiKey);
    }
  }
}

function loadTmdbGalleryForActiveSheet(film, apiKey) {
  if ((!apiKey && !ctx.serverTmdbEnabled) || !film?.tmdbId) return;
  fetchTmdbArtworkGallery(film.tmdbId, apiKey)
    .then((gallery) => {
      if (ctx.ui.activeSheet?.type === 'film' && ctx.ui.activeSheet.filmId === film.id) {
        ctx.ui.activeSheet.tmdbGallery = gallery;
        refreshActiveFilmSheet();
      }
    })
    .catch(() => {});
}

function refreshActiveFilmSheet() {
  if (ctx.ui.activeSheet?.type !== 'film') return;
  const film = ctx.getFilmById(ctx.ui.activeSheet.filmId);
  if (!film) return;
  const scrollPos = sheetContent.scrollTop;
  sheetContent.innerHTML = renderFilmDetailSheet(ctx, film, ctx.ui.activeSheet);
  sheetContent.scrollTop = scrollPos;
  bindStarScrubber();
}

function openLogSheet(filmId) {
  const film = ctx.getFilmById(filmId);
  if (!film) return;
  ctx.ui.activeSheet = { type: 'log', filmId };
  openSheet(renderLogSheet(ctx, film));
  const form = document.getElementById('log-film-form');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const ratingVal = fd.get('rating') ? Number(fd.get('rating')) : null;
    const liked = fd.get('liked') === 'on';
    const rewatch = fd.get('rewatch') === 'on';
    const watchedDate = String(fd.get('watchedDate') || new Date().toISOString().slice(0, 10));
    const review = String(fd.get('review') || '').trim();

    ctx.state.diary.unshift({
      id: `log-${Date.now()}`,
      filmId: film.id,
      title: film.title,
      year: film.year,
      watchedDate,
      rating: ratingVal,
      liked,
      rewatch,
      review,
      source: 'local',
    });

    const prev = ctx.state.userFilms[film.id] || {};
    ctx.state.userFilms[film.id] = {
      ...prev,
      watched: true,
      rating: ratingVal ?? prev.rating ?? null,
      liked: liked || prev.liked || false,
      inWatchlist: false,
    };
    persist();
    closeSheet();
    renderApp();
    showToast(`Logged ${film.title} to Diary`, 'green');
  });
}

let searchDebounce = null;
function openSearchSheet(mode = 'browse') {
  ctx.ui.activeSheet = { type: 'search', mode };
  const initial = ctx.getAllFilms().slice(0, 10);
  openSheet(renderSearchSheet(ctx, '', initial, mode, false));
  bindSearchInput(mode);
}

function bindSearchInput(mode) {
  const input = document.getElementById('global-search-input');
  if (!input) return;
  setTimeout(() => input.focus(), 80);

  input.addEventListener('input', () => {
    const q = input.value.trim();
    const allLocal = ctx.getAllFilms();
    const localMatches = q
      ? allLocal.filter((f) => {
          const hay = `${f.title} ${f.director || ''} ${(f.genres || []).join(' ')} ${f.year || ''}`.toLowerCase();
          return hay.includes(q.toLowerCase());
        })
      : allLocal.slice(0, 10);

    const mount = document.getElementById('search-results-mount');
    if (mount) {
      const tempHtml = renderSearchSheet(ctx, q, localMatches, mode, false);
      const doc = new DOMParser().parseFromString(tempHtml, 'text/html');
      mount.innerHTML = doc.getElementById('search-results-mount')?.innerHTML || '';
    }

    // Always run global movie search (TMDB if key/env set, else free global iTunes cinema search — zero key needed!)
    if (q.length >= 2) {
      clearTimeout(searchDebounce);
      const apiKey = ctx.state.settings.tmdbKey?.trim();
      const useTmdb = Boolean(apiKey || ctx.serverTmdbEnabled);
      searchDebounce = setTimeout(async () => {
        try {
          const remote = useTmdb
            ? await searchTmdbMovies(q, apiKey)
            : await searchFreeGlobalMovies(q);
          remote.forEach((m) => {
            ctx.tempSearchFilms[m.id] = m;
          });
          const seen = new Set(localMatches.map((x) => x.id));
          const merged = [...localMatches, ...remote.filter((r) => !seen.has(r.id))];
          const curMount = document.getElementById('search-results-mount');
          if (curMount && document.getElementById('global-search-input')?.value.trim() === q) {
            const tempHtml = renderSearchSheet(ctx, q, merged, mode, false);
            const doc = new DOMParser().parseFromString(tempHtml, 'text/html');
            curMount.innerHTML = doc.getElementById('search-results-mount')?.innerHTML || '';
          }
        } catch {
          // Keep local results silently
        }
      }, 190);
    }
  });
}

function openServicesSheet() {
  ctx.ui.activeSheet = { type: 'services' };
  openSheet(renderServicesSheet(ctx));
  const regionSel = document.getElementById('sheet-region-select');
  regionSel?.addEventListener('change', () => {
    ctx.state.settings.region = regionSel.value;
    persist();
    renderApp();
    showToast(`Streaming region set to ${regionSel.value}`, 'blue');
  });
}

// ============================================================================
// INTERACTIVE HALF-STAR SCRUBBER (TAP OR HORIZONTAL DRAG)
// ============================================================================
function bindStarScrubber() {
  const scrubber = document.getElementById('star-scrubber');
  if (!scrubber) return;
  const filmId = scrubber.dataset.filmId;

  const computeRating = (clientX) => {
    const rect = scrubber.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const halfSteps = Math.max(1, Math.min(10, Math.ceil(rel * 10)));
    return halfSteps / 2;
  };

  let scrubbing = false;
  const applyRating = (val) => {
    const prev = ctx.state.userFilms[filmId] || {};
    ctx.state.userFilms[filmId] = { ...prev, watched: true, rating: val };
    persist();
    refreshActiveFilmSheet();
    renderApp();
  };

  scrubber.addEventListener('pointerdown', (e) => {
    scrubbing = true;
    scrubber.setPointerCapture(e.pointerId);
    const val = computeRating(e.clientX);
    const readout = document.getElementById('rating-readout');
    if (readout) readout.textContent = `${val.toFixed(1)}★`;
  });

  scrubber.addEventListener('pointermove', (e) => {
    if (!scrubbing) return;
    const val = computeRating(e.clientX);
    const readout = document.getElementById('rating-readout');
    if (readout) readout.textContent = `${val.toFixed(1)}★`;
  });

  scrubber.addEventListener('pointerup', (e) => {
    if (!scrubbing) return;
    scrubbing = false;
    const val = computeRating(e.clientX);
    applyRating(val);
    showToast(`Rated ${val.toFixed(1)}★`, 'green');
  });
}

// ============================================================================
// LETTERBOXD LIVE RSS SYNC & OFFICIAL ZIP/CSV IMPORT
// ============================================================================
async function syncLetterboxdRss(usernameInput) {
  const username = String(usernameInput || ctx.state.profile.username || '').trim().replace(/^@/, '');
  if (!username) {
    switchTab('profile');
    showToast('Enter your Letterboxd username first', 'orange');
    return;
  }

  showToast(`Syncing @${username} RSS...`, 'blue');
  try {
    const data = await fetchLetterboxdRss(username);
    ctx.state.profile.username = data.username;
    ctx.state.profile.displayName = data.username;
    ctx.state.profile.lastRssSync = new Date().toISOString();

    let addedCount = 0;
    const existingKeys = new Set(
      ctx.state.diary.map((d) => `${d.filmId}::${d.watchedDate || ''}::${d.source || ''}`)
    );

    for (const entry of data.entries || []) {
      const id = slugifyFilmId(entry.title, entry.year);
      if (!ctx.getFilmById(id)) {
        ctx.state.extraFilms[id] = {
          id,
          tmdbId: entry.tmdbId || null,
          slug: entry.slug || '',
          letterboxdUrl: entry.letterboxdUrl || '',
          title: entry.title,
          year: entry.year,
          director: 'Letterboxd RSS',
          posterUrl: entry.posterUrl || '',
          genres: [],
          palette: ['#ff8000', '#00e054', '#0b0d14'],
          providers: { stream: [], rent: [], buy: [] },
          source: 'rss',
        };
      } else if (entry.posterUrl && !ctx.state.extraFilms[id]?.posterUrl) {
        ctx.state.extraFilms[id] = {
          ...(ctx.state.extraFilms[id] || {}),
          id,
          tmdbId: entry.tmdbId || ctx.getFilmById(id)?.tmdbId || null,
          posterUrl: entry.posterUrl,
          letterboxdUrl: entry.letterboxdUrl || '',
          source: 'rss',
        };
      }

      const prev = ctx.state.userFilms[id] || {};
      ctx.state.userFilms[id] = {
        ...prev,
        watched: true,
        rating: entry.rating ?? prev.rating ?? null,
        liked: entry.liked || prev.liked || false,
      };

      const dKey = `${id}::${entry.watchedDate || ''}::rss`;
      if (!existingKeys.has(dKey)) {
        ctx.state.diary.push({
          id: `rss-${id}-${entry.watchedDate || Math.random().toString(36).slice(2, 7)}`,
          filmId: id,
          title: entry.title,
          year: entry.year,
          watchedDate: entry.watchedDate || new Date().toISOString().slice(0, 10),
          rating: entry.rating,
          liked: entry.liked,
          rewatch: entry.rewatch,
          review: entry.review || '',
          posterUrl: entry.posterUrl || '',
          source: 'rss',
        });
        existingKeys.add(dKey);
        addedCount++;
      }
    }

    persist();
    renderApp();
    showToast(`Synced ${data.entries.length} entries from @${data.username} (${addedCount} new)`, 'green');
  } catch (err) {
    showToast(err.message || 'Could not sync Letterboxd RSS', 'orange');
  }
}

function mergeImportedData(parsed) {
  if (parsed.profile?.username) {
    ctx.state.profile.username = parsed.profile.username;
    const fullName = [parsed.profile.givenName, parsed.profile.familyName].filter(Boolean).join(' ');
    if (fullName) ctx.state.profile.displayName = fullName;
    if (parsed.profile.bio) ctx.state.profile.bio = parsed.profile.bio;
  }

  const ensureFilm = (title, year, uri) => {
    const id = slugifyFilmId(title, year);
    if (!ctx.getFilmById(id)) {
      ctx.state.extraFilms[id] = {
        id,
        title,
        year,
        letterboxdUrl: uri || '',
        director: 'Imported from Letterboxd',
        genres: [],
        palette: ['#40bcf4', '#ff8000', '#090b12'],
        providers: { stream: [], rent: [], buy: [] },
        source: 'csv',
      };
    }
    return id;
  };

  let count = 0;
  for (const w of parsed.watched || []) {
    const id = ensureFilm(w.title, w.year, w.uri);
    ctx.state.userFilms[id] = { ...(ctx.state.userFilms[id] || {}), watched: true };
    count++;
  }
  for (const r of parsed.ratings || []) {
    const id = ensureFilm(r.title, r.year, r.uri);
    ctx.state.userFilms[id] = {
      ...(ctx.state.userFilms[id] || {}),
      watched: true,
      rating: r.rating ?? ctx.state.userFilms[id]?.rating ?? null,
    };
    count++;
  }
  for (const wl of parsed.watchlist || []) {
    const id = ensureFilm(wl.title, wl.year, wl.uri);
    ctx.state.userFilms[id] = { ...(ctx.state.userFilms[id] || {}), inWatchlist: true };
    count++;
  }

  const reviewLookup = new Map();
  for (const rev of parsed.reviews || []) {
    reviewLookup.set(`${rev.title.toLowerCase()}::${rev.watchedDate || ''}`, rev.review);
  }

  const existingKeys = new Set(ctx.state.diary.map((d) => `${d.filmId}::${d.watchedDate || ''}`));
  for (const d of parsed.diary || []) {
    const id = ensureFilm(d.title, d.year, d.uri);
    ctx.state.userFilms[id] = {
      ...(ctx.state.userFilms[id] || {}),
      watched: true,
      rating: d.rating ?? ctx.state.userFilms[id]?.rating ?? null,
    };
    const key = `${id}::${d.watchedDate || ''}`;
    if (!existingKeys.has(key)) {
      ctx.state.diary.push({
        id: `csv-${id}-${d.watchedDate || count}`,
        filmId: id,
        title: d.title,
        year: d.year,
        watchedDate: d.watchedDate,
        rating: d.rating,
        rewatch: Boolean(d.rewatch),
        liked: false,
        review: reviewLookup.get(`${d.title.toLowerCase()}::${d.watchedDate || ''}`) || '',
        source: 'csv',
      });
      existingKeys.add(key);
    }
    count++;
  }

  persist();
  renderApp();
  showToast(`Imported ${count} Letterboxd records!`, 'green');
}

async function handleImportFiles(fileList) {
  const files = [...(fileList || [])];
  if (!files.length) return;

  for (const file of files) {
    const lower = file.name.toLowerCase();
    try {
      if (lower.endsWith('.zip')) {
        showToast(`Importing ${file.name}...`, 'blue');
        const parsed = await importLetterboxdZip(file);
        mergeImportedData(parsed);
      } else if (lower.endsWith('.csv')) {
        const text = await file.text();
        const rows = parseCsvText(text);
        const bucket = { watched: [], ratings: [], diary: [], watchlist: [], reviews: [] };
        for (const row of rows) {
          if (!row.Name) continue;
          const year = /^\d{4}$/.test(row.Year || '') ? Number(row.Year) : null;
          const base = { title: row.Name, year, uri: row['Letterboxd URI'] || '' };
          if (lower.includes('watchlist')) {
            bucket.watchlist.push(base);
          } else if (lower.includes('diary')) {
            bucket.diary.push({
              ...base,
              watchedDate: row['Watched Date'] || row.Date || '',
              rating: row.Rating ? Number(row.Rating) : null,
              rewatch: (row.Rewatch || '').toLowerCase() === 'yes',
            });
          } else if (lower.includes('rating')) {
            bucket.ratings.push({ ...base, rating: row.Rating ? Number(row.Rating) : null });
          } else if (lower.includes('review')) {
            bucket.reviews.push({ ...base, watchedDate: row['Watched Date'] || row.Date || '', review: row.Review || '' });
          } else {
            bucket.watched.push(base);
          }
        }
        mergeImportedData(bucket);
      }
    } catch (err) {
      showToast(err.message || `Failed to import ${file.name}`, 'orange');
    }
  }
}

function bindProfileInputs() {
  const syncBtn = document.getElementById('lb-rss-sync-btn');
  const userInp = document.getElementById('lb-username-input');
  syncBtn?.addEventListener('click', () => syncLetterboxdRss(userInp?.value));
  userInp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') syncLetterboxdRss(userInp.value);
  });

  const fileInput = document.getElementById('import-file-input');
  const dropzone = document.getElementById('import-dropzone');
  fileInput?.addEventListener('change', () => handleImportFiles(fileInput.files));
  if (dropzone) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      handleImportFiles(e.dataTransfer?.files);
    });
  }

  const regionSel = document.getElementById('profile-region-select');
  regionSel?.addEventListener('change', () => {
    ctx.state.settings.region = regionSel.value;
    persist();
    updateTopHeader();
    showToast(`Region set to ${regionSel.value}`, 'blue');
  });

  const saveTmdbBtn = document.getElementById('save-tmdb-key-btn');
  const tmdbInp = document.getElementById('tmdb-key-input');
  saveTmdbBtn?.addEventListener('click', () => {
    ctx.state.settings.tmdbKey = (tmdbInp?.value || '').trim();
    persist();
    showToast(ctx.state.settings.tmdbKey ? 'TMDB API key saved locally' : 'TMDB API key cleared', 'green');
  });
}

// ============================================================================
// GLOBAL CLICK & CHANGE EVENT DELEGATION
// ============================================================================
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-tab], [data-open-film], [data-open-poster-studio], [data-home-svc], [data-hero-idx], [data-quick-watchlist], [data-go-tab], [data-open-services], [data-wl-toggle-mine], [data-wl-svc], [data-wl-reset], [data-open-search], [data-close-sheet], [data-toggle-studio], [data-act-watched], [data-act-liked], [data-act-watchlist], [data-open-log], [data-toggle-fav], [data-clear-rating], [data-pick-preset], [data-pick-poster-url], [data-pick-backdrop-url], [data-apply-poster-url], [data-reset-artwork], [data-toggle-my-svc], [data-pick-search-film]');
  if (!el) return;

  if (el.dataset.tab) return switchTab(el.dataset.tab);
  if (el.dataset.goTab) return switchTab(el.dataset.goTab);
  if (el.dataset.closeSheet) return closeSheet();
  if (el.dataset.openServices) return openServicesSheet();
  if (el.dataset.openSearch) return openSearchSheet(el.dataset.openSearch);

  if (el.dataset.openFilm) return openFilmSheet(el.dataset.openFilm);
  if (el.dataset.openPosterStudio) return openFilmSheet(el.dataset.openPosterStudio, { showPosterStudio: true });

  if (el.dataset.heroIdx !== undefined) {
    ctx.ui.heroIndex = Number(el.dataset.heroIdx);
    renderApp();
    return;
  }

  if (el.dataset.homeSvc) {
    ctx.ui.homeServiceFilter = el.dataset.homeSvc;
    renderApp();
    return;
  }

  if (el.dataset.quickWatchlist) {
    const id = el.dataset.quickWatchlist;
    const prev = ctx.state.userFilms[id] || {};
    const next = !prev.inWatchlist;
    ctx.state.userFilms[id] = { ...prev, inWatchlist: next };
    persist();
    renderApp();
    showToast(next ? 'Added to Watchlist' : 'Removed from Watchlist', 'blue');
    return;
  }

  if (el.dataset.wlToggleMine) {
    ctx.ui.watchlistOnlyMyServices = !ctx.ui.watchlistOnlyMyServices;
    renderApp();
    return;
  }

  if (el.dataset.wlSvc) {
    ctx.ui.watchlistServiceFilter = el.dataset.wlSvc;
    renderApp();
    return;
  }

  if (el.dataset.wlReset) {
    ctx.ui.watchlistOnlyMyServices = false;
    ctx.ui.watchlistServiceFilter = 'all';
    renderApp();
    return;
  }

  if (el.dataset.toggleStudio) {
    if (ctx.ui.activeSheet?.type === 'film') {
      ctx.ui.activeSheet.showPosterStudio = !ctx.ui.activeSheet.showPosterStudio;
      refreshActiveFilmSheet();
      const film = ctx.getFilmById(el.dataset.toggleStudio);
      if (ctx.ui.activeSheet.showPosterStudio && ctx.state.settings.tmdbKey && !ctx.ui.activeSheet.tmdbGallery) {
        loadTmdbGalleryForActiveSheet(film, ctx.state.settings.tmdbKey);
      }
      if (ctx.ui.activeSheet.showPosterStudio) {
        setTimeout(() => {
          document.getElementById('poster-studio-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
    }
    return;
  }

  if (el.dataset.actWatched) {
    const id = el.dataset.actWatched;
    const prev = ctx.state.userFilms[id] || {};
    ctx.state.userFilms[id] = { ...prev, watched: !prev.watched };
    persist();
    refreshActiveFilmSheet();
    renderApp();
    showToast(ctx.state.userFilms[id].watched ? 'Marked as Watched' : 'Removed Watched', 'green');
    return;
  }

  if (el.dataset.actLiked) {
    const id = el.dataset.actLiked;
    const prev = ctx.state.userFilms[id] || {};
    ctx.state.userFilms[id] = { ...prev, liked: !prev.liked };
    persist();
    refreshActiveFilmSheet();
    renderApp();
    showToast(ctx.state.userFilms[id].liked ? 'Liked film ♥' : 'Removed Like', 'orange');
    return;
  }

  if (el.dataset.actWatchlist) {
    const id = el.dataset.actWatchlist;
    const prev = ctx.state.userFilms[id] || {};
    ctx.state.userFilms[id] = { ...prev, inWatchlist: !prev.inWatchlist };
    persist();
    refreshActiveFilmSheet();
    renderApp();
    showToast(ctx.state.userFilms[id].inWatchlist ? 'Saved to Watchlist' : 'Removed from Watchlist', 'blue');
    return;
  }

  if (el.dataset.openLog) return openLogSheet(el.dataset.openLog);

  if (el.dataset.toggleFav) {
    const id = el.dataset.toggleFav;
    const favs = [...(ctx.state.profile.favoriteFour || [])];
    const idx = favs.indexOf(id);
    if (idx >= 0) {
      favs.splice(idx, 1);
      showToast('Removed from Favorite Four', 'orange');
    } else {
      favs.unshift(id);
      if (favs.length > 4) favs.pop();
      showToast('Pinned to Favorite Four ★', 'green');
    }
    ctx.state.profile.favoriteFour = favs;
    persist();
    refreshActiveFilmSheet();
    renderApp();
    return;
  }

  if (el.dataset.clearRating) {
    const id = el.dataset.clearRating;
    if (ctx.state.userFilms[id]) ctx.state.userFilms[id].rating = null;
    persist();
    refreshActiveFilmSheet();
    renderApp();
    showToast('Rating cleared', 'blue');
    return;
  }

  // Custom Poster & Backdrop Studio actions
  if (el.dataset.pickPreset) {
    const id = el.dataset.filmId;
    const preset = el.dataset.pickPreset;
    delete ctx.customMedia[`poster:${id}`];
    await deleteCustomMedia(`poster:${id}`).catch(() => {});
    ctx.state.userFilms[id] = { ...(ctx.state.userFilms[id] || {}), customPoster: `preset:${preset}` };
    persist();
    refreshActiveFilmSheet();
    renderApp();
    showToast(`Applied ${preset} edition poster ✦`, 'green');
    return;
  }

  if (el.dataset.pickPosterUrl) {
    const id = el.dataset.filmId;
    delete ctx.customMedia[`poster:${id}`];
    await deleteCustomMedia(`poster:${id}`).catch(() => {});
    ctx.state.userFilms[id] = { ...(ctx.state.userFilms[id] || {}), customPoster: el.dataset.pickPosterUrl };
    persist();
    refreshActiveFilmSheet();
    renderApp();
    showToast('Custom poster applied ✦', 'green');
    return;
  }

  if (el.dataset.pickBackdropUrl) {
    const id = el.dataset.filmId;
    delete ctx.customMedia[`backdrop:${id}`];
    await deleteCustomMedia(`backdrop:${id}`).catch(() => {});
    ctx.state.userFilms[id] = { ...(ctx.state.userFilms[id] || {}), customBackdrop: el.dataset.pickBackdropUrl };
    persist();
    refreshActiveFilmSheet();
    renderApp();
    showToast('Custom backdrop applied ✦', 'green');
    return;
  }

  if (el.dataset.applyPosterUrl) {
    const id = el.dataset.applyPosterUrl;
    const url = document.getElementById('custom-poster-url-input')?.value?.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      showToast('Enter a valid https:// image URL', 'orange');
      return;
    }
    delete ctx.customMedia[`poster:${id}`];
    await deleteCustomMedia(`poster:${id}`).catch(() => {});
    ctx.state.userFilms[id] = { ...(ctx.state.userFilms[id] || {}), customPoster: url };
    persist();
    refreshActiveFilmSheet();
    renderApp();
    showToast('Custom poster URL saved ✦', 'green');
    return;
  }

  if (el.dataset.resetArtwork) {
    const id = el.dataset.resetArtwork;
    delete ctx.customMedia[`poster:${id}`];
    delete ctx.customMedia[`backdrop:${id}`];
    await deleteCustomMedia(`poster:${id}`).catch(() => {});
    await deleteCustomMedia(`backdrop:${id}`).catch(() => {});
    if (ctx.state.userFilms[id]) {
      delete ctx.state.userFilms[id].customPoster;
      delete ctx.state.userFilms[id].customBackdrop;
    }
    persist();
    refreshActiveFilmSheet();
    renderApp();
    showToast('Restored default artwork', 'blue');
    return;
  }

  if (el.dataset.toggleMySvc) {
    const svc = el.dataset.toggleMySvc;
    const list = new Set(ctx.state.settings.myServices || []);
    if (list.has(svc)) list.delete(svc);
    else list.add(svc);
    ctx.state.settings.myServices = [...list];
    persist();
    renderApp();
    if (ctx.ui.activeSheet?.type === 'services') openServicesSheet();
    return;
  }

  if (el.dataset.pickSearchFilm) {
    const id = el.dataset.pickSearchFilm;
    const mode = el.dataset.searchMode;
    if (ctx.tempSearchFilms[id] && !ctx.state.extraFilms[id]) {
      ctx.state.extraFilms[id] = ctx.tempSearchFilms[id];
      persist();
    }
    if (mode === 'log') openLogSheet(id);
    else openFilmSheet(id);
    return;
  }
});

// Handle Watchlist Sort & Custom Poster/Backdrop File Uploads
document.addEventListener('change', async (e) => {
  if (e.target.id === 'watchlist-sort') {
    ctx.ui.watchlistSort = e.target.value;
    renderApp();
    return;
  }

  const mediaType = e.target.dataset?.uploadMedia;
  if (mediaType && e.target.files?.[0]) {
    const filmId = e.target.dataset.filmId;
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      const key = `${mediaType}:${filmId}`;
      ctx.customMedia[key] = dataUrl;
      await saveCustomMedia(key, dataUrl).catch(() => {});
      persist();
      refreshActiveFilmSheet();
      renderApp();
      showToast(`Uploaded custom ${mediaType} ✦`, 'green');
    };
    reader.readAsDataURL(file);
  }
});

// Static header & dock orb bindings
document.getElementById('brand-btn')?.addEventListener('click', () => switchTab('home'));
document.getElementById('services-quick-btn')?.addEventListener('click', () => openServicesSheet());
document.getElementById('sync-quick-btn')?.addEventListener('click', () => syncLetterboxdRss());
document.getElementById('dock-search-orb')?.addEventListener('click', () => openSearchSheet('browse'));

// ============================================================================
// BACKGROUND OFFICIAL POSTER ENRICHMENT (IN-PLACE IMAGE PATCH, ZERO RE-RENDER)
// ============================================================================
async function enrichOfficialPosters() {
  if (!ctx.state.settings.autoArtwork) return;
  const targets = STARTER_FILMS.filter((f) => !ctx.state.artworkCache[f.id]?.posterUrl);
  if (!targets.length) return;

  const batchSize = 5;
  let updated = false;
  for (let i = 0; i < targets.length; i += batchSize) {
    const batch = targets.slice(i, i + batchSize);
    await Promise.allSettled(
      batch.map(async (film) => {
        const art = await fetchFreeArtwork(film.title, film.year);
        if (art?.posterUrl) {
          ctx.state.artworkCache[film.id] = art;
          updated = true;
          // Patch matching poster <img> elements in-place without rebuilding DOM
          const uf = ctx.state.userFilms[film.id];
          if (!ctx.customMedia[`poster:${film.id}`] && !uf?.customPoster) {
            document.querySelectorAll(`img[data-poster-img="${film.id}"]`).forEach((img) => {
              img.src = art.posterUrl;
            });
          }
        }
      })
    );
  }
  if (updated) persist();
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
async function boot() {
  ctx.customMedia = await loadAllCustomMedia();
  renderApp();
  requestAnimationFrame(() => positionDockLens(false));

  // Detect if server has TMDB_API_KEY env var configured
  checkServerCapabilities().then((caps) => {
    ctx.serverTmdbEnabled = Boolean(caps.serverTmdbEnabled);
  });

  // Enrich starter catalog with real official posters in parallel (in-place DOM patch, no full re-render!)
  enrichOfficialPosters();

  // Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

boot();
