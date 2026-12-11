// ============================================================================
// GLASSBOXD — View & Sheet Renderers (Pure AMOLED + iOS 27 Liquid Glass)
// ============================================================================

import {
  ART_PRESETS,
  REGIONS,
  STREAMING_SERVICES,
  generateArtBackdrop,
  generateArtPoster,
} from './catalog.js';
import { getLetterboxdUrl } from './api.js';

export function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatStars(rating) {
  if (rating == null || rating <= 0) return '';
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5 ? '½' : '';
  return '★'.repeat(full) + half;
}

export function getFilmPoster(ctx, film) {
  const mediaKey = `poster:${film.id}`;
  if (ctx.customMedia[mediaKey]) return ctx.customMedia[mediaKey];
  const uf = ctx.state.userFilms[film.id];
  if (uf?.customPoster) {
    if (uf.customPoster.startsWith('preset:')) {
      return generateArtPoster(film, uf.customPoster.slice(7));
    }
    return uf.customPoster;
  }
  if (film.posterUrl) return film.posterUrl;
  if (ctx.state.artworkCache[film.id]?.posterUrl) return ctx.state.artworkCache[film.id].posterUrl;
  return generateArtPoster(film, 'obsidian');
}

export function getFilmBackdrop(ctx, film) {
  const mediaKey = `backdrop:${film.id}`;
  if (ctx.customMedia[mediaKey]) return ctx.customMedia[mediaKey];
  const uf = ctx.state.userFilms[film.id];
  if (uf?.customBackdrop) return uf.customBackdrop;
  if (film.backdropUrl) return film.backdropUrl;
  return generateArtBackdrop(film);
}

export function hasCustomArtwork(ctx, filmId) {
  const uf = ctx.state.userFilms[filmId];
  return Boolean(
    ctx.customMedia[`poster:${filmId}`] ||
      ctx.customMedia[`backdrop:${filmId}`] ||
      uf?.customPoster ||
      uf?.customBackdrop
  );
}

export function getMatchingServices(ctx, film) {
  const my = ctx.state.settings.myServices || [];
  const stream = film.providers?.stream || [];
  return stream.filter((id) => my.includes(id));
}

export function renderPosterCard(ctx, film, { compact = false } = {}) {
  const poster = getFilmPoster(ctx, film);
  const uf = ctx.state.userFilms[film.id] || {};
  const isCustom = hasCustomArtwork(ctx, film.id);
  const matches = getMatchingServices(ctx, film);
  const streamIds = film.providers?.stream || [];
  const fallbackPoster = generateArtPoster(film, 'obsidian');

  const miniBadges = streamIds
    .slice(0, 3)
    .map((sid) => {
      const svc = STREAMING_SERVICES[sid];
      if (!svc) return '';
      return `<span class="provider-mini" style="background:${svc.color}" title="${esc(svc.name)}">${esc(svc.short)}</span>`;
    })
    .join('');

  return `
    <article class="poster-card" data-open-film="${esc(film.id)}">
      <div class="poster-frame">
        <img data-poster-img="${esc(film.id)}" src="${esc(poster)}" alt="${esc(film.title)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${fallbackPoster}'" />
        <div class="poster-badges-top">
          ${isCustom ? `<span class="poster-chip custom">✦ Custom</span>` : `<span></span>`}
          ${matches.length ? `<span class="poster-chip stream-match">Stream</span>` : ''}
        </div>
        ${
          !compact && (miniBadges || uf.inWatchlist)
            ? `<div class="poster-badges-bottom">
                 <div class="provider-mini-stack">${miniBadges}</div>
                 ${uf.inWatchlist ? `<span class="poster-chip" title="In Watchlist">★ List</span>` : ''}
               </div>`
            : ''
        }
      </div>
      ${
        !compact
          ? `<div class="poster-title">${esc(film.title)}</div>
             <div class="poster-sub tabular">
               <span>${film.year || '—'}</span>
               ${
                 uf.rating
                   ? `<span class="star-inline">${formatStars(uf.rating)}</span>`
                   : film.avgRating
                   ? `<span>★ ${film.avgRating.toFixed(1)}</span>`
                   : ''
               }
             </div>`
          : ''
      }
    </article>
  `;
}

// ============================================================================
// 1. HOME / DISCOVER VIEW
// ============================================================================
export function renderHomeView(ctx) {
  const films = ctx.getAllFilms();
  const featured = films.filter((f) => f.featured);
  const heroList = featured.length ? featured : films.slice(0, 4);
  const heroIdx = ctx.ui.heroIndex % heroList.length;
  const hero = heroList[heroIdx];
  const heroUf = ctx.state.userFilms[hero.id] || {};
  const heroStream = (hero.providers?.stream || [])
    .map((id) => STREAMING_SERVICES[id]?.name)
    .filter(Boolean)
    .slice(0, 2)
    .join(' • ');

  const activeSvc = ctx.ui.homeServiceFilter;
  const myServices = ctx.state.settings.myServices || [];

  const filteredFilms = films.filter((f) => {
    const stream = f.providers?.stream || [];
    if (activeSvc === 'my') return stream.some((id) => myServices.includes(id));
    if (activeSvc === 'all') return true;
    return stream.includes(activeSvc);
  });

  const onMyServices = films.filter((f) => (f.providers?.stream || []).some((id) => myServices.includes(id)));
  const rssFilms = films.filter((f) => f.source === 'rss');

  const servicePills = [
    `<button class="glass-pill ${activeSvc === 'all' ? 'active' : ''}" data-home-svc="all">All Cinema</button>`,
    `<button class="glass-pill ${activeSvc === 'my' ? 'active' : ''}" data-home-svc="my"><span class="service-dot" style="background:var(--accent-green)"></span>On My Services (${onMyServices.length})</button>`,
    ...Object.values(STREAMING_SERVICES)
      .slice(0, 8)
      .map(
        (svc) => `
      <button class="glass-pill ${activeSvc === svc.id ? 'active' : ''}" data-home-svc="${svc.id}">
        <span class="service-dot" style="background:${svc.color}"></span>
        ${esc(svc.name)}
      </button>`
      ),
  ].join('');

  return `
    <div class="view-enter">
      <!-- Full-bleed AMOLED Backdrop Hero -->
      <section class="hero-stage">
        <img class="hero-backdrop" src="${esc(getFilmBackdrop(ctx, hero))}" alt="" />
        <div class="hero-vignette"></div>
        <div class="hero-content">
          <div class="hero-eyebrow liquid-glass">
            <span class="service-dot" style="background:var(--accent-green)"></span>
            ${heroStream ? `Streaming on ${esc(heroStream)}` : 'Featured Cinema'}
          </div>
          <h1 class="hero-title">${esc(hero.title)}</h1>
          <div class="hero-meta tabular">
            <span>${hero.year || ''}</span>
            <span class="hero-meta-dot"></span>
            <span>${esc(hero.director || '')}</span>
            ${hero.runtime ? `<span class="hero-meta-dot"></span><span>${hero.runtime}m</span>` : ''}
            ${hero.avgRating ? `<span class="hero-meta-dot"></span><span style="color:var(--accent-green)">★ ${hero.avgRating.toFixed(1)}</span>` : ''}
          </div>
          <p class="hero-overview">${esc(hero.overview || hero.tagline || '')}</p>
          <div class="hero-actions">
            <button class="glass-pill primary" data-open-film="${esc(hero.id)}">
              Where to Watch &amp; Details
            </button>
            <button class="glass-pill" data-quick-watchlist="${esc(hero.id)}">
              ${heroUf.inWatchlist ? '✓ In Watchlist' : '+ Watchlist'}
            </button>
            <button class="glass-pill" data-open-poster-studio="${esc(hero.id)}">
              ✦ Custom Poster
            </button>
          </div>
          <div class="hero-dots">
            ${heroList
              .map(
                (_, i) =>
                  `<button class="hero-dot-btn ${i === heroIdx ? 'active' : ''}" data-hero-idx="${i}" aria-label="Featured film ${i + 1}"></button>`
              )
              .join('')}
          </div>
        </div>
      </section>

      <!-- Streaming Service Liquid Glass Filter Strip -->
      <section class="section-block">
        <div class="section-header">
          <div>
            <h2 class="section-title">Filter by Streaming Service</h2>
            <p class="section-subtitle">Region: ${esc(ctx.state.settings.region)} • Unlocked streaming discovery without paywalls</p>
          </div>
        </div>
        <div class="filter-strip hide-scrollbar">
          ${servicePills}
        </div>
      </section>

      ${
        activeSvc !== 'all'
          ? `
        <section class="section-block">
          <div class="section-header">
            <div>
              <h2 class="section-title">${
                activeSvc === 'my'
                  ? 'Available on Your Services'
                  : `Streaming on ${esc(STREAMING_SERVICES[activeSvc]?.name || activeSvc)}`
              }</h2>
              <p class="section-subtitle">${filteredFilms.length} film${filteredFilms.length === 1 ? '' : 's'} matching</p>
            </div>
          </div>
          ${
            filteredFilms.length
              ? `<div class="poster-grid">${filteredFilms.map((f) => renderPosterCard(ctx, f)).join('')}</div>`
              : `<div class="empty-state liquid-glass"><h3>No matches on this service</h3><p>Try adding more services or connecting a free TMDB API key in Account for live global streaming lookup.</p></div>`
          }
        </section>`
          : `
        ${
          rssFilms.length
            ? `
          <section class="section-block">
            <div class="section-header">
              <div>
                <h2 class="section-title">From @${esc(ctx.state.profile.username)} on Letterboxd</h2>
                <p class="section-subtitle">Synced via your public Letterboxd RSS feed</p>
              </div>
              <button class="glass-pill" data-go-tab="diary">View Diary</button>
            </div>
            <div class="poster-row hide-scrollbar">
              ${rssFilms.slice(0, 12).map((f) => renderPosterCard(ctx, f)).join('')}
            </div>
          </section>`
            : ''
        }

        <section class="section-block">
          <div class="section-header">
            <div>
              <h2 class="section-title">Streamable on Your Services</h2>
              <p class="section-subtitle">Instant matches across ${myServices.map((id) => STREAMING_SERVICES[id]?.name).filter(Boolean).join(', ') || 'none selected'}</p>
            </div>
            <button class="glass-pill" data-open-services="1">Edit Services</button>
          </div>
          <div class="poster-row hide-scrollbar">
            ${(onMyServices.length ? onMyServices : films.slice(0, 8)).map((f) => renderPosterCard(ctx, f)).join('')}
          </div>
        </section>

        <section class="section-block">
          <div class="section-header">
            <div>
              <h2 class="section-title">Acclaimed &amp; Trending</h2>
              <p class="section-subtitle">Tap any poster to see Where to Watch or swap custom artwork</p>
            </div>
          </div>
          <div class="poster-grid">
            ${films.map((f) => renderPosterCard(ctx, f)).join('')}
          </div>
        </section>`
      }
    </div>
  `;
}

// ============================================================================
// 2. WATCHLIST VIEW (WITH PRO-STYLE STREAMING FILTER)
// ============================================================================
export function renderWatchlistView(ctx) {
  const films = ctx.getAllFilms().filter((f) => ctx.state.userFilms[f.id]?.inWatchlist);
  const myServices = ctx.state.settings.myServices || [];
  const onlyStreamable = ctx.ui.watchlistOnlyMyServices;
  const serviceFilter = ctx.ui.watchlistServiceFilter;
  const sortBy = ctx.ui.watchlistSort;

  const streamableCount = films.filter((f) => (f.providers?.stream || []).some((id) => myServices.includes(id))).length;

  let list = films.filter((f) => {
    const stream = f.providers?.stream || [];
    if (onlyStreamable && !stream.some((id) => myServices.includes(id))) return false;
    if (serviceFilter !== 'all' && !stream.includes(serviceFilter)) return false;
    return true;
  });

  if (sortBy === 'rating') list.sort((a, b) => (b.avgRating || 0) - (a.avgRating || 0));
  else if (sortBy === 'year') list.sort((a, b) => (b.year || 0) - (a.year || 0));
  else if (sortBy === 'runtime') list.sort((a, b) => (a.runtime || 999) - (b.runtime || 999));

  return `
    <div class="page-pad view-enter">
      <div class="section-header">
        <div>
          <h1 style="font-size:30px;font-weight:800;letter-spacing:-0.03em">Watchlist</h1>
          <p class="section-subtitle tabular">${films.length} saved • ${streamableCount} streaming on your services right now</p>
        </div>
        <select class="glass-input" id="watchlist-sort" style="width:auto;padding:9px 14px;border-radius:99px;font-size:13px">
          <option value="default" ${sortBy === 'default' ? 'selected' : ''}>Recently Added</option>
          <option value="rating" ${sortBy === 'rating' ? 'selected' : ''}>Highest Rated</option>
          <option value="year" ${sortBy === 'year' ? 'selected' : ''}>Newest First</option>
          <option value="runtime" ${sortBy === 'runtime' ? 'selected' : ''}>Shortest Runtime</option>
        </select>
      </div>

      <div class="filter-strip hide-scrollbar" style="margin-bottom:16px">
        <button class="glass-pill ${onlyStreamable ? 'primary' : ''}" data-wl-toggle-mine="1">
          <span class="service-dot" style="background:var(--accent-green)"></span>
          Streamable Now (${streamableCount})
        </button>
        <button class="glass-pill ${serviceFilter === 'all' ? 'active' : ''}" data-wl-svc="all">Any Service</button>
        ${Object.values(STREAMING_SERVICES)
          .slice(0, 7)
          .map(
            (svc) => `
          <button class="glass-pill ${serviceFilter === svc.id ? 'active' : ''}" data-wl-svc="${svc.id}">
            <span class="service-dot" style="background:${svc.color}"></span>
            ${esc(svc.name)}
          </button>`
          )
          .join('')}
      </div>

      ${
        list.length
          ? `<div class="poster-grid">${list.map((f) => renderPosterCard(ctx, f)).join('')}</div>`
          : `<div class="empty-state liquid-glass">
               <h3>No watchlist films match this filter</h3>
               <p>Clear your streaming filter, add films from Discover, or import your Letterboxd watchlist.csv in Account.</p>
               <button class="glass-pill primary" data-wl-reset="1">Show All Watchlist</button>
             </div>`
      }
    </div>
  `;
}

// ============================================================================
// 3. DIARY TIMELINE VIEW
// ============================================================================
export function renderDiaryView(ctx) {
  const entries = [...ctx.state.diary].sort((a, b) => (b.watchedDate || '').localeCompare(a.watchedDate || ''));

  const groups = new Map();
  for (const entry of entries) {
    const d = entry.watchedDate || 'Unknown';
    const key = d.length >= 7 ? d.slice(0, 7) : 'Undated';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }

  const formatMonthHeading = (ym) => {
    if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
    const [y, m] = ym.split('-');
    const date = new Date(Number(y), Number(m) - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  let bodyHtml = '';
  for (const [ym, items] of groups.entries()) {
    bodyHtml += `<div class="diary-month-heading">${esc(formatMonthHeading(ym))}</div><div class="diary-list">`;
    for (const item of items) {
      const film = ctx.getFilmById(item.filmId) || {
        id: item.filmId,
        title: item.title,
        year: item.year,
        posterUrl: item.posterUrl,
      };
      const poster = getFilmPoster(ctx, film);
      const fallback = generateArtPoster(film, 'obsidian');
      const parts = (item.watchedDate || '').split('-');
      const day = parts[2] || '—';
      const mon = parts[1] ? monthNames[Number(parts[1]) - 1] || '' : '';

      bodyHtml += `
        <article class="diary-row liquid-glass" data-open-film="${esc(film.id)}">
          <div class="diary-date-box tabular">
            <span class="diary-day">${esc(day)}</span>
            <span class="diary-mon">${esc(mon)}</span>
          </div>
          <img class="diary-thumb" src="${esc(poster)}" alt="${esc(item.title)}" onerror="this.onerror=null;this.src='${fallback}'" />
          <div class="diary-info">
            <div class="diary-film-title">${esc(item.title)} <span style="color:var(--text-tertiary);font-weight:500">${item.year || ''}</span></div>
            <div class="diary-meta-line">
              ${item.rating ? `<span class="star-inline">${formatStars(item.rating)}</span>` : ''}
              ${item.liked ? `<span style="color:var(--accent-orange)">♥ Liked</span>` : ''}
              ${item.rewatch ? `<span style="color:var(--accent-blue)">↻ Rewatch</span>` : ''}
              ${item.source === 'rss' ? `<span class="mini-tag" style="padding:2px 7px;font-size:10px">RSS</span>` : ''}
              ${item.source === 'csv' ? `<span class="mini-tag" style="padding:2px 7px;font-size:10px">Import</span>` : ''}
            </div>
            ${item.review ? `<p class="diary-review-snippet">${esc(item.review)}</p>` : ''}
          </div>
        </article>
      `;
    }
    bodyHtml += `</div>`;
  }

  return `
    <div class="page-pad view-enter">
      <div class="section-header">
        <div>
          <h1 style="font-size:30px;font-weight:800;letter-spacing:-0.03em">Diary</h1>
          <p class="section-subtitle tabular">${entries.length} logged viewings • RSS + CSV + local logs</p>
        </div>
        <button class="glass-pill primary" data-open-search="log">+ Log Film</button>
      </div>
      ${
        entries.length
          ? bodyHtml
          : `<div class="empty-state liquid-glass"><h3>Your diary is empty</h3><p>Connect your Letterboxd username in Account to pull your RSS feed, or tap + Log Film.</p></div>`
      }
    </div>
  `;
}

// ============================================================================
// 4. STATS & ANALYTICS VIEW (PRO-STYLE LOCAL COMPUTATION)
// ============================================================================
export function renderStatsView(ctx) {
  const allFilms = ctx.getAllFilms();
  const watchedFilms = allFilms.filter((f) => ctx.state.userFilms[f.id]?.watched);
  const ratedFilms = allFilms.filter((f) => (ctx.state.userFilms[f.id]?.rating || 0) > 0);
  const watchlistFilms = allFilms.filter((f) => ctx.state.userFilms[f.id]?.inWatchlist);
  const myServices = ctx.state.settings.myServices || [];
  const streamableWl = watchlistFilms.filter((f) => (f.providers?.stream || []).some((id) => myServices.includes(id))).length;

  const totalHours = Math.round(
    watchedFilms.reduce((sum, f) => sum + (f.runtime || 115), 0) / 60
  );
  const avgRating = ratedFilms.length
    ? (ratedFilms.reduce((sum, f) => sum + ctx.state.userFilms[f.id].rating, 0) / ratedFilms.length).toFixed(2)
    : '—';
  const streamPct = watchlistFilms.length ? Math.round((streamableWl / watchlistFilms.length) * 100) : 0;

  // Rating Distribution (0.5 to 5.0)
  const buckets = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  const ratingCounts = buckets.map((b) => ({
    val: b,
    count: ratedFilms.filter((f) => Math.abs(ctx.state.userFilms[f.id].rating - b) < 0.01).length,
  }));
  const maxRatingCount = Math.max(1, ...ratingCounts.map((r) => r.count));

  // Decades Breakdown
  const decMap = new Map();
  for (const f of watchedFilms) {
    if (!f.year) continue;
    const dec = Math.floor(f.year / 10) * 10;
    decMap.set(dec, (decMap.get(dec) || 0) + 1);
  }
  const decades = [...decMap.entries()].sort((a, b) => a[0] - b[0]);
  const maxDecCount = Math.max(1, ...decades.map((d) => d[1]));

  // Genre Breakdown
  const genreMap = new Map();
  for (const f of watchedFilms) {
    for (const g of f.genres || []) {
      genreMap.set(g, (genreMap.get(g) || 0) + 1);
    }
  }
  const topGenres = [...genreMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxGenre = Math.max(1, ...(topGenres.map((g) => g[1])));

  return `
    <div class="page-pad view-enter">
      <div class="section-header">
        <div>
          <h1 style="font-size:30px;font-weight:800;letter-spacing:-0.03em">Cinema Stats</h1>
          <p class="section-subtitle">All-time analytics computed locally from your synced history</p>
        </div>
      </div>

      <div class="kpi-grid tabular">
        <div class="kpi-card liquid-glass">
          <div class="kpi-value">${watchedFilms.length}</div>
          <div class="kpi-label">Films Watched</div>
        </div>
        <div class="kpi-card liquid-glass">
          <div class="kpi-value">${totalHours}<span style="font-size:17px;color:var(--text-tertiary)">h</span></div>
          <div class="kpi-label">Watch Time</div>
        </div>
        <div class="kpi-card liquid-glass">
          <div class="kpi-value" style="color:var(--accent-green)">${avgRating}</div>
          <div class="kpi-label">Avg Rating (${ratedFilms.length})</div>
        </div>
        <div class="kpi-card liquid-glass">
          <div class="kpi-value" style="color:var(--accent-blue)">${streamPct}%</div>
          <div class="kpi-label">Watchlist Streamable</div>
        </div>
      </div>

      <section class="glass-card liquid-glass">
        <div class="card-label-row">
          <span class="card-label">Rating Distribution</span>
          <span class="mini-tag tabular">0.5★ – 5.0★</span>
        </div>
        <div class="histogram tabular">
          ${ratingCounts
            .map((r) => {
              const pct = r.count ? Math.max(10, Math.round((r.count / maxRatingCount) * 100)) : 4;
              return `
                <div class="hist-col">
                  <span class="hist-count">${r.count || ''}</span>
                  <div class="hist-bar-track">
                    <div class="hist-bar" style="height:${pct}%;opacity:${r.count ? 1 : 0.2}"></div>
                  </div>
                  <span class="hist-label">${r.val}</span>
                </div>`;
            })
            .join('')}
        </div>
      </section>

      <section class="glass-card liquid-glass">
        <div class="card-label-row">
          <span class="card-label">Films by Decade</span>
          <span class="mini-tag tabular">${decades.length} Eras</span>
        </div>
        ${
          decades.length
            ? `<div class="histogram tabular" style="grid-template-columns:repeat(${decades.length}, 1fr);height:130px">
                ${decades
                  .map(([dec, count]) => {
                    const pct = Math.max(14, Math.round((count / maxDecCount) * 100));
                    return `
                      <div class="hist-col">
                        <span class="hist-count">${count}</span>
                        <div class="hist-bar-track">
                          <div class="hist-bar blue" style="height:${pct}%"></div>
                        </div>
                        <span class="hist-label">${dec}s</span>
                      </div>`;
                  })
                  .join('')}
              </div>`
            : `<p style="color:var(--text-tertiary);font-size:13px">Import or log films with release years to see your decade breakdown.</p>`
        }
      </section>

      <section class="glass-card liquid-glass">
        <div class="card-label-row">
          <span class="card-label">Top Genres</span>
        </div>
        ${
          topGenres.length
            ? `<div class="genre-bars tabular">
                ${topGenres
                  .map(
                    ([name, count]) => `
                  <div class="genre-bar-row">
                    <span class="genre-bar-name">${esc(name)}</span>
                    <div class="genre-bar-track">
                      <div class="genre-bar-fill" style="width:${Math.round((count / maxGenre) * 100)}%"></div>
                    </div>
                    <span class="genre-bar-num">${count}</span>
                  </div>`
                  )
                  .join('')}
              </div>`
            : `<p style="color:var(--text-tertiary);font-size:13px">Watch films from Discover or TMDB to populate genre analytics.</p>`
        }
      </section>
    </div>
  `;
}

// ============================================================================
// 5. ACCOUNT / LETTERBOXD SYNC / FAVORITE FOUR / SETTINGS VIEW
// ============================================================================
export function renderProfileView(ctx) {
  const { profile, settings } = ctx.state;
  const favFilms = (profile.favoriteFour || []).map((id) => ctx.getFilmById(id)).filter(Boolean);
  const bannerFilm = favFilms[0] || ctx.getAllFilms()[0];
  const initials = (profile.username || profile.displayName || 'G').slice(0, 2).toUpperCase();
  const customCount = Object.keys(ctx.customMedia).length + Object.values(ctx.state.userFilms).filter((u) => u.customPoster || u.customBackdrop).length;

  return `
    <div class="page-pad view-enter">
      <!-- Profile Banner with Patron-Style Ambient Backdrop -->
      <section class="profile-banner liquid-glass">
        ${bannerFilm ? `<img class="profile-banner-bg" src="${esc(getFilmBackdrop(ctx, bannerFilm))}" alt="" />` : ''}
        <div class="profile-banner-fade"></div>
        <div class="profile-header">
          <div class="profile-avatar">${esc(initials)}</div>
          <div style="flex:1;min-width:0">
            <h1 style="font-size:24px;font-weight:800;letter-spacing:-0.025em">
              ${profile.username ? `@${esc(profile.username)}` : esc(profile.displayName)}
            </h1>
            <p style="font-size:13px;color:var(--text-secondary);margin-top:3px">${esc(profile.bio)}</p>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:9px">
              <span class="mini-tag">${Object.values(ctx.state.userFilms).filter((u) => u.watched).length} Watched</span>
              <span class="mini-tag">${ctx.state.diary.length} Diary</span>
              <span class="mini-tag" style="color:#df9eff">${customCount} Custom Artworks</span>
              ${
                profile.username
                  ? `<a class="mini-tag" href="https://letterboxd.com/${encodeURIComponent(profile.username)}/" target="_blank" rel="noopener" style="color:var(--accent-blue);text-decoration:none">Open Letterboxd ↗</a>`
                  : ''
              }
            </div>
          </div>
        </div>
      </section>

      <!-- Favorite Four Showcase -->
      <section class="glass-card liquid-glass">
        <div class="card-label-row">
          <span class="card-label">Favorite Four</span>
          <span style="font-size:11.5px;color:var(--text-tertiary)">Tap any film → swap Custom Poster or Pin to Favorites</span>
        </div>
        <div class="fav-four-grid">
          ${favFilms.slice(0, 4).map((f) => renderPosterCard(ctx, f, { compact: true })).join('')}
        </div>
      </section>

      <!-- 1. Connect Letterboxd Account (Live RSS Sync) -->
      <section class="glass-card liquid-glass">
        <div class="card-label-row">
          <span class="card-label">Connect Letterboxd Account (Live RSS)</span>
          ${
            profile.lastRssSync
              ? `<span class="mini-tag" style="color:var(--accent-green)">Synced</span>`
              : `<span class="mini-tag">Public Feed</span>`
          }
        </div>
        <p style="font-size:13px;color:var(--text-secondary);line-height:1.48;margin-bottom:12px">
          Enter your Letterboxd username to pull your latest diary logs, half-star ratings, likes, reviews, and posters directly from your public RSS feed.
        </p>
        <div style="display:flex;gap:8px">
          <input id="lb-username-input" class="glass-input" type="text" placeholder="Letterboxd username (e.g. davidehrlich)" value="${esc(profile.username)}" />
          <button id="lb-rss-sync-btn" class="glass-pill primary" style="padding:0 20px">Sync RSS</button>
        </div>
      </section>

      <!-- 2. Full History Import (Official Letterboxd ZIP / CSV Export) -->
      <section class="glass-card liquid-glass">
        <div class="card-label-row">
          <span class="card-label">Import Full Letterboxd History (ZIP or CSV)</span>
          <a href="https://letterboxd.com/settings/data/" target="_blank" rel="noopener" style="font-size:12px;color:var(--accent-blue);text-decoration:none">Export Data ↗</a>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);line-height:1.48;margin-bottom:12px">
          Download your export from Letterboxd Settings → Data and drop the <code style="color:#fff">.zip</code> (or individual <code style="color:#fff">watchlist.csv</code>, <code style="color:#fff">diary.csv</code>, <code style="color:#fff">ratings.csv</code>, <code style="color:#fff">watched.csv</code>) here.
        </p>
        <label id="import-dropzone" class="dropzone" for="import-file-input">
          <div style="font-size:15px;font-weight:700;color:#fff">Drop Letterboxd ZIP or CSV here</div>
          <div style="font-size:12.5px;color:var(--text-tertiary);margin-top:4px">or tap to choose files from your device</div>
          <input id="import-file-input" type="file" accept=".zip,.csv" multiple hidden />
        </label>
      </section>

      <!-- 3. My Streaming Services & Country -->
      <section class="glass-card liquid-glass">
        <div class="card-label-row">
          <span class="card-label">My Streaming Services &amp; Region</span>
          <select id="profile-region-select" class="glass-input" style="width:auto;padding:6px 12px;font-size:12.5px;border-radius:99px">
            ${REGIONS.map((r) => `<option value="${r.code}" ${settings.region === r.code ? 'selected' : ''}>${r.code} — ${esc(r.label)}</option>`).join('')}
          </select>
        </div>
        <div class="service-toggle-grid">
          ${Object.values(STREAMING_SERVICES)
            .map((svc) => {
              const on = settings.myServices.includes(svc.id);
              return `
                <button class="service-toggle ${on ? 'on' : ''}" data-toggle-my-svc="${svc.id}">
                  <span class="provider-logo-sq" style="background:${svc.color};width:24px;height:24px;font-size:9px">${esc(svc.short)}</span>
                  <span style="flex:1">${esc(svc.name)}</span>
                  <span>${on ? '✓' : '+'}</span>
                </button>`;
            })
            .join('')}
        </div>
      </section>

      <!-- 4. Live TMDB API Key (Global Search + Live JustWatch + Alternate Posters) -->
      <section class="glass-card liquid-glass">
        <div class="card-label-row">
          <span class="card-label">Live Global Search &amp; Watch Providers (TMDB)</span>
          <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener" style="font-size:12px;color:var(--accent-blue);text-decoration:none">Get Free Key ↗</a>
        </div>
        <p style="font-size:13px;color:var(--text-secondary);line-height:1.48;margin-bottom:12px">
          Optional: paste your free TMDB v3 API Key or v4 Read Access Token (stored locally) to unlock searching every film ever made, live regional streaming availability, and full alternate poster galleries.
        </p>
        <div style="display:flex;gap:8px">
          <input id="tmdb-key-input" class="glass-input" type="password" placeholder="TMDB API Key or Bearer Token" value="${esc(settings.tmdbKey)}" />
          <button id="save-tmdb-key-btn" class="glass-pill" style="padding:0 18px">Save</button>
        </div>
      </section>
    </div>
  `;
}

// ============================================================================
// FILM DETAIL SHEET (WHERE TO WATCH + CUSTOM POSTER STUDIO + RATING)
// ============================================================================
export function renderFilmDetailSheet(ctx, film, { showPosterStudio = false, liveProviders = null, tmdbGallery = null } = {}) {
  const uf = ctx.state.userFilms[film.id] || {};
  const poster = getFilmPoster(ctx, film);
  const backdrop = getFilmBackdrop(ctx, film);
  const fallbackPoster = generateArtPoster(film, 'obsidian');
  const isFav = (ctx.state.profile.favoriteFour || []).includes(film.id);
  const myServices = ctx.state.settings.myServices || [];
  const lbUrl = getLetterboxdUrl(film);

  // Build Where to Watch tiers (prefer live TMDB providers if loaded, else curated)
  const renderTier = (label, items, isLive) => {
    if (!items || !items.length) return '';
    return `
      <div class="watch-tier">
        <div class="watch-tier-title">${label}</div>
        <div class="provider-list">
          ${items
            .map((item) => {
              if (isLive) {
                const sub = item.serviceId && myServices.includes(item.serviceId);
                return `
                  <a class="provider-badge ${sub ? 'subscribed' : ''}" href="${esc(liveProviders.link || lbUrl)}" target="_blank" rel="noopener">
                    <span class="provider-logo-sq" style="background:#1c1d24">
                      ${item.logoUrl ? `<img src="${esc(item.logoUrl)}" alt="" />` : esc(item.name.slice(0, 2))}
                    </span>
                    <span>${esc(item.name)}</span>
                    ${sub ? `<span class="provider-price" style="color:var(--accent-green)">Yours</span>` : ''}
                  </a>`;
              }
              const svc = STREAMING_SERVICES[item];
              if (!svc) return '';
              const sub = myServices.includes(svc.id);
              return `
                <a class="provider-badge ${sub ? 'subscribed' : ''}" href="${esc(lbUrl)}" target="_blank" rel="noopener">
                  <span class="provider-logo-sq" style="background:${svc.color}">${esc(svc.short)}</span>
                  <span>${esc(svc.name)}</span>
                  ${sub ? `<span class="provider-price" style="color:var(--accent-green)">Yours</span>` : ''}
                </a>`;
            })
            .join('')}
        </div>
      </div>`;
  };

  const watchHtml = liveProviders
    ? renderTier('Stream', liveProviders.stream, true) +
      renderTier('Rent', liveProviders.rent, true) +
      renderTier('Buy', liveProviders.buy, true)
    : renderTier('Stream', film.providers?.stream, false) +
      renderTier('Rent', film.providers?.rent, false) +
      renderTier('Buy', film.providers?.buy, false);

  // Half-Star Rating Slots (1..5)
  const curRating = uf.rating || 0;
  const starSlots = [1, 2, 3, 4, 5]
    .map((n) => {
      const full = curRating >= n;
      const half = !full && curRating >= n - 0.5;
      const gradId = `hg-${n}`;
      return `
        <div class="star-slot" data-star-index="${n}">
          <svg width="28" height="28" viewBox="0 0 24 24">
            ${
              half
                ? `<defs><linearGradient id="${gradId}" x1="0" x2="1"><stop offset="50%" stop-color="#00e054"/><stop offset="50%" stop-color="rgba(255,255,255,0.16)"/></linearGradient></defs>`
                : ''
            }
            <path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"
              fill="${full ? '#00e054' : half ? `url(#${gradId})` : 'rgba(255,255,255,0.15)'}"
              stroke="${full || half ? '#6dffab' : 'rgba(255,255,255,0.22)'}" stroke-width="1"/>
          </svg>
        </div>`;
    })
    .join('');

  // Custom Poster & Backdrop Studio HTML
  const posterStudioHtml = showPosterStudio
    ? `
      <section class="glass-card liquid-glass" id="poster-studio-section">
        <div class="card-label-row">
          <span class="card-label">✦ Custom Poster &amp; Backdrop Studio</span>
          <button class="glass-pill" style="padding:5px 11px;font-size:11.5px" data-reset-artwork="${esc(film.id)}">Reset Default</button>
        </div>
        <p style="font-size:12.5px;color:var(--text-secondary);line-height:1.45;margin-bottom:10px">
          Upload any custom poster or backdrop (stored locally in IndexedDB), choose an editorial art edition, or pick alternate TMDB artwork.
        </p>

        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
          <label class="glass-pill primary" style="cursor:pointer">
            Upload Custom Poster
            <input type="file" accept="image/*" hidden data-upload-media="poster" data-film-id="${esc(film.id)}" />
          </label>
          <label class="glass-pill" style="cursor:pointer">
            Upload Custom Backdrop
            <input type="file" accept="image/*" hidden data-upload-media="backdrop" data-film-id="${esc(film.id)}" />
          </label>
        </div>

        <div style="display:flex;gap:8px;margin-bottom:14px">
          <input id="custom-poster-url-input" class="glass-input" type="url" placeholder="Or paste any poster image URL (https://...)" style="padding:9px 13px;font-size:13px" />
          <button class="glass-pill" data-apply-poster-url="${esc(film.id)}">Apply</button>
        </div>

        <div class="watch-tier-title">Editorial Art Editions (Instant)</div>
        <div class="poster-studio-grid">
          ${ART_PRESETS.map((preset) => {
            const selected = uf.customPoster === `preset:${preset.id}`;
            return `
              <div class="studio-option ${selected ? 'selected' : ''}" data-pick-preset="${preset.id}" data-film-id="${esc(film.id)}">
                <img src="${generateArtPoster(film, preset.id)}" alt="${esc(preset.name)}" />
                <span class="studio-option-tag">${esc(preset.name)}</span>
              </div>`;
          }).join('')}
        </div>

        ${
          tmdbGallery?.posters?.length
            ? `
          <div class="watch-tier-title" style="margin-top:16px">TMDB Alternate Posters</div>
          <div class="poster-studio-grid">
            ${tmdbGallery.posters
              .map(
                (p) => `
              <div class="studio-option ${uf.customPoster === p.url ? 'selected' : ''}" data-pick-poster-url="${esc(p.url)}" data-film-id="${esc(film.id)}">
                <img src="${esc(p.url)}" alt="" loading="lazy" />
                <span class="studio-option-tag">${esc(p.label)}</span>
              </div>`
              )
              .join('')}
          </div>`
            : ctx.state.settings.tmdbKey
            ? `<div style="margin-top:12px;font-size:12px;color:var(--text-tertiary)">Loading TMDB alternate posters...</div>`
            : `<div style="margin-top:12px;font-size:12px;color:var(--text-tertiary)">Tip: Add a free TMDB API key in Account to unlock dozens of official alternate posters &amp; textless backdrops per film.</div>`
        }

        ${
          tmdbGallery?.backdrops?.length
            ? `
          <div class="watch-tier-title" style="margin-top:16px">TMDB Alternate Backdrops</div>
          <div class="poster-studio-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
            ${tmdbGallery.backdrops
              .slice(0, 6)
              .map(
                (b) => `
              <div class="studio-option backdrop-ratio ${uf.customBackdrop === b.url ? 'selected' : ''}" data-pick-backdrop-url="${esc(b.url)}" data-film-id="${esc(film.id)}">
                <img src="${esc(b.url)}" alt="" loading="lazy" />
              </div>`
              )
              .join('')}
          </div>`
            : ''
        }
      </section>`
    : '';

  return `
    <div class="detail-hero">
      <img class="detail-backdrop" src="${esc(backdrop)}" alt="" />
      <div class="detail-hero-fade"></div>
      <div class="detail-top-controls">
        <a class="glass-pill" href="${esc(lbUrl)}" target="_blank" rel="noopener" style="padding:7px 13px;font-size:12px;text-decoration:none">
          Letterboxd ↗
        </a>
        <button class="glass-orb" data-close-sheet="1" aria-label="Close" style="width:36px;height:36px">✕</button>
      </div>
    </div>

    <div class="detail-body">
      <div class="detail-header-row">
        <div class="detail-poster-wrap" data-toggle-studio="${esc(film.id)}" title="Customize Poster">
          <img src="${esc(poster)}" alt="${esc(film.title)}" onerror="this.onerror=null;this.src='${fallbackPoster}'" />
          <div class="poster-edit-pill">✦ Edit Poster</div>
        </div>
        <div class="detail-title-col">
          <h2 class="detail-title">${esc(film.title)}</h2>
          <div class="detail-director">${film.year || ''}${film.director ? ` • Directed by ${esc(film.director)}` : ''}</div>
          <div class="detail-tags tabular">
            ${film.runtime ? `<span class="mini-tag">${film.runtime} min</span>` : ''}
            ${film.avgRating ? `<span class="mini-tag" style="color:var(--accent-green)">★ ${film.avgRating.toFixed(1)}</span>` : ''}
            ${(film.genres || []).slice(0, 2).map((g) => `<span class="mini-tag">${esc(g)}</span>`).join('')}
          </div>
        </div>
      </div>

      ${film.overview ? `<p style="font-size:14px;line-height:1.55;color:var(--text-secondary);margin-top:16px">${esc(film.overview)}</p>` : ''}

      <!-- Quick Action Bar -->
      <div class="action-grid">
        <button class="action-tile ${uf.watched ? 'active-green' : ''}" data-act-watched="${esc(film.id)}">
          <span style="font-size:18px">◉</span>
          <span>${uf.watched ? 'Watched' : 'Watch'}</span>
        </button>
        <button class="action-tile ${uf.liked ? 'active-orange' : ''}" data-act-liked="${esc(film.id)}">
          <span style="font-size:18px">♥</span>
          <span>${uf.liked ? 'Liked' : 'Like'}</span>
        </button>
        <button class="action-tile ${uf.inWatchlist ? 'active-blue' : ''}" data-act-watchlist="${esc(film.id)}">
          <span style="font-size:18px">★</span>
          <span>${uf.inWatchlist ? 'Listed' : 'Watchlist'}</span>
        </button>
        <button class="action-tile ${showPosterStudio ? 'active-violet' : ''}" data-toggle-studio="${esc(film.id)}">
          <span style="font-size:18px">✦</span>
          <span>Posters</span>
        </button>
      </div>

      <div style="display:flex;gap:8px;margin-top:10px">
        <button class="glass-pill primary" style="flex:1" data-open-log="${esc(film.id)}">+ Log to Diary</button>
        <button class="glass-pill ${isFav ? 'orange' : ''}" data-toggle-fav="${esc(film.id)}">${isFav ? '★ Favorite Four' : '☆ Favorite Four'}</button>
      </div>

      <!-- Custom Poster Studio (Inline when toggled) -->
      ${posterStudioHtml}

      <!-- Half-Star Interactive Rating Scrubber -->
      <section class="glass-card liquid-glass">
        <div class="card-label-row" style="margin-bottom:8px">
          <span class="card-label">Your Rating (Tap or Drag)</span>
          ${curRating ? `<button style="background:none;border:none;color:var(--text-tertiary);font-size:12px;cursor:pointer" data-clear-rating="${esc(film.id)}">Clear</button>` : ''}
        </div>
        <div class="star-scrubber-wrap">
          <div class="star-scrubber" id="star-scrubber" data-film-id="${esc(film.id)}">
            ${starSlots}
          </div>
          <div class="rating-readout tabular" id="rating-readout">${curRating ? `${curRating.toFixed(1)}★` : '—'}</div>
        </div>
      </section>

      <!-- Where to Watch Streaming Card -->
      <section class="glass-card liquid-glass">
        <div class="card-label-row">
          <span class="card-label">Where to Watch (${esc(ctx.state.settings.region)})</span>
          <span class="mini-tag">${liveProviders ? 'Live TMDB / JustWatch' : 'Instant Guide'}</span>
        </div>
        ${
          watchHtml ||
          `<p style="font-size:13px;color:var(--text-tertiary)">No streaming providers listed for ${esc(ctx.state.settings.region)}. ${
            ctx.state.settings.tmdbKey ? '' : 'Add a free TMDB key in Account for live regional lookup.'
          }</p>`
        }
      </section>
    </div>
  `;
}

// ============================================================================
// LOG TO DIARY SHEET
// ============================================================================
export function renderLogSheet(ctx, film) {
  const uf = ctx.state.userFilms[film.id] || {};
  const today = new Date().toISOString().slice(0, 10);
  const lbUrl = getLetterboxdUrl(film);

  return `
    <div style="padding:8px 20px 28px">
      <div class="section-header" style="margin-bottom:14px">
        <div>
          <h2 style="font-size:22px;font-weight:800;letter-spacing:-0.025em">Log to Diary</h2>
          <p class="section-subtitle">${esc(film.title)} (${film.year || ''})</p>
        </div>
        <button class="glass-orb" data-close-sheet="1" style="width:36px;height:36px">✕</button>
      </div>

      <form id="log-film-form" data-film-id="${esc(film.id)}" style="display:flex;flex-direction:column;gap:13px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div>
            <label class="card-label" style="display:block;margin-bottom:6px">Date Watched</label>
            <input name="watchedDate" type="date" class="glass-input" value="${today}" required />
          </div>
          <div>
            <label class="card-label" style="display:block;margin-bottom:6px">Rating</label>
            <select name="rating" class="glass-input">
              <option value="">No Rating</option>
              ${[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5]
                .map((v) => `<option value="${v}" ${uf.rating === v ? 'selected' : ''}>${v.toFixed(1)} ★ (${formatStars(v)})</option>`)
                .join('')}
            </select>
          </div>
        </div>

        <div style="display:flex;gap:10px">
          <label class="glass-pill" style="flex:1;justify-content:center">
            <input type="checkbox" name="liked" ${uf.liked ? 'checked' : ''} style="accent-color:var(--accent-orange)" />
            <span>♥ Like Film</span>
          </label>
          <label class="glass-pill" style="flex:1;justify-content:center">
            <input type="checkbox" name="rewatch" style="accent-color:var(--accent-blue)" />
            <span>↻ Rewatch</span>
          </label>
        </div>

        <div>
          <label class="card-label" style="display:block;margin-bottom:6px">Review / Notes</label>
          <textarea name="review" rows="4" class="glass-input" placeholder="Write your thoughts..."></textarea>
        </div>

        <div style="display:flex;gap:8px;margin-top:4px">
          <button type="submit" class="glass-pill primary" style="flex:1;padding:13px">Save to Diary</button>
          <a class="glass-pill" href="${esc(lbUrl)}" target="_blank" rel="noopener" style="text-decoration:none">Also Log on Letterboxd ↗</a>
        </div>
      </form>
    </div>
  `;
}

// ============================================================================
// UNIVERSAL SEARCH SHEET (LOCAL + LIVE TMDB)
// ============================================================================
export function renderSearchSheet(ctx, query = '', results = [], mode = 'browse', loading = false) {
  const hasTmdb = Boolean(ctx.state.settings.tmdbKey || ctx.serverTmdbEnabled);

  return `
    <div style="padding:8px 20px 28px">
      <div class="section-header" style="margin-bottom:12px">
        <div>
          <h2 style="font-size:22px;font-weight:800;letter-spacing:-0.025em">${mode === 'log' ? 'Choose Film to Log' : 'Search Any Film'}</h2>
          <p class="section-subtitle">${hasTmdb ? 'Instant library + live TMDB global search' : 'Instant global cinema search (no API key required)'}</p>
        </div>
        <button class="glass-orb" data-close-sheet="1" style="width:36px;height:36px">✕</button>
      </div>

      <input id="global-search-input" class="glass-input" type="search" placeholder="Search title, director, genre..." value="${esc(query)}" autocomplete="off" />

      <div id="search-results-mount" class="search-results-list">
        ${
          loading
            ? `<div style="padding:20px;text-align:center;color:var(--text-tertiary)">Searching TMDB...</div>`
            : results.length
            ? results
                .map((film) => {
                  const poster = getFilmPoster(ctx, film);
                  const fallback = generateArtPoster(film, 'obsidian');
                  const streamNames = (film.providers?.stream || [])
                    .map((id) => STREAMING_SERVICES[id]?.name)
                    .filter(Boolean)
                    .slice(0, 2)
                    .join(' • ');
                  return `
                    <div class="search-result-row" data-pick-search-film="${esc(film.id)}" data-search-mode="${esc(mode)}">
                      <img class="diary-thumb" src="${esc(poster)}" alt="" onerror="this.onerror=null;this.src='${fallback}'" />
                      <div style="flex:1;min-width:0">
                        <div class="diary-film-title">${esc(film.title)} <span style="color:var(--text-tertiary);font-weight:500">${film.year || ''}</span></div>
                        <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">
                          ${esc(film.director || '')}${streamNames ? ` • <span style="color:var(--accent-green)">${esc(streamNames)}</span>` : ''}
                        </div>
                      </div>
                      <span style="color:var(--text-tertiary);font-size:18px">›</span>
                    </div>`;
                })
                .join('')
            : `<div style="padding:26px;text-align:center;color:var(--text-tertiary)">No matching films found.</div>`
        }
      </div>
    </div>
  `;
}

// ============================================================================
// QUICK STREAMING SERVICES & REGION SHEET
// ============================================================================
export function renderServicesSheet(ctx) {
  const { settings } = ctx.state;
  return `
    <div style="padding:8px 20px 28px">
      <div class="section-header" style="margin-bottom:14px">
        <div>
          <h2 style="font-size:22px;font-weight:800;letter-spacing:-0.025em">Streaming &amp; Region</h2>
          <p class="section-subtitle">Select the services you subscribe to</p>
        </div>
        <button class="glass-orb" data-close-sheet="1" style="width:36px;height:36px">✕</button>
      </div>

      <label class="card-label" style="display:block;margin-bottom:6px">Country / Region</label>
      <select id="sheet-region-select" class="glass-input" style="margin-bottom:16px">
        ${REGIONS.map((r) => `<option value="${r.code}" ${settings.region === r.code ? 'selected' : ''}>${r.code} — ${esc(r.label)}</option>`).join('')}
      </select>

      <label class="card-label" style="display:block;margin-bottom:4px">My Subscriptions</label>
      <div class="service-toggle-grid">
        ${Object.values(STREAMING_SERVICES)
          .map((svc) => {
            const on = settings.myServices.includes(svc.id);
            return `
              <button class="service-toggle ${on ? 'on' : ''}" data-toggle-my-svc="${svc.id}">
                <span class="provider-logo-sq" style="background:${svc.color};width:24px;height:24px;font-size:9px">${esc(svc.short)}</span>
                <span style="flex:1">${esc(svc.name)}</span>
                <span>${on ? '✓' : '+'}</span>
              </button>`;
          })
          .join('')}
      </div>
    </div>
  `;
}
