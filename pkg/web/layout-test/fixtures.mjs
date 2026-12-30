// Recorded answers for the layout test. They follow the engine's JSON API shapes.

const HEX = '0123456789abcdef';

export function hash(i) {
  let out = '';
  for (let n = 0; n < 40; n++) out += HEX[(i * 7 + n * 13) % 16];
  return out;
}

const now = () => Math.floor(Date.now() / 1000);

function card(id, kind, name, year, rating) {
  return { id, kind, name, year, rating };
}

function episodeInfo(season, episode, name, aired, overview, thumbnail = false) {
  return { season, episode, name, aired, has_aired: true, overview, thumbnail };
}

const filmCard = card('tt0063350', 'film', 'Night of the Living Dead', 1968, 7.8);
const seriesCard = card('tt0903747', 'series', 'Breaking Bad', 2008, 9.5);

const synopsis =
  'A group of strangers takes shelter in an abandoned farmhouse while the dead walk the countryside. ' +
  'Tension grows between the people inside as they disagree over how to survive the night. ' +
  'Their barricades hold for a while, but the greater danger is what they cannot keep out, ' +
  'and what none of them can agree to do about the family trapped in the cellar. ' +
  'What begins as a rescue turns into a siege, and the last stand comes long before morning. ' +
  'Every plan is argued over twice, every window is boarded shut again, and still the night goes on.';

const filmTitle = {
  id: filmCard.id,
  kind: 'film',
  name: filmCard.name,
  year: filmCard.year,
  rating: filmCard.rating,
  synopsis,
  genres: ['Horror', 'Thriller'],
  runtime_min: 96,
  cast: ['Duane Jones', "Judith O'Dea", 'Karl Hardman', 'Marilyn Eastman', 'Keith Wayne', 'Judith Ridley'],
  countries: ['US'],
  art: { poster: true, background: true, logo: true },
  seasons: [],
  saved: false,
  watched: [],
  next: null,
  play_target: { video: 'tt0063350', resume_at: null },
  downloads: [],
};

const episodes = [
  episodeInfo(1, 1, 'Pilot', 1221446400, 'A chemistry teacher receives a diagnosis and decides to cook meth with a former student.'),
  episodeInfo(1, 2, "Cat's in the Bag...", 1222051200, 'The two try to deal with what happened in the desert.'),
  episodeInfo(1, 3, "...And the Bag\'s in the River", 1222656000, 'Walt and Jesse try to agree on what to do next.'),
  episodeInfo(1, 4, 'Cancer Man', 1223260800, 'Walt tells his family about his illness.'),
  episodeInfo(1, 5, 'Gray Matter', 1223865600, 'An old friend offers Walt a way out of his situation.'),
  episodeInfo(1, 6, 'Crazy Handful of Nothin\'', 1224633600, 'Walt takes a more direct hand in the arrangements.'),
  episodeInfo(1, 7, 'A No-Rough-Stuff-Type Deal', 1225238400, 'The first large order proves harder to fill than expected.'),
];

const seriesTitle = {
  id: seriesCard.id,
  kind: 'series',
  name: seriesCard.name,
  year: seriesCard.year,
  rating: seriesCard.rating,
  synopsis,
  genres: ['Crime', 'Drama'],
  runtime_min: 49,
  cast: ['Bryan Cranston', 'Anna Gunn', 'Aaron Paul', 'Dean Norris', 'Betsy Brandt', 'RJ Mitte'],
  countries: ['US'],
  art: { poster: true, background: true, logo: false },
  seasons: [{ number: 1, episodes }],
  saved: false,
  watched: [],
  next: null,
  play_target: { video: 'tt0903747:1:1', resume_at: null },
  downloads: [],
};

const releases = [
  'Sintel.2010.1080p.BluRay.x264-GROUP',
  'Sintel.2010.720p.WEB-DL.x264-GROUP',
  'Sintel.2010.2160p.UHD.BluRay.x265-GROUP',
  'Sintel (2010) [1080p] [Multi-Sub]',
  'Sintel.2010.HDRip.XviD-OLD',
  'Sintel.2010.1080p.WEBRip.DDP5.1.H.264-NTb',
  'Sintel.2010.480p.BRRip.x264-MINI',
  'Sintel.2010.PROPER.1080p.BluRay.x264-DEPTH',
  'Sintel.2010.720p.BluRay.x264-ANOTHER',
  'Sintel.2010.1080p.BluRay.x265-HEVC',
  'Sintel.2010.1080p.HDPack',
  'Sintel.2010.CAM.XviD-LATE',
].map((name, i) => ({
  id: hash(i + 1),
  name,
  size: 2_147_483_648 - i * 123_456_789,
  seeders: 1200 - i * 77,
  leechers: 12 + i * 3,
  published: now() - (i + 1) * 86400,
  category: 'video',
  flags: i === 2 ? ['public_domain'] : [],
  sources: ['MockSource'],
  magnet: `magnet:?xt=urn:btih:${hash(i + 1)}&dn=${encodeURIComponent(name)}`,
  torrent_url: null,
  info_url: null,
  span: null,
  swarm: null,
  spoken: null,
  failed: null,
}));

const results = { releases, total: releases.length, hidden_adult: 2, sources: [] };
const titleResults = { releases: releases.slice(0, 5), total: 5, hidden_adult: 0, sources: [] };

function job(i, overrides) {
  return {
    id: hash(30 + i),
    info_hash: { v1: hash(30 + i) },
    name: null,
    dir: '/home/ashish/Downloads',
    path: null,
    state: 'downloading',
    progress: {
      size: 1_610_612_736,
      verified: 0,
      down_rate: 0,
      up_rate: 0,
      peers: 0,
      seeds: 0,
    },
    selection: { kind: 'all' },
    added_at: now() - 3600,
    place: 'folder',
    ...overrides,
  };
}

const jobs = [
  job(1, {
    name: 'Sintel.2010.1080p.BluRay.x264-GROUP',
    path: '/home/ashish/Downloads/Sintel.2010.1080p.BluRay.x264-GROUP',
    state: 'downloading',
    progress: {
      size: 2_147_483_648,
      verified: 1_073_741_824,
      piece_map: '4'.repeat(32) + '8'.repeat(32),
      down_rate: 4_294_967,
      up_rate: 123_456,
      peers: 14,
      seeds: 6,
      eta: 312,
    },
  }),
  job(2, {
    name: 'Breaking.Bad.S01.720p.BluRay.x264-GROUP',
    path: '/home/ashish/Downloads/Breaking.Bad.S01.720p.BluRay.x264-GROUP',
    state: 'paused',
    progress: {
      size: 6_442_450_944,
      verified: 2_147_483_648,
      down_rate: 0,
      up_rate: 0,
      peers: 3,
      seeds: 1,
    },
  }),
  job(3, {
    name: 'Night.of.the.Living.Dead.1968.1080p.BluRay.x264-GROUP',
    path: '/home/ashish/Downloads/Night.of.the.Living.Dead.1968.1080p.BluRay.x264-GROUP',
    state: 'done',
    finished_at: now() - 1800,
    place: 'plays',
    progress: {
      size: 1_610_612_736,
      verified: 1_610_612_736,
      down_rate: 0,
      up_rate: 0,
      peers: 0,
      seeds: 0,
    },
  }),
];

const files = [
  { index: 0, path: 'Night.of.the.Living.Dead.1968.1080p.BluRay.x264-GROUP.mkv', size: 1_610_612_736, selected: true, verified: 1_610_612_736 },
  { index: 1, path: 'Night.of.the.Living.Dead.1968.1080p.BluRay.x264-GROUP.en.srt', size: 47_123, selected: true, verified: 47_123 },
];

const playJob = job(3, {
  name: 'Sintel.2010.1080p.webm',
  path: '/home/ashish/Downloads/Sintel.2010.1080p.webm',
  state: 'done',
  finished_at: now() - 600,
  place: 'plays',
  progress: {
    size: 65_536,
    verified: 65_536,
    down_rate: 0,
    up_rate: 0,
    peers: 0,
    seeds: 0,
  },
});

const playInfo = {
  id: playJob.id,
  name: 'Sintel.2010.1080p.webm',
  job: playJob,
  files: [{ index: 0, path: 'Sintel.2010.1080p.webm', size: 65_536, selected: true, verified: 65_536 }],
  total_size: 65_536,
  video: { index: 0, path: 'Sintel.2010.1080p.webm', size: 65_536, url: '/sample.webm', offset: 0 },
  subtitles: [],
};

const mediaInfo = {
  duration: 6.0,
  container: 'webm',
  video: { stream: 0, codec: 'vp8', mime: 'video/webm; codecs="vp8"', width: 320, height: 180, bit_depth: 8, hdr: false, fps: 24.0 },
  audio: [],
  subtitles: [],
  direct: 'video/webm',
  ffmpeg: 'ready',
  chapters: [],
};

function tmdbItems(prefix, count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}${i + 1}`,
    media_type: i % 3 === 0 ? 'tv' : 'movie',
    title: `${prefix === 'trend' ? 'Trending' : 'Saved'} title ${i + 1} with a long name`,
    year: String(2020 + (i % 5)),
    poster: `/poster-${prefix}-${i}.jpg`,
    rating: 6.5 + (i % 4) * 0.7,
    overview: 'A recorded description for the layout test.',
  }));
}

const tmdbHome = {
  configured: true,
  connected: true,
  username: 'ashish',
  sections: [
    { key: 'trending', title: 'Trending this week', items: tmdbItems('trend', 8) },
    { key: 'watchlist', title: 'From your watchlist', items: tmdbItems('saved', 6) },
  ],
};

const home = {
  continue: [
    { title: filmCard, video: 'tt0063350', episode: null, resume_at: 1234.0, duration: 5760.0 },
    { title: seriesCard, video: 'tt0903747:1:1', episode: episodes[0], resume_at: 300.0, duration: 2700.0 },
    { title: card('tt0111161', 'film', 'The Shawshank Redemption', 1994, 9.3), video: 'tt0111161', episode: null, resume_at: 0.0, duration: 8520.0 },
  ],
  saved: [filmCard, seriesCard, card('tt0111161', 'film', 'The Shawshank Redemption', 1994, 9.3), card('tt0468569', 'film', 'The Dark Knight', 2008, 9.0), card('tt1375666', 'film', 'Inception', 2010, 8.8), card('tt0137523', 'film', 'Fight Club', 1999, 8.8)],
};

const titleCards = home.saved.concat([filmCard]);

const expiry = now() + 600;
const qr = Array.from({ length: 25 }, (_, y) =>
  Array.from({ length: 25 }, (_, x) => ((x * 3 + y * 5 + (x * y) % 7) % 2 === 0 ? '1' : '0')).join(''),
);

const deviceList = {
  devices: [
    { id: 'ab12cd34', name: 'iPhone 15', added_at: now() - 86400 * 3, seen_at: now() - 45, seen_from: '192.168.1.40' },
    { id: 'ef56ab78', name: 'Living room TV', added_at: now() - 86400 * 12, seen_at: now() - 3600, seen_from: '192.168.1.51' },
  ],
  offer: {
    qr,
    code: '482913',
    url: 'http://studio-mac.local:47919/pair?code=482913',
    address: 'http://studio-mac.local:47919',
    lan_address: 'http://192.168.1.23:47919',
    tailnet_address: 'http://studio-mac.tail1234.ts.net:47919',
    expires_at: expiry,
  },
  unreachable: null,
};

const tmdbStatus = { configured: true, connected: true, username: 'ashish', account_id: '12345' };

// A pixel is enough for every picture in a layout test.
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X1uJvwAAAABJRU5ErkJggg==',
  'base64',
);

export function searchLines(all) {
  const split = all.slice(0, Math.ceil(all.length / 2));
  const update = { type: 'update', result: { releases: split, total: all.length, hidden_adult: 2, sources: [] }, pending: ['MockSource'] };
  const done = { type: 'done', result: { releases: all, total: all.length, hidden_adult: 2, sources: [] } };
  return JSON.stringify(update) + '\n' + JSON.stringify(done) + '\n';
}

export function titleSourceLines(all) {
  const done = { type: 'done', result: all };
  return JSON.stringify(done) + '\n';
}

export function apiReply(pathname, searchParams, bodyText) {
  const q = searchParams;
  const json = (value, status = 200) => ({ status, type: 'application/json', body: JSON.stringify(value) });
  const lines = (value) => ({ status: 200, type: 'text/plain', body: value });

  if (pathname === '/api/version') return json({ version: '0.9.4', notice: null });
  if (pathname === '/api/me') return json({ asker: 'mac' });
  if (pathname === '/api/home') return json(home);
  if (pathname === '/api/tmdb/home') return json(tmdbHome);
  if (pathname === '/api/tmdb/status') return json(tmdbStatus);
  if (pathname === '/api/devices') return json(deviceList);
  if (pathname === '/api/tvs') return json({ tvs: [], casts: [] });
  if (pathname === '/api/files') return json({ files });
  if (pathname === '/api/titles') return json({ titles: titleCards, offline: false });
  if (pathname === '/api/search') return lines(searchLines(releases));
  if (pathname === '/api/title/sources') return lines(titleSourceLines(titleResults));
  if (pathname === '/api/title/play') return lines(titleSourceLines({ ...titleResults }));
  if (pathname === '/api/title') {
    const id = q.get('id');
    return json(id === 'tt0903747' ? seriesTitle : filmTitle);
  }
  if (pathname === '/api/play') return json(playInfo);
  if (pathname === '/api/media') return json(mediaInfo);
  if (pathname === '/api/library') return json({ saved: true });
  if (pathname === '/api/watched' || pathname === '/api/watched/forget') return json({});
  if (pathname === '/api/subtitles/online') return json({ title: null, subtitles: [], hashed: false });
  if (pathname === '/api/thumbnail') return { status: 404, type: 'text/plain', body: '' };
  if (pathname === '/api/title/art' || pathname === '/api/tmdb/image') return { status: 200, type: 'image/png', body: PNG };
  if (pathname.startsWith('/api/')) {
    console.log(`layout-test: unrecorded API request ${pathname}${bodyText ? ` body=${bodyText}` : ''}`);
    return json({ error: { code: 'internal', message: 'No recorded answer' } }, 404);
  }
  return null;
}

export function eventStream() {
  return `retry: 60000\ndata: ${JSON.stringify({ event: 'snapshot', jobs })}\n\n`;
}

export const fixtures = { jobs, releases, filmTitle, seriesTitle, home, tmdbHome, deviceList, playInfo, mediaInfo };
