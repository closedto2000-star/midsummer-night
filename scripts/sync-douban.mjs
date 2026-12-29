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

function decodeXmlEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function getTag(block, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function toBeijingDate(pubDateStr) {
  const d = new Date(pubDateStr);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function parseDoubanRss(xml) {
  const items = [];
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  for (const block of itemMatches) {
    const rawTitle = getTag(block, 'title');
    const link = getTag(block, 'link');
    const pubDate = getTag(block, 'pubDate');
    const desc = getTag(block, 'description');
    if (!rawTitle.startsWith('看过')) continue;
    const idMatch = link.match(/movie\.douban\.com\/subject\/(\d+)/);
    if (!idMatch) continue;
    const { title_cn, title_orig } = splitDoubanTitle(rawTitle);
    const imgMatch = desc.match(/<img[^>]+src=["']([^"']+)["']/i);
    const ratingMatch = desc.match(/推荐[:：]\s*(力荐|推荐|还行|较差|很差)/);
    const plainDesc = desc.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\r/g, '').trim();
    let comment = '';
    const commentMatch = plainDesc.match(/备注[:：]\s*([\s\S]+)$/);
    if (commentMatch) comment = commentMatch[1].trim();
    else {
      const lines = plainDesc.split('\n').map((l) => l.trim()).filter((l) => l && !/^推荐[:：]/.test(l) && !/^标签[:：]/.test(l));
      if (lines.length) comment = lines.join(' ');
    }
    items.push({
      douban_id: idMatch[1], title_cn, title_orig, year: '', director: '', runtime: '', genres: [],
      watched_date: toBeijingDate(pubDate), rating: ratingMatch ? parseRating(ratingMatch[1]) : 0,
      comment, douban_url: `https://movie.douban.com/subject/${idMatch[1]}/`, tmdb_url: '',
      poster_tmdb: '', poster_douban: imgMatch ? upgradeDoubanPoster(imgMatch[1]) : '',
    });
  }
  return items;
}

async function runPool(items, concurrency, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
      await sleep(160);
    }
  });
  await Promise.all(runners);
}

async function main() {
  const doubanId = (process.env.DOUBAN_ID || '').trim();
  const tmdbKey = (process.env.TMDB_API_KEY || '').trim();
  const ownerName = (process.env.SHELF_OWNER || '').trim();
  const enrichLimit = Math.max(0, Number(process.env.ENRICH_LIMIT || 300) || 300);

  if (!doubanId && !tmdbKey) {
    console.error('请至少配置 DOUBAN_ID 或 TMDB_API_KEY。');
    process.exit(1);
  }

  const store = loadStore(DATA_PATH);
  const ownerChanged = Boolean(ownerName && store.owner !== ownerName);
  if (ownerName) store.owner = ownerName;

  let added = 0;
  let updated = 0;

  if (doubanId) {
    const rssUrl = `https://www.douban.com/feed/people/${encodeURIComponent(doubanId)}/interests`;
    console.log(`正在拉取豆瓣动态 RSS: ${rssUrl}`);
    const res = await fetch(rssUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) {
      console.warn(`拉取豆瓣 RSS 返回 HTTP ${res.status}，将继续执行 TMDB 补全。`);
    } else {
      const xml = await res.text();
      if (xml.includes('<rss') || xml.includes('<channel')) {
        const fetched = parseDoubanRss(xml);
        console.log(`从 RSS 解析到 ${fetched.length} 条“看过”的影视记录。`);
        const merged = mergeMovies(store.movies, fetched);
        store.movies = merged.movies;
        added = merged.added;
        updated = merged.updated;
      }
    }
  }

  let enrichedCount = 0;
  let checkedCount = 0;

  if (tmdbKey && enrichLimit > 0) {
    const needEnrich = store.movies
      .filter((m) => !m.tmdb_checked && (!m.poster_tmdb || (m.title_orig || '').endsWith('...') || (!m.title_orig && !m.title_en)))
      .slice(0, enrichLimit);

    if (needEnrich.length) {
      console.log(`开始用 TMDB API 补全 ${needEnrich.length} 部影片的原版高清海报与中英文译名（并发 3）...`);
      await runPool(needEnrich, 3, async (movie) => {
        const ok = await enrichWithTmdb(movie, tmdbKey);
        checkedCount++;
        if (ok) enrichedCount++;
        if (checkedCount % 60 === 0) {
          saveStore(store, DATA_PATH);
          console.log(`  进度: ${checkedCount}/${needEnrich.length}（已成功补全 ${enrichedCount} 部）`);
        }
      });
    } else {
      console.log('所有影片均已完成 TMDB 检查。');
    }
  }

  if (added > 0 || updated > 0 || checkedCount > 0 || ownerChanged) {
    saveStore(store, DATA_PATH);
    console.log(`同步完成：新增 ${added} 部，更新 ${updated} 部，TMDB 补全 ${enrichedCount}/${checkedCount} 部。总计 ${store.movies.length} 部。`);
  } else {
    console.log(`暂无变化（当前总计 ${store.movies.length} 部）。`);
  }
}

main().catch((err) => { console.error(err.message || err); process.exit(1); });
