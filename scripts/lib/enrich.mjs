import fs from 'node:fs';
import path from 'node:path';

export const DATA_PATH = path.resolve(process.cwd(), 'data', 'movies.json');

export function loadStore(filePath = DATA_PATH) {
  if (!fs.existsSync(filePath)) return { updated_at: '', owner: 'Midsummer Night', movies: [] };
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  if (Array.isArray(raw)) return { updated_at: '', owner: 'Midsummer Night', movies: raw };
  return {
    updated_at: raw.updated_at || '',
    owner: raw.owner || 'Midsummer Night',
    movies: Array.isArray(raw.movies) ? raw.movies : [],
  };
}

export function saveStore(store, filePath = DATA_PATH) {
  const sorted = [...store.movies].sort((a, b) => {
    const da = a.watched_date || '0000-00-00';
    const db = b.watched_date || '0000-00-00';
    const d = db.localeCompare(da);
    if (d !== 0) return d;
    return String(b.douban_id || '').localeCompare(String(a.douban_id || ''));
  });
  const width = Math.max(3, String(sorted.length).length);
  sorted.forEach((m, i) => {
    m.no = String(sorted.length - i).padStart(width, '0');
  });
  const payload = { updated_at: new Date().toISOString(), owner: store.owner || 'Midsummer Night', movies: sorted };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const jsonText = JSON.stringify(payload, null, 2);
  fs.writeFileSync(filePath, jsonText + '\n', 'utf-8');
  fs.writeFileSync(path.join(path.dirname(filePath), 'movies-data.js'), `window.INITIAL_MOVIES_DATA = ${jsonText};\n`, 'utf-8');
  return payload;
}

export function splitDoubanTitle(raw = '') {
  const cleaned = String(raw).replace(/^看过\s*/, '').replace(/\s+/g, ' ').trim();
  const m = cleaned.match(/^(.+?)\s+([A-Za-z0-9À-ž'":.,!?&\-/ ]{3,})$/);
  if (m && /[\u4e00-\u9fff]/.test(m[1])) return { title_cn: m[1].trim(), title_orig: m[2].trim() };
  return { title_cn: cleaned, title_orig: '' };
}

export function upgradeDoubanPoster(url = '') {
  if (!url) return '';
  return String(url)
    .replace('/s_ratio_poster/', '/l_ratio_poster/')
    .replace('/m_ratio_poster/', '/l_ratio_poster/')
    .replace('/spst/', '/lpst/');
}

export function parseRating(val) {
  if (val === null || val === undefined || val === '') return 0;
  const s = String(val).trim();
  const map = { 力荐: 5, 推荐: 4, 还行: 3, 较差: 2, 很差: 1 };
  if (map[s]) return map[s];
  if (s.includes('★')) return Math.min(5, (s.match(/★/g) || []).length);
  const num = Number(s.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (num > 5) return Number((num / 2).toFixed(1));
  return Number(num.toFixed(1));
}

export function movieIdentity(m) {
  return m.douban_id ? `db:${m.douban_id}` : `title:${(m.title_cn || '').toLowerCase()}|${m.year || ''}`;
}

export function mergeMovies(existingList, incomingList) {
  const byKey = new Map();
  for (const m of existingList) byKey.set(movieIdentity(m), { ...m });
  let added = 0;
  let updated = 0;
  for (const inc of incomingList) {
    const key = movieIdentity(inc);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, { ...inc });
      added++;
      continue;
    }
    const merged = {
      ...prev,
      title_cn: prev.title_cn || inc.title_cn,
      title_orig: prev.title_orig && !prev.title_orig.endsWith('...') ? prev.title_orig : inc.title_orig || prev.title_orig,
      year: prev.year || inc.year,
      release_date: prev.release_date || inc.release_date || '',
      imdb_id: prev.imdb_id || inc.imdb_id || '',
      media_type: prev.media_type || inc.media_type || '',
      director: prev.director || inc.director,
      runtime: prev.runtime || inc.runtime,
      genres: prev.genres?.length ? prev.genres : inc.genres || [],
      watched_date: inc.watched_date || prev.watched_date,
      rating: inc.rating || prev.rating || 0,
      comment: inc.comment || prev.comment || '',
      douban_url: inc.douban_url || prev.douban_url || '',
      tmdb_url: prev.tmdb_url || inc.tmdb_url || '',
      poster_tmdb: prev.poster_tmdb || inc.poster_tmdb || '',
      poster_douban: inc.poster_douban || prev.poster_douban || '',
    };
    if (JSON.stringify(merged) !== JSON.stringify(prev)) {
      byKey.set(key, merged);
      updated++;
    }
  }
  return { movies: Array.from(byKey.values()), added, updated };
}

function extractSeasonInfo(titleCn = '', titleOrig = '') {
  const cnNumMap = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  let season = null;
  let cleanCn = titleCn;
  let cleanOrig = titleOrig;
  const cnMatch = titleCn.match(/\s*第([一二三四五六七八九十\d]+)季/);
  if (cnMatch) {
    season = cnNumMap[cnMatch[1]] || Number(cnMatch[1]) || null;
    cleanCn = titleCn.replace(/\s*第[一二三四五六七八九十\d]+季.*$/, '').trim();
  }
  const origMatch = titleOrig.match(/\s*(?:Season|Säsong|Saison|시즌)\s*(\d+)/i);
  if (origMatch) {
    if (!season) season = Number(origMatch[1]) || null;
    cleanOrig = titleOrig.replace(/\s*(?:Season|Säsong|Saison|시즌)\s*\d+.*$/i, '').trim();
  }
  return { season, cleanCn, cleanOrig };
}

function normTitle(s = '') {
  return String(s)
    .toLowerCase()
    .replace(/[\s\-_:：·•.,!?'"()（）【】《》/]/g, '');
}

function isPureCjk(s = '') {
  const str = String(s).trim();
  return Boolean(str) && /[\u4e00-\u9fff]/.test(str) && !/[A-Za-z\uAC00-\uD7AF\u3040-\u30FF]/.test(str);
}

async function tmdbFetch(endpoint, apiKey) {
  const isBearer = apiKey.length > 40 && apiKey.includes('.');
  const url = new URL(`https://api.themoviedb.org/3${endpoint}`);
  const headers = { Accept: 'application/json' };
  if (isBearer) headers.Authorization = `Bearer ${apiKey}`;
  else url.searchParams.set('api_key', apiKey);
  const res = await fetch(url, { headers });
  if (res.status === 429) {
    await sleep(1200);
    const retry = await fetch(url, { headers });
    if (!retry.ok) throw new Error(`TMDB HTTP ${retry.status}`);
    return retry.json();
  }
  if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`);
  return res.json();
}

function pickOriginalPoster(posters = [], origLang = '', fallback = '') {
  if (!Array.isArray(posters) || !posters.length) return fallback;
  const sortBest = (list) =>
    [...list].sort((a, b) => (b.vote_average || 0) * Math.log1p(b.vote_count || 1) - (a.vote_average || 0) * Math.log1p(a.vote_count || 1));
  if (origLang) {
    const exact = sortBest(posters.filter((p) => p.iso_639_1 === origLang));
    if (exact.length) return exact[0].file_path;
  }
  const en = sortBest(posters.filter((p) => p.iso_639_1 === 'en'));
  if (en.length) return en[0].file_path;
  const noLang = sortBest(posters.filter((p) => !p.iso_639_1));
  if (noLang.length) return noLang[0].file_path;
  return sortBest(posters)[0]?.file_path || fallback;
}

function scoreCandidate(cand, type, movie, ctx) {
  let score = 0;
  const relDate = String(cand.release_date || cand.first_air_date || '');
  const candYear = /^\d{4}/.test(relDate) ? Number(relDate.slice(0, 4)) : 0;

  if (movie.release_date && relDate && relDate === movie.release_date) {
    score += 120;
  } else if (ctx.targetYear && candYear) {
    const diff = Math.abs(candYear - ctx.targetYear);
    if (diff === 0) score += 55;
    else if (diff === 1) score += 18;
    else if (diff <= 3) score -= 18;
    else score -= 90;
  }

  const candTitles = [cand.original_title, cand.original_name, cand.title, cand.name].map(normTitle).filter(Boolean);
  const exactOrig = ctx.normOrig && candTitles.some((t) => t === ctx.normOrig);
  const exactCn = ctx.normCn && candTitles.some((t) => t === ctx.normCn);
  if (exactOrig) score += 60;
  else if (exactCn) score += 50;
  else if (
    (ctx.normOrig && candTitles.some((t) => t.includes(ctx.normOrig) || ctx.normOrig.includes(t))) ||
    (ctx.normCn && candTitles.some((t) => t.includes(ctx.normCn) || ctx.normCn.includes(t)))
  ) {
    score += 20;
  } else {
    score -= 25;
  }

  if (ctx.isLikelyTv) {
    score += type === 'tv' ? 42 : -18;
  } else if (ctx.isLikelyMovie) {
    score += type === 'movie' ? 24 : -6;
  }

  const candUrl = `https://www.themoviedb.org/${type}/${cand.id}`;
  const ownerDoubanId = ctx.usedTmdbUrls?.get(candUrl);
  if (ownerDoubanId && ownerDoubanId !== String(movie.douban_id || '') && (type === 'movie' || !ctx.season)) {
    score -= 85;
  }

  if (cand.poster_path) score += 8;
  score += Math.min(12, Math.log1p(Number(cand.popularity) || 0) * 2);
  return score;
}

export async function enrichWithTmdb(movie, apiKey, opts = {}) {
  if (!apiKey) return false;
  if (String(movie.poster_tmdb || '').startsWith('./posters/')) {
    movie.tmdb_checked = true;
    return false;
  }

  const origTruncated = (movie.title_orig || '').endsWith('...');
  const rawOrig = origTruncated ? '' : movie.title_orig || '';
  const { season, cleanCn, cleanOrig } = extractSeasonInfo(movie.title_cn || '', rawOrig);
  const queries = [cleanOrig, cleanCn].filter((q, idx, arr) => q && arr.indexOf(q) === idx);

  const genres = Array.isArray(movie.genres) ? movie.genres : [];
  const rtMatch = String(movie.runtime || '').match(/(\d+)/);
  const rt = rtMatch ? Number(rtMatch[1]) : 0;
  const isShortOrStandup = genres.includes('短片') || genres.includes('脱口秀');
  const isLikelyTv = movie.media_type === 'tv' || Boolean(season) || (rt >= 15 && rt <= 68 && !isShortOrStandup);
  const isLikelyMovie = movie.media_type === 'movie' || (!isLikelyTv && !season && rt >= 80);
  const targetYear = movie.year && /^\d{4}$/.test(movie.year) ? Number(movie.year) : 0;
  const order = isLikelyTv ? ['tv', 'movie'] : ['movie', 'tv'];

  const ctx = {
    targetYear,
    season,
    normOrig: normTitle(cleanOrig),
    normCn: normTitle(cleanCn),
    isLikelyTv,
    isLikelyMovie,
    usedTmdbUrls: opts.usedTmdbUrls || null,
  };

  try {
    let mediaType = '';
    let hitId = 0;
    let hit = null;

    // Path 0: Honor explicit/locked tmdb_url directly
    const explicitMatch = String(movie.tmdb_url || '').match(/themoviedb\.org\/(movie|tv)\/(\d+)/i);
    if (explicitMatch) {
      mediaType = explicitMatch[1].toLowerCase();
      hitId = Number(explicitMatch[2]);
    }

    // Path 1: Deterministic lookup via IMDb ID extracted from Douban subject page
    if (!hitId && movie.imdb_id && /^tt\d{6,10}$/i.test(String(movie.imdb_id).trim())) {
      try {
        const found = await tmdbFetch(`/find/${encodeURIComponent(String(movie.imdb_id).trim())}?external_source=imdb_id&language=zh-CN`, apiKey);
        const tvHit = (found.tv_results || [])[0];
        const mvHit = (found.movie_results || [])[0];
        if (isLikelyTv && tvHit) {
          mediaType = 'tv';
          hitId = tvHit.id;
          hit = tvHit;
        } else if (mvHit) {
          mediaType = 'movie';
          hitId = mvHit.id;
          hit = mvHit;
        } else if (tvHit) {
          mediaType = 'tv';
          hitId = tvHit.id;
          hit = tvHit;
        }
      } catch {}
    }

    // Path 2: Multi-signal title + date + media-type search
    if (!hitId) {
      if (!queries.length) {
        movie.tmdb_checked = true;
        return false;
      }
      const candidates = new Map();

      for (const type of order) {
        for (const q of queries) {
          if (targetYear && !season) {
            const yearParam = type === 'movie' ? `&year=${targetYear}` : `&first_air_date_year=${targetYear}`;
            const resY = await tmdbFetch(`/search/${type}?query=${encodeURIComponent(q)}&language=zh-CN${yearParam}`, apiKey);
            for (const r of (resY.results || []).slice(0, 6)) {
              const k = `${type}:${r.id}`;
              if (!candidates.has(k)) candidates.set(k, { type, cand: r });
            }
          }
          const resAll = await tmdbFetch(`/search/${type}?query=${encodeURIComponent(q)}&language=zh-CN`, apiKey);
          for (const r of (resAll.results || []).slice(0, 6)) {
            const k = `${type}:${r.id}`;
            if (!candidates.has(k)) candidates.set(k, { type, cand: r });
          }
        }
      }

      if (!candidates.size) {
        movie.tmdb_checked = true;
        return false;
      }

      let bestEntry = null;
      let bestScore = -Infinity;
      for (const entry of candidates.values()) {
        const s = scoreCandidate(entry.cand, entry.type, movie, ctx);
        if (s > bestScore) {
          bestScore = s;
          bestEntry = entry;
        }
      }

      if (!bestEntry || bestScore < 30) {
        movie.tmdb_checked = true;
        return false;
      }

      hit = bestEntry.cand;
      mediaType = bestEntry.type;
      hitId = hit.id;
    }

    movie.tmdb_checked = true;
    const origLang = hit?.original_language || '';
    const detail = await tmdbFetch(
      `/${mediaType}/${hitId}?language=zh-CN&append_to_response=credits,images&include_image_language=${Array.from(new Set([origLang, 'en', 'zh', 'ja', 'ko', 'null'].filter(Boolean))).join(',')}`,
      apiKey
    );

    const finalOrigLang = detail.original_language || origLang;
    let posterPath = pickOriginalPoster(detail.images?.posters, finalOrigLang, detail.poster_path || hit?.poster_path || '');
    if (mediaType === 'tv' && season) {
      try {
        const sDetail = await tmdbFetch(
          `/tv/${hitId}/season/${season}?language=zh-CN&append_to_response=images&include_image_language=${Array.from(new Set([finalOrigLang, 'en', 'null'].filter(Boolean))).join(',')}`,
          apiKey
        );
        const sp = pickOriginalPoster(sDetail?.images?.posters, finalOrigLang, sDetail?.poster_path || '');
        if (sp) posterPath = sp;
      } catch {}
    }

    const origTitle = detail.original_title || detail.original_name || hit?.original_title || hit?.original_name || '';
    const cnTitle = detail.title || detail.name || '';
    const relDate = detail.release_date || detail.first_air_date || '';
    const runtimeNum = detail.runtime || (Array.isArray(detail.episode_run_time) ? detail.episode_run_time[0] : 0);

    let director = '';
    if (mediaType === 'movie') {
      director = (detail.credits?.crew || [])
        .filter((c) => c.job === 'Director')
        .map((c) => c.name)
        .slice(0, 2)
        .join(' / ');
    } else if (Array.isArray(detail.created_by) && detail.created_by.length) {
      director = detail.created_by.map((c) => c.name).slice(0, 2).join(' / ');
    }

    if (!movie.title_cn && cnTitle) movie.title_cn = cnTitle;

    const isChineseWork = /^(zh|cn|yue)$/i.test(finalOrigLang) || isPureCjk(origTitle);
    if (!isChineseWork && origTitle && (origTruncated || !movie.title_orig)) {
      if (origTitle !== movie.title_cn) {
        movie.title_orig = season && !/season/i.test(origTitle) ? `${origTitle} Season ${season}` : origTitle;
      }
    }

    if ((isChineseWork || !movie.title_orig) && !movie.title_en) {
      try {
        const enDetail = await tmdbFetch(`/${mediaType}/${hitId}?language=en-US`, apiKey);
        const enTitle = enDetail.title || enDetail.name || '';
        if (enTitle && /[A-Za-z]/.test(enTitle)) {
          movie.title_en = season && !/season/i.test(enTitle) ? `${enTitle} Season ${season}` : enTitle;
        }
      } catch {}
    }

    if (!movie.year && relDate) movie.year = relDate.slice(0, 4);
    if (!movie.release_date && relDate) movie.release_date = relDate;
    if (!movie.director && director) movie.director = director;
    if (!movie.runtime && runtimeNum) movie.runtime = `${runtimeNum}m`;
    if ((!movie.genres || !movie.genres.length) && Array.isArray(detail.genres)) {
      movie.genres = detail.genres.map((g) => g.name).slice(0, 4);
    }
    if (posterPath) movie.poster_tmdb = `https://image.tmdb.org/t/p/w500${posterPath}`;
    movie.tmdb_url = `https://www.themoviedb.org/${mediaType}/${hitId}`;
    if (opts.usedTmdbUrls && movie.douban_id) {
      opts.usedTmdbUrls.set(movie.tmdb_url, String(movie.douban_id));
    }
    return true;
  } catch (err) {
    console.warn(`  [TMDB 跳过] ${movie.title_cn}: ${err.message}`);
    return false;
  }
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
