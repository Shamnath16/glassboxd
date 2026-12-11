// ============================================================================
// GLASSBOXD — Cinema Catalog, Streaming Providers & Editorial Poster Generator
// ============================================================================

export const STREAMING_SERVICES = {
  netflix: { id: 'netflix', name: 'Netflix', short: 'N', color: '#E50914', tmdbId: 8 },
  max: { id: 'max', name: 'Max', short: 'MAX', color: '#002BE7', tmdbId: 1899 },
  appletv: { id: 'appletv', name: 'Apple TV+', short: 'TV+', color: '#1F1F24', tmdbId: 350 },
  prime: { id: 'prime', name: 'Prime Video', short: 'PV', color: '#00A8E1', tmdbId: 9 },
  criterion: { id: 'criterion', name: 'Criterion', short: 'CC', color: '#26262B', tmdbId: 258 },
  mubi: { id: 'mubi', name: 'MUBI', short: 'MB', color: '#1226FF', tmdbId: 11 },
  disney: { id: 'disney', name: 'Disney+', short: 'D+', color: '#113CCF', tmdbId: 337 },
  hulu: { id: 'hulu', name: 'Hulu', short: 'HU', color: '#1CE783', tmdbId: 15 },
  peacock: { id: 'peacock', name: 'Peacock', short: 'PK', color: '#141418', tmdbId: 386 },
  paramount: { id: 'paramount', name: 'Paramount+', short: 'P+', color: '#0064FF', tmdbId: 531 },
  shudder: { id: 'shudder', name: 'Shudder', short: 'SH', color: '#A31621', tmdbId: 99 },
  kanopy: { id: 'kanopy', name: 'Kanopy', short: 'KN', color: '#FF6B00', tmdbId: 191 },
};

export const REGIONS = [
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'CA', label: 'Canada' },
  { code: 'AU', label: 'Australia' },
  { code: 'DE', label: 'Germany' },
  { code: 'FR', label: 'France' },
  { code: 'JP', label: 'Japan' },
  { code: 'SG', label: 'Singapore' },
  { code: 'MY', label: 'Malaysia' },
  { code: 'IN', label: 'India' },
];

export const ART_PRESETS = [
  { id: 'obsidian', name: 'Obsidian Glass' },
  { id: 'criterion', name: 'Criterion Frame' },
  { id: 'noir', name: 'Silver Noir' },
  { id: 'neon', name: 'Neon Prism' },
  { id: 'minimal', name: 'A24 Minimal' },
];

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapTitle(title, maxChars = 15) {
  const words = String(title || 'Untitled').split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

/**
 * Generates museum-grade custom editorial SVG posters (data URL).
 * Serves as both instant zero-latency offline artwork and selectable Patron-style custom posters.
 */
export function generateArtPoster(film, style = 'obsidian') {
  const [c1, c2, c3] = film.palette || ['#ff8000', '#40bcf4', '#0b0d14'];
  const lines = wrapTitle(film.title, style === 'criterion' ? 14 : 13);
  const director = escapeXml((film.director || 'Directed by Auteur').toUpperCase());
  const year = escapeXml(String(film.year || ''));
  const genre = escapeXml((film.genres?.[0] || 'Cinema').toUpperCase());

  let bgDefs = '';
  let motif = '';
  let titleColor = '#ffffff';

  if (style === 'noir') {
    bgDefs = `
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#2c2e35"/>
        <stop offset="55%" stop-color="#0b0c0f"/>
        <stop offset="100%" stop-color="#000000"/>
      </linearGradient>`;
    motif = `
      <circle cx="200" cy="240" r="126" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
      <circle cx="200" cy="240" r="76" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.34)" stroke-width="1"/>
      <line x1="40" y1="240" x2="360" y2="240" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
    `;
  } else if (style === 'criterion') {
    bgDefs = `
      <radialGradient id="g" cx="50%" cy="32%" r="78%">
        <stop offset="0%" stop-color="${c1}" stop-opacity="0.72"/>
        <stop offset="58%" stop-color="${c3}"/>
        <stop offset="100%" stop-color="#040406"/>
      </radialGradient>`;
    motif = `
      <rect x="24" y="24" width="352" height="552" rx="14" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.2"/>
      <circle cx="64" cy="64" r="16" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="2.5" stroke-dasharray="78 24"/>
      <rect x="64" y="130" width="272" height="236" rx="18" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.2)"/>
      <circle cx="200" cy="248" r="64" fill="${c2}" fill-opacity="0.45"/>
      <circle cx="230" cy="232" r="46" fill="${c1}" fill-opacity="0.58"/>
    `;
  } else if (style === 'neon') {
    bgDefs = `
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#05060c"/>
        <stop offset="50%" stop-color="${c3}"/>
        <stop offset="100%" stop-color="#020205"/>
      </linearGradient>`;
    motif = `
      <ellipse cx="120" cy="180" rx="140" ry="140" fill="${c1}" fill-opacity="0.48"/>
      <ellipse cx="290" cy="310" rx="145" ry="145" fill="${c2}" fill-opacity="0.46"/>
      <rect x="44" y="76" width="312" height="312" rx="38" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.32)" stroke-width="1.4"/>
    `;
  } else if (style === 'minimal') {
    bgDefs = `
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${c3}"/>
        <stop offset="100%" stop-color="#030305"/>
      </linearGradient>`;
    motif = `
      <rect x="52" y="92" width="296" height="296" rx="148" fill="${c1}" fill-opacity="0.82"/>
      <rect x="116" y="156" width="168" height="168" rx="84" fill="#000000" fill-opacity="0.42"/>
      <circle cx="200" cy="240" r="24" fill="${c2}"/>
    `;
  } else {
    // obsidian liquid glass default
    bgDefs = `
      <radialGradient id="g1" cx="24%" cy="18%" r="72%">
        <stop offset="0%" stop-color="${c1}" stop-opacity="0.88"/>
        <stop offset="55%" stop-color="${c3}" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="#020204"/>
      </radialGradient>
      <radialGradient id="g2" cx="82%" cy="62%" r="65%">
        <stop offset="0%" stop-color="${c2}" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="transparent"/>
      </radialGradient>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="rgba(255,255,255,0.16)"/>
        <stop offset="40%" stop-color="rgba(255,255,255,0.02)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0.88)"/>
      </linearGradient>`;
    motif = `
      <rect width="400" height="600" fill="url(#g1)"/>
      <rect width="400" height="600" fill="url(#g2)"/>
      <circle cx="200" cy="228" r="102" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.28)" stroke-width="1.3"/>
      <ellipse cx="200" cy="176" rx="76" ry="22" fill="rgba(255,255,255,0.12)"/>
    `;
  }

  const titleStartY = 472 - (lines.length - 1) * 34;
  const titleSvg = lines
    .map(
      (line, idx) =>
        `<text x="34" y="${titleStartY + idx * 36}" fill="${titleColor}" font-family="-apple-system,BlinkMacSystemFont,SF Pro Display,Segoe UI,sans-serif" font-size="33" font-weight="800" letter-spacing="-1.1">${escapeXml(line)}</text>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
    <defs>${bgDefs}</defs>
    <rect width="400" height="600" fill="url(#g)"/>
    ${motif}
    <rect width="400" height="600" fill="url(#g)" opacity="0.52"/>
    <text x="34" y="54" fill="rgba(255,255,255,0.72)" font-family="-apple-system,SF Pro Text,sans-serif" font-size="11" font-weight="700" letter-spacing="2.4">${genre}</text>
    <text x="366" y="54" text-anchor="end" fill="rgba(255,255,255,0.72)" font-family="-apple-system,SF Pro Text,sans-serif" font-size="12" font-weight="700" letter-spacing="1.2">${year}</text>
    ${titleSvg}
    <text x="34" y="562" fill="rgba(255,255,255,0.62)" font-family="-apple-system,SF Pro Text,sans-serif" font-size="11" font-weight="650" letter-spacing="1.8">${director}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg).replace(/'/g, '%27')}`;
}

export function generateArtBackdrop(film) {
  const [c1, c2, c3] = film.palette || ['#ff8000', '#40bcf4', '#08090f'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
    <defs>
      <radialGradient id="b1" cx="72%" cy="28%" r="68%">
        <stop offset="0%" stop-color="${c1}" stop-opacity="0.88"/>
        <stop offset="52%" stop-color="${c3}" stop-opacity="0.96"/>
        <stop offset="100%" stop-color="#000000"/>
      </radialGradient>
      <radialGradient id="b2" cx="24%" cy="62%" r="60%">
        <stop offset="0%" stop-color="${c2}" stop-opacity="0.58"/>
        <stop offset="100%" stop-color="transparent"/>
      </radialGradient>
    </defs>
    <rect width="1280" height="720" fill="url(#b1)"/>
    <rect width="1280" height="720" fill="url(#b2)"/>
    <circle cx="880" cy="240" r="210" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
    <circle cx="940" cy="290" r="120" fill="${c2}" fill-opacity="0.22"/>
    <ellipse cx="640" cy="700" rx="740" ry="180" fill="#000000" fill-opacity="0.72"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg).replace(/'/g, '%27')}`;
}

export const STARTER_FILMS = [
  {
    id: 'dune-part-two-2024',
    tmdbId: 693134,
    slug: 'dune-part-two',
    title: 'Dune: Part Two',
    year: 2024,
    director: 'Denis Villeneuve',
    runtime: 166,
    avgRating: 4.4,
    genres: ['Sci-Fi', 'Adventure', 'Drama'],
    tagline: 'Long live the fighters.',
    overview: 'Follow the mythic journey of Paul Atreides as he unites with Chani and the Fremen while on a path of revenge against the conspirators who destroyed his family.',
    palette: ['#d97724', '#38a3d1', '#1a110a'],
    featured: true,
    providers: {
      stream: ['max', 'netflix'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'past-lives-2023',
    tmdbId: 666277,
    slug: 'past-lives',
    title: 'Past Lives',
    year: 2023,
    director: 'Celine Song',
    runtime: 106,
    avgRating: 4.2,
    genres: ['Romance', 'Drama'],
    tagline: 'In-Yun — providence, or fate.',
    overview: 'Nora and Hae Sung, two deeply connected childhood friends, are wrested apart after Nora’s family emigrates from South Korea. Two decades later, they are reunited in New York for one fateful week.',
    palette: ['#4b79cf', '#e88f68', '#0c1324'],
    featured: true,
    providers: {
      stream: ['paramount', 'mubi'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'blade-runner-2049-2017',
    tmdbId: 335984,
    slug: 'blade-runner-2049',
    title: 'Blade Runner 2049',
    year: 2017,
    director: 'Denis Villeneuve',
    runtime: 164,
    avgRating: 4.3,
    genres: ['Sci-Fi', 'Thriller', 'Neo-Noir'],
    tagline: 'The key to the future is finally unearthed.',
    overview: 'Thirty years after the events of the first film, a new blade runner, LAPD Officer K, unearths a long-buried secret that has the potential to plunge what’s left of society into chaos.',
    palette: ['#ff6a1a', '#2cc4e8', '#140c09'],
    featured: true,
    providers: {
      stream: ['netflix', 'prime'],
      rent: ['appletv'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'in-the-mood-for-love-2000',
    tmdbId: 843,
    slug: 'in-the-mood-for-love',
    title: 'In the Mood for Love',
    year: 2000,
    director: 'Wong Kar-wai',
    runtime: 98,
    avgRating: 4.5,
    genres: ['Romance', 'Drama'],
    tagline: 'Feel the heat, keep the feeling burning.',
    overview: 'Two neighbors form a strong bond after both suspect extramarital activities of their spouses. However, they agree to keep their bond platonic so as not to commit similar wrongs.',
    palette: ['#c92434', '#f2a43c', '#1a0709'],
    featured: true,
    providers: {
      stream: ['criterion', 'max', 'kanopy'],
      rent: ['appletv'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'parasite-2019',
    tmdbId: 496243,
    slug: 'parasite-2019',
    title: 'Parasite',
    year: 2019,
    director: 'Bong Joon-ho',
    runtime: 132,
    avgRating: 4.6,
    genres: ['Thriller', 'Drama', 'Comedy'],
    tagline: 'Act like you own the place.',
    overview: 'All unemployed, Ki-taek’s family takes peculiar interest in the wealthy and glamorous Parks for their livelihood until they get entangled in an unexpected incident.',
    palette: ['#18b86a', '#e6c24c', '#081710'],
    providers: {
      stream: ['max', 'hulu', 'criterion'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'anora-2024',
    tmdbId: 1064213,
    slug: 'anora',
    title: 'Anora',
    year: 2024,
    director: 'Sean Baker',
    runtime: 139,
    avgRating: 4.1,
    genres: ['Drama', 'Comedy', 'Romance'],
    tagline: 'Love is a hustle.',
    overview: 'A young woman from Brooklyn gets her chance at a Cinderella story when she meets and impulsively marries the son of an oligarch — until his parents set out for New York to annul the marriage.',
    palette: ['#ff3b7f', '#ffae33', '#1d0713'],
    providers: {
      stream: ['hulu', 'mubi'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'the-substance-2024',
    tmdbId: 933260,
    slug: 'the-substance',
    title: 'The Substance',
    year: 2024,
    director: 'Coralie Fargeat',
    runtime: 141,
    avgRating: 4.0,
    genres: ['Horror', 'Sci-Fi', 'Satire'],
    tagline: 'If you follow the instructions, what could go wrong?',
    overview: 'A fading celebrity decides to use a black-market drug — a cell-replicating substance that temporarily creates a younger, better version of herself.',
    palette: ['#d8ff1c', '#ff2d6b', '#141704'],
    providers: {
      stream: ['mubi', 'shudder'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'interstellar-2014',
    tmdbId: 157336,
    slug: 'interstellar',
    title: 'Interstellar',
    year: 2014,
    director: 'Christopher Nolan',
    runtime: 169,
    avgRating: 4.4,
    genres: ['Sci-Fi', 'Drama', 'Adventure'],
    tagline: 'Mankind was born on Earth. It was never meant to die here.',
    overview: 'The adventures of a group of explorers who make use of a newly discovered wormhole to surpass the limitations on human space travel and conquer the vast distances involved in an interstellar voyage.',
    palette: ['#f2b866', '#3d7cc9', '#090e1a'],
    providers: {
      stream: ['paramount', 'prime', 'netflix'],
      rent: ['appletv'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'oppenheimer-2023',
    tmdbId: 872585,
    slug: 'oppenheimer-2023',
    title: 'Oppenheimer',
    year: 2023,
    director: 'Christopher Nolan',
    runtime: 180,
    avgRating: 4.2,
    genres: ['Drama', 'History', 'Thriller'],
    tagline: 'The world forever changes.',
    overview: 'The story of J. Robert Oppenheimer’s role in the development of the atomic bomb during World War II and the political fallout that followed.',
    palette: ['#ff6200', '#ffb84d', '#1c0b04'],
    providers: {
      stream: ['peacock', 'prime'],
      rent: ['appletv'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'poor-things-2023',
    tmdbId: 792307,
    slug: 'poor-things-2023',
    title: 'Poor Things',
    year: 2023,
    director: 'Yorgos Lanthimos',
    runtime: 141,
    avgRating: 4.1,
    genres: ['Sci-Fi', 'Comedy', 'Drama'],
    tagline: 'She’s like nothing you’ve ever seen.',
    overview: 'Brought back to life by an unorthodox scientist, a young woman runs off with a debauched lawyer on a whirlwind adventure across the continents.',
    palette: ['#32c2d9', '#f2cf5b', '#081a21'],
    providers: {
      stream: ['hulu', 'disney'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'whiplash-2014',
    tmdbId: 244786,
    slug: 'whiplash-2014',
    title: 'Whiplash',
    year: 2014,
    director: 'Damien Chazelle',
    runtime: 107,
    avgRating: 4.4,
    genres: ['Drama', 'Music'],
    tagline: 'The road to greatness can take you to the edge.',
    overview: 'Under the direction of a ruthless instructor, a talented young drummer begins to pursue perfection at any cost, even his humanity.',
    palette: ['#e59d23', '#9e2a1c', '#181005'],
    providers: {
      stream: ['netflix', 'prime'],
      rent: ['appletv'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'arrival-2016',
    tmdbId: 329865,
    slug: 'arrival-2016',
    title: 'Arrival',
    year: 2016,
    director: 'Denis Villeneuve',
    runtime: 116,
    avgRating: 4.2,
    genres: ['Sci-Fi', 'Drama', 'Mystery'],
    tagline: 'Why are they here?',
    overview: 'Taking place after alien crafts land around the world, an expert linguist is recruited by the military to determine whether they come in peace or are a threat.',
    palette: ['#6794a8', '#c8d6dc', '#0b1318'],
    providers: {
      stream: ['paramount', 'netflix'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'portrait-of-a-lady-on-fire-2019',
    tmdbId: 531428,
    slug: 'portrait-of-a-lady-on-fire',
    title: 'Portrait of a Lady on Fire',
    year: 2019,
    director: 'Céline Sciamma',
    runtime: 122,
    avgRating: 4.4,
    genres: ['Romance', 'Drama', 'History'],
    tagline: 'Do not regret. Remember.',
    overview: 'On an isolated island in Brittany at the end of the eighteenth century, a female painter is obliged to paint a wedding portrait of a young woman.',
    palette: ['#e66d32', '#268a7e', '#1a0c08'],
    providers: {
      stream: ['criterion', 'hulu', 'kanopy'],
      rent: ['appletv'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'everything-everywhere-2022',
    tmdbId: 545611,
    slug: 'everything-everywhere-all-at-once',
    title: 'Everything Everywhere All at Once',
    year: 2022,
    director: 'Daniel Kwan & Daniel Scheinert',
    runtime: 139,
    avgRating: 4.3,
    genres: ['Sci-Fi', 'Comedy', 'Action'],
    tagline: 'The universe is so much bigger than you realize.',
    overview: 'An aging Chinese immigrant is swept up in an insane adventure, where she alone can save what’s important to her by connecting with the lives she could have led in other universes.',
    palette: ['#bf5af2', '#ff9f0a', '#160824'],
    providers: {
      stream: ['max', 'prime'],
      rent: ['appletv'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'la-la-land-2016',
    tmdbId: 313369,
    slug: 'la-la-land',
    title: 'La La Land',
    year: 2016,
    director: 'Damien Chazelle',
    runtime: 128,
    avgRating: 4.1,
    genres: ['Romance', 'Music', 'Drama'],
    tagline: 'Here’s to the fools who dream.',
    overview: 'Mia, an aspiring actress, serves lattes to movie stars in between auditions and Sebastian, a jazz musician, scrapes by playing cocktail party gigs in dingy bars.',
    palette: ['#6d4aff', '#ffcf40', '#120b2e'],
    providers: {
      stream: ['netflix', 'hulu'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'spirited-away-2001',
    tmdbId: 129,
    slug: 'spirited-away',
    title: 'Spirited Away',
    year: 2001,
    director: 'Hayao Miyazaki',
    runtime: 125,
    avgRating: 4.5,
    genres: ['Animation', 'Fantasy', 'Family'],
    tagline: 'The tunnel led Chihiro to a mysterious town.',
    overview: 'A young girl, Chihiro, becomes trapped in a strange new world of spirits. When her parents undergo a mysterious transformation, she must call upon the courage she never knew she had.',
    palette: ['#3ec9c2', '#e04f5f', '#071c1f'],
    providers: {
      stream: ['max', 'netflix'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'grand-budapest-hotel-2014',
    tmdbId: 120467,
    slug: 'the-grand-budapest-hotel',
    title: 'The Grand Budapest Hotel',
    year: 2014,
    director: 'Wes Anderson',
    runtime: 99,
    avgRating: 4.2,
    genres: ['Comedy', 'Drama', 'Adventure'],
    tagline: 'A perfect holiday without leaving home.',
    overview: 'The adventures of Gustave H, a legendary concierge at a famous European hotel, and Zero Moustafa, the lobby boy who becomes his most trusted friend.',
    palette: ['#ec7098', '#8e54e9', '#210b19'],
    providers: {
      stream: ['disney', 'hulu'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'moonlight-2016',
    tmdbId: 376867,
    slug: 'moonlight-2016',
    title: 'Moonlight',
    year: 2016,
    director: 'Barry Jenkins',
    runtime: 111,
    avgRating: 4.2,
    genres: ['Drama'],
    tagline: 'This is the story of a lifetime.',
    overview: 'The tender, heartbreaking story of a young man’s struggle to find himself, told across three defining chapters in his life as he experiences the ecstasy, pain, and beauty of falling in love.',
    palette: ['#2e82ff', '#9c4dff', '#071029'],
    providers: {
      stream: ['max', 'kanopy'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'drive-2011',
    tmdbId: 64690,
    slug: 'drive-2011',
    title: 'Drive',
    year: 2011,
    director: 'Nicolas Winding Refn',
    runtime: 100,
    avgRating: 4.0,
    genres: ['Crime', 'Thriller', 'Drama'],
    tagline: 'There are no clean getaways.',
    overview: 'Driver is a skilled Hollywood stuntman who moonlights as a getaway driver for criminals. Though he projects an icy exterior, lately he’s been warming up to a pretty neighbor named Irene.',
    palette: ['#ff2e93', '#ffb703', '#190616'],
    providers: {
      stream: ['prime', 'mubi'],
      rent: ['appletv'],
      buy: ['appletv', 'prime'],
    },
  },
  {
    id: 'her-2013',
    tmdbId: 152601,
    slug: 'her',
    title: 'Her',
    year: 2013,
    director: 'Spike Jonze',
    runtime: 126,
    avgRating: 4.1,
    genres: ['Romance', 'Sci-Fi', 'Drama'],
    tagline: 'A Spike Jonze Love Story.',
    overview: 'In the not so distant future, Theodore, a lonely writer, purchases a newly developed operating system designed to meet the user’s every need.',
    palette: ['#e8483c', '#f5a87a', '#210a08'],
    providers: {
      stream: ['appletv', 'criterion'],
      rent: ['appletv', 'prime'],
      buy: ['appletv', 'prime'],
    },
  },
];
