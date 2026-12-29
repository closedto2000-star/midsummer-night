import fs from 'node:fs';
import path from 'node:path';
import {
  DATA_PATH,
  enrichWithTmdb,
  loadStore,
  mergeMovies,
  parseRating,
  saveStore,
  sleep,
  splitDoubanTitle,
  upgradeDoubanPoster,
} from './lib/enrich.mjs';

function parseCsv(text) {
  const rows = []; let row = []; let field = ''; let inQuotes = false;
  const clean = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field.trim()); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field.trim()); if (row.some((v) => v !== '')) rows.push(row); }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols) => { const obj = {}; headers.forEach((h, idx) => (obj[h] = cols[idx] ?? '')); return obj; });
}

function pick(obj, keys) { for (const k of keys) if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') return String(obj[k]).trim(); return ''; }
function normalizeDate(raw = '') { const m = String(raw).match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; }

function normalizeRecord(item, includeAllStatus) {
  const status = pick(item, ['状态', '标记状态', 'status', 'type', 'category']).toLowerCase();
  if (!includeAllStatus && status) {
    const isWatched = status.includes('看过') || status.includes('collect') || status.includes('watched') || status.includes('done');
    const isOther = status.includes('想看') || status.includes('在看') || status.includes('wish') || status.includes('do');
    if (!isWatched && isOther) return null;
  }
  const rawTitle = pick(item, ['片名', '标题', '电影名', '名称', 'title_cn', 'title', 'name']);
  if (!rawTitle) return null;
  const { title_cn, title_orig: parsedOrig } = splitDoubanTitle(rawTitle);
  const explicitOrig = pick(item, ['原名/别名', '原名', '英文名', '外文名', 'title_orig', 'original_title', 'orig_title']);
  const url = pick(item, ['豆瓣链接', '链接', '条目链接', 'douban_url', 'url', 'subject_url', 'link']);
  const idFromUrl = url.match(/subject\/(\d+)/)?.[1] || '';
  const doubanId = pick(item, ['豆瓣条目ID', 'douban_id', 'subject_id', '条目ID', 'id']) || idFromUrl;
  if (url && (url.includes('book.douban.com') || url.includes('music.douban.com'))) return null;
  const info = pick(item, ['影片信息']);
  const watchedDate = normalizeDate(pick(item, ['标记日期', '创建时间', '标记时间', '观看日期', '打分日期', '日期', 'watched_date', 'create_time', 'date']));
  const ratingRaw = pick(item, ['星级', '我的评分', '我的评分(10分)', '个人评分', '评分', 'rating', 'my_rating', 'score']);
  const comment = pick(item, ['短评', '评论', '我的短评', '备注', 'comment', 'review']).replace(/\s*\(\d+\s*有用\)\s*$/, '');
  const yearMatch = (pick(item, ['年份', '上映年份', '发行年份', 'year', 'release_year']) || info).match(/(19|20)\d{2}/);
  const runtimeRaw = pick(item, ['片长', 'runtime']) || (info.match(/(\d+)\s*分钟/) ? `${info.match(/(\d+)\s*分钟/)[1]}m` : '');
  const director = pick(item, ['导演', 'director']);
  const posterDouban = upgradeDoubanPoster(pick(item, ['封面链接', '封面', '海报', '图片', 'poster_douban', 'cover', 'poster', 'pic']));
  return {
    douban_id: doubanId, title_cn, title_orig: explicitOrig || parsedOrig, year: yearMatch ? yearMatch[0] : '',
    director, runtime: runtimeRaw, genres: [], watched_date: watchedDate, rating: parseRating(ratingRaw), comment,
    douban_url: url ? (url.endsWith('/') ? url : `${url}/`) : doubanId ? `https://movie.douban.com/subject/${doubanId}/` : '',
    tmdb_url: '', poster_tmdb: pick(item, ['poster_tmdb']), poster_douban: posterDouban,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const fileArg = args.find((a) => !a.startsWith('--'));
  const replaceMode = args.includes('--replace');
  const skipTmdb = args.includes('--no-tmdb');
  const includeAll = args.includes('--all');
  if (!fileArg) { console.log('用法: node scripts/import-douban.mjs <豆瓣导出.csv或.json>'); process.exit(1); }
  const absPath = path.resolve(process.cwd(), fileArg);
  const content = fs.readFileSync(absPath, 'utf-8');
  const rawRows = absPath.toLowerCase().endsWith('.json')
    ? (() => { const p = JSON.parse(content); return Array.isArray(p) ? p : p.movies || p.items || p.data || []; })()
    : parseCsv(content);
  const incoming = rawRows.map((r) => normalizeRecord(r, includeAll)).filter(Boolean);
  const store = replaceMode ? { updated_at: '', owner: loadStore(DATA_PATH).owner, movies: [] } : loadStore(DATA_PATH);
  const { movies, added, updated } = mergeMovies(store.movies, incoming);
  store.movies = movies;
  saveStore(store, DATA_PATH);
  console.log(`已写入 data/movies.json：新增 ${added} 部，更新 ${updated} 部，当前共 ${store.movies.length} 部。`);
  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();
  if (!skipTmdb && tmdbKey) {
    const targets = store.movies.filter((m) => !m.poster_tmdb || !m.title_orig);
    for (let i = 0; i < targets.length; i++) {
      await enrichWithTmdb(targets[i], tmdbKey);
      if ((i + 1) % 15 === 0 || i === targets.length - 1) saveStore(store, DATA_PATH);
      await sleep(260);
    }
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
