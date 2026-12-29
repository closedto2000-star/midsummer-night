(() => {
  const PALETTES = [
    ['#1b3830', '#10241f', '#e9dec7', '#2d6a58'],
    ['#68141c', '#3d0a10', '#f7dca8', '#9f232c'],
    ['#8d3e53', '#4f1e2c', '#fff3ed', '#c46a82'],
    ['#a34719', '#5a230a', '#fff0db', '#cf6728'],
    ['#2c4559', '#182735', '#eef4f8', '#467496'],
    ['#1f3a52', '#112233', '#f6e5c8', '#c85a32'],
    ['#463d2d', '#221e15', '#ebe1c8', '#8f7649'],
    ['#54375a', '#2e1b33', '#f4e6f7', '#8a5994'],
    ['#2b4738', '#15251c', '#e6efe4', '#4e8064'],
    ['#5a3428', '#331b14', '#f7e4d7', '#a6573c'],
  ];

  const STORAGE_EDITS_KEY = 'douban_movie_shelf_edits_v1';
  const STORAGE_THEME_KEY = 'douban_movie_shelf_theme_v1';
  const STORAGE_TMDB_KEY = 'douban_movie_shelf_tmdb_key_v1';
  const PAGE_STEP = 24;

  const state = {
    rawMovies: [],
    movies: [],
    edits: {},
    owner: 'Midsummer Night',
    updatedAt: '',
    granularity: 'year',
    year: 'all',
    subTime: 'all',
    query: '',
    minRating: 0,
    commentOnly: false,
    showWatchedDate: false,
    partialOnly: false,
    reactionFilter: '',
    sort: 'watched_desc',
    visibleLimit: PAGE_STEP,
  };

  const els = {
    siteTitle: document.getElementById('siteTitle'),
    statTotal: document.getElementById('statTotal'),
    statPartial: document.getElementById('statPartial'),
    statSpan: document.getElementById('statSpan'),
    statAvg: document.getElementById('statAvg'),
    statUpdated: document.getElementById('statUpdated'),
    granTabs: document.querySelectorAll('[data-granularity]'),
    yearNav: document.getElementById('yearNav'),
    subTimeNav: document.getElementById('subTimeNav'),
    stage: document.getElementById('stage'),
    searchInput: document.getElementById('searchInput'),
    ratingFilter: document.getElementById('ratingFilter'),
    commentOnly: document.getElementById('commentOnly'),
    showWatchedDate: document.getElementById('showWatchedDate'),
    showWatchedWrap: document.getElementById('showWatchedWrap'),
    partialOnly: document.getElementById('partialOnly'),
    partialChipWrap: document.getElementById('partialChipWrap'),
    partialChipCount: document.getElementById('partialChipCount'),
    filterLove: document.getElementById('filterLove'),
    filterDislike: document.getElementById('filterDislike'),
    loveChipCount: document.getElementById('loveChipCount'),
    dislikeChipCount: document.getElementById('dislikeChipCount'),
    sortSelect: document.getElementById('sortSelect'),
    resultCount: document.getElementById('resultCount'),
    loadMoreWrap: document.getElementById('loadMoreWrap'),
    btnLoadMore: document.getElementById('btnLoadMore'),
    loadMoreHint: document.getElementById('loadMoreHint'),
    btnTheme: document.getElementById('btnTheme'),
    btnImportPreview: document.getElementById('btnImportPreview'),
    detailModal: document.getElementById('detailModal'),
    modalBody: document.getElementById('modalBody'),
    modalClose: document.getElementById('modalClose'),
    importModal: document.getElementById('importModal'),
    importClose: document.getElementById('importClose'),
    dropzone: document.getElementById('dropzone'),
    fileInput: document.getElementById('fileInput'),
    btnDownloadJs: document.getElementById('btnDownloadJs'),
    btnDownloadJson: document.getElementById('btnDownloadJson'),
    importStatus: document.getElementById('importStatus'),
    freeBatchSelect: document.getElementById('freeBatchSelect'),
    btnFetchFree: document.getElementById('btnFetchFree'),
    freeStatus: document.getElementById('freeStatus'),
    tmdbKeyInput: document.getElementById('tmdbKeyInput'),
    tmdbBatchSelect: document.getElementById('tmdbBatchSelect'),
    btnFetchTmdb: document.getElementById('btnFetchTmdb'),
    tmdbStatus: document.getElementById('tmdbStatus'),
    toast: document.getElementById('toast'),
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { els.toast.hidden = true; }, 2200);
  }

  function movieKey(m) { return String(m.douban_id || `${m.title_cn}_${m.year || ''}_${m.watched_date || ''}`); }
  function loadEdits() { try { const raw = localStorage.getItem(STORAGE_EDITS_KEY); return raw ? JSON.parse(raw) : {}; } catch { return {}; } }
  function saveEdits() { try { localStorage.setItem(STORAGE_EDITS_KEY, JSON.stringify(state.edits)); } catch { showToast('本地存储空间不足，请导出备份'); } }

  function applyEditsToMovies() {
    state.movies = state.rawMovies.map((base) => {
      const key = movieKey(base);
      const edit = state.edits[key];
      if (!edit) return { ...base };
      return { ...base, ...edit, progress: edit.progress ? { ...edit.progress } : base.progress ? { ...base.progress } : undefined };
    });
  }

  function hashIndex(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h) % PALETTES.length; }
  function getPalette(m) { return Array.isArray(m.palette) && m.palette.length === 4 ? m.palette : PALETTES[hashIndex(m.douban_id || m.title_cn || 'film')]; }
  function escapeHtml(str = '') { return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function formatStars(rating) { const r = Number(rating) || 0; if (!r) return ''; const full = Math.min(5, Math.max(0, Math.round(r))); return '★'.repeat(full) + '☆'.repeat(5 - full); }
  function formatCompactStars(rating) { const r = Number(rating) || 0; return r ? '★'.repeat(Math.min(5, Math.round(r))) : ''; }
  function getColumns() { const w = window.innerWidth; if (w < 460) return 2; if (w < 700) return 3; if (w < 940) return 4; if (w < 1140) return 5; return 6; }
  function parseRuntimeMinutes(runtimeStr) { const match = String(runtimeStr || '').match(/(\d+)/); return match ? Number(match[1]) : 0; }
  function isPartial(m) { return Boolean(m.progress && m.progress.status === 'partial'); }

  function getProgressDisplay(m) {
    if (!isPartial(m)) return null;
    const p = m.progress;
    const unit = p.unit === 'episodes' ? 'episodes' : 'minutes';
    const watched = Number(p.watched) > 0 ? Number(p.watched) : 0;
    const total = Number(p.total) > 0 ? Number(p.total) : 0;
    const pct = watched > 0 && total > 0 ? Math.min(100, Math.max(1, Math.round((watched / total) * 100))) : null;
    let label = '仅看了一部分';
    if (unit === 'episodes') {
      if (watched && total) label = `看到 第${watched}/${total}集`;
      else if (watched) label = `看到 第${watched}集`;
      else label = '剧集未看完';
    } else {
      if (watched && total) label = `看到 ${watched}/${total}分钟`;
      else if (watched) label = `看到 ${watched}分钟`;
      else label = '仅看了一部分';
    }
    return { unit, watched, total, pct, label, note: (p.note || '').trim() };
  }

  function isPureChinese(str = '') { const s = String(str).trim(); return Boolean(s) && /[\u4e00-\u9fff]/.test(s) && !/[A-Za-z]/.test(s); }
  function getSubtitleTitle(m) {
    const orig = String(m.title_orig || '').trim();
    const en = String(m.title_en || '').trim();
    const cn = String(m.title_cn || '').trim();
    if (orig && orig !== cn && !isPureChinese(orig)) return orig;
    if (en && en !== cn) return en;
    if (orig && orig !== cn) return orig;
    return '';
  }
  function needsEnglishTitle(m) { return !getSubtitleTitle(m) && isPureChinese(m.title_cn || ''); }

  function getDoubanUrl(m) {
    if (m.douban_url) return m.douban_url;
    if (m.douban_id) return `https://movie.douban.com/subject/${m.douban_id}/`;
    return `https://search.douban.com/movie/subject_search?search_text=${encodeURIComponent(m.title_cn || '')}`;
  }

  function getLetterboxdUrl(m) {
    if (m.letterboxd_url && /^https?:\/\//i.test(m.letterboxd_url.trim())) return m.letterboxd_url.trim();
    const sub = getSubtitleTitle(m).replace(/\.{3}$/, '').replace(/\bSeason\s*\d+\b/gi, '').replace(/\bS\d+\b/gi, '').trim();
    const cleanCn = String(m.title_cn || '').replace(/第[一二三四五六七八九十\d]+季/g, '').trim();
    return `https://letterboxd.com/search/${encodeURIComponent(sub || cleanCn)}/`;
  }

  const weekCache = new Map();
  function getIsoWeekInfo(dateStr) {
    if (!dateStr) return null;
    if (weekCache.has(dateStr)) return weekCache.get(dateStr);
    const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) { weekCache.set(dateStr, null); return null; }
    const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    const dayNum = dt.getUTCDay() || 7;
    const monday = new Date(dt); monday.setUTCDate(dt.getUTCDate() - (dayNum - 1));
    const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate() + 6);
    const thursday = new Date(monday); thursday.setUTCDate(monday.getUTCDate() + 3);
    const isoYear = thursday.getUTCFullYear();
    const jan4 = new Date(Date.UTC(isoYear, 0, 4));
    const jan4Day = jan4.getUTCDay() || 7;
    const week1Monday = new Date(jan4); week1Monday.setUTCDate(jan4.getUTCDate() - (jan4Day - 1));
    const weekNo = Math.floor((monday - week1Monday) / 604800000) + 1;
    const fmtMD = (obj) => `${String(obj.getUTCMonth() + 1).padStart(2, '0')}/${String(obj.getUTCDate()).padStart(2, '0')}`;
    const info = { key: `${isoYear}-W${String(weekNo).padStart(2, '0')}`, isoYear: String(isoYear), weekNo, range: `${fmtMD(monday)}–${fmtMD(sunday)}`, label: `${isoYear} 年 · 第 ${weekNo} 周`, shortLabel: `第${weekNo}周 ${fmtMD(monday)}–${fmtMD(sunday)}` };
    weekCache.set(dateStr, info);
    return info;
  }

  function getMovieMonthKey(m) { const str = String(m.watched_date || ''); return /^\d{4}-\d{2}/.test(str) ? str.slice(0, 7) : 'unknown'; }
  function getMovieYearKey(m) { const str = String(m.watched_date || ''); return /^\d{4}/.test(str) ? str.slice(0, 4) : 'unknown'; }

  function getGroupDescriptor(m) {
    if (state.granularity === 'week') {
      const w = getIsoWeekInfo(m.watched_date);
      return w ? { key: w.key, title: w.label, range: w.range } : { key: 'unknown', title: '未标注日期', range: '' };
    }
    if (state.granularity === 'month') {
      const mk = getMovieMonthKey(m);
      if (mk === 'unknown') return { key: 'unknown', title: '未标注日期', range: '' };
      const [y, mo] = mk.split('-');
      return { key: mk, title: `${y} 年 ${Number(mo)} 月`, range: mk };
    }
    const yk = getMovieYearKey(m);
    return yk === 'unknown' ? { key: 'unknown', title: '未标注日期', range: '' } : { key: yk, title: `${yk} 年`, range: '' };
  }

  function makeFallbackSvgDataUrl(m) {
    const [c1, c2, fg, accent] = getPalette(m);
    const cn = escapeHtml((m.title_cn || '未命名').slice(0, 11));
    const orig = escapeHtml((getSubtitleTitle(m) || '').replace(/\.{3}$/, '').slice(0, 24).toUpperCase());
    const topLabel = escapeHtml((m.director || m.year || 'CINEMA ARCHIVE').slice(0, 18).toUpperCase());
    const yr = escapeHtml(m.year || '');
    const genre = escapeHtml((m.genres || []).slice(0, 2).join(' · '));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><defs><linearGradient id="g" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="200" height="300" fill="url(#g)"/><circle cx="100" cy="122" r="56" fill="${accent}" opacity="0.28"/><circle cx="100" cy="122" r="36" fill="none" stroke="${fg}" stroke-opacity="0.24" stroke-width="1"/><line x1="28" y1="212" x2="172" y2="212" stroke="${fg}" stroke-opacity="0.22" stroke-width="0.8"/><rect x="9" y="9" width="182" height="282" fill="none" stroke="${fg}" stroke-opacity="0.28" stroke-width="1"/><text x="100" y="34" text-anchor="middle" fill="${fg}" opacity="0.78" font-size="8.5" letter-spacing="1.6" font-family="sans-serif">${topLabel}</text><text x="100" y="130" text-anchor="middle" fill="${fg}" opacity="0.42" font-size="25" font-family="Georgia, serif">${yr}</text><text x="100" y="152" text-anchor="middle" fill="${fg}" opacity="0.68" font-size="9.5" letter-spacing="1.5" font-family="sans-serif">${genre}</text><text x="100" y="242" text-anchor="middle" fill="${fg}" font-size="16.5" font-weight="700" letter-spacing="1.6" font-family="serif">${cn}</text><text x="100" y="264" text-anchor="middle" fill="${fg}" opacity="0.78" font-size="7.8" letter-spacing="1" font-family="sans-serif">${orig}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function normalizePosterUrl(raw = '') {
    const s = String(raw || '').trim();
    if (!s) return '';
    const pageMatch = s.match(/douban\.com\/(?:movie\/)?photos\/photo\/(\d+)/i);
    if (pageMatch) return `https://img1.doubanio.com/view/photo/l/public/p${pageMatch[1]}.jpg`;
    const cdnMatch = s.match(/https?:\/\/(img\d+)\.doubanio\.com\/view\/photo\/[^/]+\/public\/p(\d+)\.(jpg|jpeg|png|webp)/i);
    if (cdnMatch) return `https://${cdnMatch[1]}.doubanio.com/view/photo/l/public/p${cdnMatch[2]}.jpg`;
    return s;
  }

  function buildDoubanRetryUrls(url = '') {
    const m = String(url || '').match(/doubanio\.com\/view\/photo\/[^/]+\/public\/p(\d+)/i);
    if (!m) return [];
    const id = m[1];
    return [
      `https://img1.doubanio.com/view/photo/l/public/p${id}.jpg`,
      `https://img2.doubanio.com/view/photo/l/public/p${id}.jpg`,
      `https://img3.doubanio.com/view/photo/l/public/p${id}.jpg`,
      `https://img9.doubanio.com/view/photo/l/public/p${id}.jpg`,
      `https://img1.doubanio.com/view/photo/l/public/p${id}.webp`,
      `https://img2.doubanio.com/view/photo/l/public/p${id}.webp`,
      `https://img9.doubanio.com/view/photo/l/public/p${id}.webp`,
    ];
  }

  window.__posterFallback = function (img) {
    if (!img) return;
    const cur = img.getAttribute('src') || '';
    const tried = (img.dataset.tried || cur).split('|').filter(Boolean);
    for (const nextUrl of buildDoubanRetryUrls(cur)) {
      if (!tried.includes(nextUrl)) {
        tried.push(nextUrl);
        img.dataset.tried = tried.join('|');
        img.src = nextUrl;
        return;
      }
    }
    if (!img.dataset.step) {
      img.dataset.step = '1';
      if (img.dataset.fallback1 && !tried.includes(img.dataset.fallback1)) { img.src = img.dataset.fallback1; return; }
    }
    if (img.dataset.step !== '2') {
      img.dataset.step = '2';
      if (img.dataset.fallback2) img.src = img.dataset.fallback2;
    }
  };

  function toShelfThumbUrl(url = '', highRes = false) {
    if (!url || highRes) return url;
    return String(url).replace('image.tmdb.org/t/p/w500/', 'image.tmdb.org/t/p/w342/');
  }

  function renderPosterImg(m, opts = {}) {
    const highRes = Boolean(opts.highRes);
    const eager = Boolean(opts.eager);
    const fallback = makeFallbackSvgDataUrl(m);
    const primary = toShelfThumbUrl(normalizePosterUrl(m.poster_tmdb) || normalizePosterUrl(m.poster_douban) || fallback, highRes);
    const secondary = m.poster_tmdb && m.poster_douban ? toShelfThumbUrl(normalizePosterUrl(m.poster_douban), highRes) : fallback;
    const alt = escapeHtml(`${m.title_cn} ${getSubtitleTitle(m)}`.trim());
    return `<img class="poster-img" src="${escapeHtml(primary)}" data-fallback-1="${escapeHtml(secondary)}" data-fallback-2="${escapeHtml(fallback)}" alt="${alt}" width="200" height="300" loading="${eager ? 'eager' : 'lazy'}" ${eager ? 'fetchpriority="high"' : ''} decoding="async" referrerpolicy="no-referrer" onerror="window.__posterFallback(this)" />`;
  }

  function renderPosterHairline(m) {
    const prog = getProgressDisplay(m);
    if (!prog) return '';
    const fillHtml = prog.pct !== null ? `<div class="poster-progress-line-fill" style="width:${prog.pct}%"></div>` : `<div class="poster-progress-line-fill is-indeterminate"></div>`;
    return `<div class="poster-progress-line" aria-label="${escapeHtml(prog.label)}">${fillHtml}</div>`;
  }

  function toggleMovieReaction(key, value) {
    const cur = state.movies.find((x) => movieKey(x) === key);
    const next = (cur?.reaction || '') === value ? '' : value;
    state.edits[key] = { ...(state.edits[key] || {}), reaction: next };
    saveEdits(); applyEditsToMovies(); updateHeaderStats(); render();
  }

  function renderProgressStrip(m, key) {
    const prog = getProgressDisplay(m);
    if (!prog) return '';
    const fillHtml = prog.pct !== null ? `<div class="progress-fill" style="width:${prog.pct}%"></div>` : `<div class="progress-fill is-indeterminate"></div>`;
    const pctHtml = prog.pct !== null ? `<span class="progress-caption-pct">${prog.pct}%</span>` : `<span class="progress-caption-pct">部分</span>`;
    const titleAttr = escapeHtml(prog.note ? `${prog.label} · ${prog.note}` : `${prog.label}（点击编辑进度）`);
    return `<button type="button" class="poster-progress-strip" data-edit="${escapeHtml(key)}" title="${titleAttr}"><div class="progress-track">${fillHtml}</div><div class="progress-caption"><span class="progress-caption-text">⏳ ${escapeHtml(prog.label)}</span>${pctHtml}</div></button>`;
  }

  function matchesYearFilter(m) { return state.year === 'all' ? true : getMovieYearKey(m) === state.year; }

  function getFilteredMovies() {
    const q = state.query.trim().toLowerCase();
    const list = state.movies.filter((m) => {
      if (!matchesYearFilter(m)) return false;
      if (state.subTime !== 'all') {
        if (state.granularity === 'month' && getMovieMonthKey(m) !== state.subTime) return false;
        if (state.granularity === 'week') {
          const w = getIsoWeekInfo(m.watched_date);
          if ((w ? w.key : 'unknown') !== state.subTime) return false;
        }
      }
      if (state.partialOnly && !isPartial(m)) return false;
      if (state.reactionFilter && (m.reaction || '') !== state.reactionFilter) return false;
      if (state.minRating > 0 && (Number(m.rating) || 0) < state.minRating) return false;
      if (state.commentOnly && !(m.comment || '').trim()) return false;
      if (q) {
        const note = m.progress && m.progress.note ? m.progress.note : '';
        const hay = `${m.title_cn || ''} ${m.title_orig || ''} ${m.title_en || ''} ${m.director || ''} ${(m.genres || []).join(' ')} ${m.comment || ''} ${note} ${m.year || ''} ${m.release_date || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list.sort((a, b) => {
      if (state.sort === 'rating_desc') return (Number(b.rating) || 0) - (Number(a.rating) || 0) || (b.watched_date || '').localeCompare(a.watched_date || '');
      if (state.sort === 'year_desc') return (b.release_date || b.year || '').localeCompare(a.release_date || a.year || '') || (b.watched_date || '').localeCompare(a.watched_date || '');
      return (b.watched_date || '').localeCompare(a.watched_date || '');
    });
    return list;
  }

  function renderYearNav() {
    const counts = new Map();
    let unknownCount = 0;
    for (const m of state.movies) {
      const y = getMovieYearKey(m);
      if (y === 'unknown') unknownCount++;
      else counts.set(y, (counts.get(y) || 0) + 1);
    }
    const years = Array.from(counts.keys()).sort((a, b) => b.localeCompare(a));
    const pills = [{ id: 'all', label: '全部年份', count: state.movies.length }, ...years.map((y) => ({ id: y, label: y, count: counts.get(y) }))];
    if (unknownCount > 0) pills.push({ id: 'unknown', label: '未标注', count: unknownCount });
    els.yearNav.innerHTML = pills.map((p) => `<button type="button" class="year-pill ${state.year === p.id ? 'is-active' : ''}" data-year="${p.id}"><span>${p.label}</span><span class="year-pill-count">${p.count}</span></button>`).join('');
    els.yearNav.querySelectorAll('[data-year]').forEach((btn) => {
      btn.addEventListener('click', () => { state.year = btn.dataset.year; state.subTime = 'all'; state.visibleLimit = PAGE_STEP; renderYearNav(); renderSubTimeNav(); render(); });
    });
  }

  function renderSubTimeNav() {
    if (state.granularity === 'year') { els.subTimeNav.hidden = true; els.subTimeNav.innerHTML = ''; return; }
    const baseMovies = state.movies.filter(matchesYearFilter);
    const map = new Map();
    if (state.granularity === 'month') {
      for (const m of baseMovies) {
        const mk = getMovieMonthKey(m);
        if (mk === 'unknown') continue;
        if (!map.has(mk)) { const [y, mo] = mk.split('-'); map.set(mk, { id: mk, label: state.year === 'all' ? `${y}年${Number(mo)}月` : `${Number(mo)}月`, count: 0 }); }
        map.get(mk).count++;
      }
      const entries = Array.from(map.values()).sort((a, b) => b.id.localeCompare(a.id));
      if (!entries.length) { els.subTimeNav.hidden = true; return; }
      els.subTimeNav.hidden = false;
      els.subTimeNav.innerHTML = [{ id: 'all', label: '全部月份', count: baseMovies.length }, ...entries].map((p) => `<button type="button" class="sub-pill ${state.subTime === p.id ? 'is-active' : ''}" data-sub="${p.id}"><span>${escapeHtml(p.label)}</span><span class="year-pill-count">${p.count}</span></button>`).join('');
    } else if (state.granularity === 'week') {
      for (const m of baseMovies) {
        const w = getIsoWeekInfo(m.watched_date);
        if (!w) continue;
        if (!map.has(w.key)) map.set(w.key, { id: w.key, label: state.year === 'all' ? `${w.isoYear} W${w.weekNo} (${w.range})` : w.shortLabel, count: 0 });
        map.get(w.key).count++;
      }
      const entries = Array.from(map.values()).sort((a, b) => b.id.localeCompare(a.id));
      if (!entries.length) { els.subTimeNav.hidden = true; return; }
      els.subTimeNav.hidden = false;
      els.subTimeNav.innerHTML = [{ id: 'all', label: '全部周次', count: baseMovies.length }, ...entries].map((p) => `<button type="button" class="sub-pill ${state.subTime === p.id ? 'is-active' : ''}" data-sub="${p.id}"><span>${escapeHtml(p.label)}</span><span class="year-pill-count">${p.count}</span></button>`).join('');
    }
    els.subTimeNav.querySelectorAll('[data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => { state.subTime = btn.dataset.sub; state.visibleLimit = PAGE_STEP; renderSubTimeNav(); render(); });
    });
  }

  function updateHeaderStats() {
    els.siteTitle.textContent = state.owner || 'Midsummer Night';
    if (els.statTotal) els.statTotal.textContent = `${state.movies.length}部`;
    const loveCount = state.movies.filter((m) => m.reaction === 'love').length;
    const dislikeCount = state.movies.filter((m) => m.reaction === 'dislike').length;
    if (els.loveChipCount) els.loveChipCount.textContent = loveCount;
    if (els.dislikeChipCount) els.dislikeChipCount.textContent = dislikeCount;
    if (els.filterLove) els.filterLove.classList.toggle('is-active-love', state.reactionFilter === 'love');
    if (els.filterDislike) els.filterDislike.classList.toggle('is-active-dislike', state.reactionFilter === 'dislike');
    if (els.statUpdated) els.statUpdated.textContent = state.updatedAt ? state.updatedAt.slice(0, 10) : '本地档案';
    const years = state.movies.map(getMovieYearKey).filter((y) => y !== 'unknown').sort();
    if (els.statSpan) els.statSpan.textContent = years.length ? (years[0] === years[years.length - 1] ? `${years[0]}` : `${years[0]}-${years[years.length - 1]}`) : '-';
    renderYearNav();
    renderSubTimeNav();
  }

  function chunk(arr, size) { const out = []; for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size)); return out; }

  function render() {
    const allFiltered = getFilteredMovies();
    els.resultCount.textContent = `匹配 ${allFiltered.length} 部`;
    if (els.partialChipWrap) els.partialChipWrap.classList.toggle('is-checked', state.partialOnly);
    if (els.showWatchedWrap) els.showWatchedWrap.classList.toggle('is-checked', state.showWatchedDate);
    if (!allFiltered.length) { els.stage.innerHTML = '<div class="empty-state">没有找到符合条件的影片，试试清空关键词或切换筛选条件。</div>'; els.loadMoreWrap.hidden = true; return; }
    const visible = allFiltered.slice(0, state.visibleLimit);
    const cols = getColumns();
    const latestKey = state.movies[0] ? movieKey(state.movies[0]) : '';
    const searchQuery = state.query.trim();
    const shouldGroupByTime = state.sort === 'watched_desc' && !searchQuery;
    const groupTotals = new Map();
    const groupPartials = new Map();
    if (shouldGroupByTime) {
      for (const m of allFiltered) {
        const desc = getGroupDescriptor(m);
        groupTotals.set(desc.key, (groupTotals.get(desc.key) || 0) + 1);
        if (isPartial(m)) groupPartials.set(desc.key, (groupPartials.get(desc.key) || 0) + 1);
      }
    }
    const groups = new Map();
    if (shouldGroupByTime) {
      for (const m of visible) {
        const desc = getGroupDescriptor(m);
        if (!groups.has(desc.key)) groups.set(desc.key, { ...desc, items: [] });
        groups.get(desc.key).items.push(m);
      }
    } else {
      const label = searchQuery ? `搜索结果 · “${searchQuery}”` : state.sort === 'rating_desc' ? '按评分排序' : '按上映年份排序';
      groups.set(label, { key: label, title: label, range: '', items: visible });
    }
    els.stage.style.setProperty('--cols', String(cols));
    els.stage.innerHTML = Array.from(groups.values()).map((group) => {
      const rows = chunk(group.items, cols);
      const totalInGroup = shouldGroupByTime ? groupTotals.get(group.key) || group.items.length : allFiltered.length;
      const partialInGroup = state.sort === 'watched_desc' ? groupPartials.get(group.key) || 0 : allFiltered.filter(isPartial).length;
      return `<section class="shelf-year-section"><div class="year-heading"><div class="year-heading-left"><h2>${escapeHtml(group.title)}</h2>${group.range ? `<span class="year-heading-range">${escapeHtml(group.range)}</span>` : ''}</div><div class="year-heading-stats"><span>${totalInGroup} 部</span></div></div>${rows.map((row) => `<div class="shelf-row-wrap"><div class="shelf-cases">${row.map((m) => {
        const [, , , accent] = getPalette(m);
        const key = movieKey(m);
        const isLatest = key === latestKey;
        const prog = getProgressDisplay(m);
        const tipTitle = prog ? `${m.title_cn} · ${prog.label}${prog.pct !== null ? ` (${prog.pct}%)` : ''}` : m.title_cn;
        return `<div class="shelf-case-item"><button type="button" class="quick-edit-btn" data-edit="${escapeHtml(key)}" title="编辑海报、译名、日期与进度">✎ 编辑</button><button type="button" class="shelf-case-btn" data-open="${escapeHtml(key)}" title="${escapeHtml(tipTitle)}">${isLatest ? `<span class="shelf-badge" style="background:${accent}">最新观看</span>` : ''}<div class="case-3d">${renderPosterImg(m)}${renderPosterHairline(m)}</div></button></div>`;
      }).join('')}</div><div class="wood-plank-top"></div><div class="wood-plank-front"><div class="shelf-plates">${row.map((m) => {
        const key = movieKey(m);
        const stars = formatCompactStars(m.rating);
        const doubanUrl = getDoubanUrl(m);
        const lbUrl = getLetterboxdUrl(m);
        const subtitle = getSubtitleTitle(m);
        const reaction = m.reaction || '';
        const releaseDisp = m.release_date || m.year || '';
        return `<div class="shelf-plate"><div class="plate-clickable" data-open="${escapeHtml(key)}"><div class="plate-cn" title="${escapeHtml(m.title_cn)}">${escapeHtml(m.title_cn)}</div><div class="plate-orig" title="${escapeHtml(subtitle)}">${escapeHtml(subtitle)}</div><div class="plate-meta"><span class="plate-date" title="首播 / 上映日期">${escapeHtml(releaseDisp)}</span>${stars ? `<span class="plate-stars">${stars}</span>` : ''}</div>${state.showWatchedDate ? `<div class="plate-watched" title="豆瓣标记看过日期"><span class="plate-watched-label">观于</span><span class="plate-watched-val">${escapeHtml(m.watched_date || '未标注')}</span></div>` : ''}</div><div class="plate-links"><a class="plate-link plate-link-douban" href="${escapeHtml(doubanUrl)}" target="_blank" rel="noopener noreferrer" title="打开豆瓣电影介绍">豆瓣 ↗</a><a class="plate-link plate-link-lb" href="${escapeHtml(lbUrl)}" target="_blank" rel="noopener noreferrer" title="打开 Letterboxd 介绍">LB ↗</a><span class="plate-reactions"><button type="button" class="react-btn ${reaction === 'love' ? 'is-active-love' : ''}" data-react="love" data-key="${escapeHtml(key)}" title="喜欢 ❤️" aria-pressed="${reaction === 'love'}">❤️</button><button type="button" class="react-btn ${reaction === 'dislike' ? 'is-active-dislike' : ''}" data-react="dislike" data-key="${escapeHtml(key)}" title="踩雷 💣" aria-pressed="${reaction === 'dislike'}">💣</button></span></div></div>`;
      }).join('')}</div></div></div>`).join('')}</section>`;
    }).join('');

    els.stage.querySelectorAll('[data-open]').forEach((el) => el.addEventListener('click', () => openDetailModal(el.dataset.open, false)));
    els.stage.querySelectorAll('[data-edit]').forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); openDetailModal(el.dataset.edit, true); }));
    els.stage.querySelectorAll('[data-react]').forEach((btn) => btn.addEventListener('click', (e) => { e.stopPropagation(); toggleMovieReaction(btn.dataset.key, btn.dataset.react); }));

    if (allFiltered.length > visible.length) {
      els.loadMoreWrap.hidden = false;
      const remain = allFiltered.length - visible.length;
      els.btnLoadMore.textContent = `再展开 ${Math.min(PAGE_STEP, remain)} 部影片`;
      els.loadMoreHint.textContent = `当前已展示 ${visible.length} / ${allFiltered.length} 部`;
    } else {
      els.loadMoreWrap.hidden = true;
    }
  }

  function compressPosterImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('不支持的图片格式'));
        img.onload = () => {
          const scale = Math.min(1, 440 / img.width, 660 / img.height);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function openDetailModal(key, focusEditor = false) {
    const m = state.movies.find((x) => movieKey(x) === key);
    if (!m) return;
    const [, , , accent] = getPalette(m);
    const metaParts = [m.director, m.runtime, (m.genres || []).join(' / ')].filter(Boolean);
    const releaseDisp = m.release_date || m.year || '';
    const doubanUrl = getDoubanUrl(m);
    const lbUrl = getLetterboxdUrl(m);
    const existingProg = m.progress || { status: 'completed', unit: 'minutes', watched: '', total: '', note: '' };
    let draftStatus = existingProg.status === 'partial' ? 'partial' : 'completed';
    const looksLikeSeries = /第[一二三四五六七八九十\d]+季|Season\s*\d+/i.test(`${m.title_cn || ''} ${m.title_orig || ''}`);
    let draftUnit = existingProg.unit || (looksLikeSeries ? 'episodes' : 'minutes');
    const defaultRuntime = parseRuntimeMinutes(m.runtime);
    const initWatched = existingProg.watched || '';
    const initTotal = existingProg.total || (draftUnit === 'minutes' && defaultRuntime ? defaultRuntime : '');
    const initNote = existingProg.note || '';
    const hasCustomEdit = Boolean(state.edits[key]);
    let draftPosterValue = m.poster_tmdb || '';

    els.modalBody.innerHTML = `
      <div class="modal-poster">
        <div class="case-3d ${draftStatus === 'partial' ? 'is-partial' : ''}" id="modalCase3d">${renderPosterImg(m, { highRes: true, eager: true })}</div>
        <div id="modalPosterProgress">${renderProgressStrip(m, key)}</div>
      </div>
      <div class="detail-info">
        <span class="pill-tag" style="background:${accent}">#${escapeHtml(m.no || '')} · 观看于 ${escapeHtml(m.watched_date || '未标注日期')}</span>
        <h2 id="modalTitleCn" class="detail-cn">${escapeHtml(m.title_cn)}</h2>
        <p class="detail-orig" id="modalSubtitlePreview">${escapeHtml(getSubtitleTitle(m))}</p>
        <div class="detail-meta">${releaseDisp ? `<span class="detail-release-date" title="首播 / 上映日期">${escapeHtml(releaseDisp)}</span>` : ''}${metaParts.map(escapeHtml).join(' · ')}</div>
        <div class="detail-stars">${m.rating ? `${formatStars(m.rating)} (${m.rating})` : '未评分'}</div>
        ${m.comment ? `<div class="detail-comment">${escapeHtml(m.comment)}</div>` : '<p class="detail-meta">暂无短评。</p>'}
        <div class="ext-links">
          <a class="ext-link ext-link-douban" href="${escapeHtml(doubanUrl)}" target="_blank" rel="noopener noreferrer">豆瓣介绍 ↗</a>
          <a class="ext-link ext-link-lb" href="${escapeHtml(lbUrl)}" target="_blank" rel="noopener noreferrer"><span class="lb-dots" aria-hidden="true"><i style="background:var(--lb-orange)"></i><i style="background:var(--lb-green)"></i><i style="background:var(--lb-blue)"></i></span>Letterboxd 介绍 ↗</a>
          ${m.tmdb_url ? `<a class="ext-link" href="${escapeHtml(m.tmdb_url)}" target="_blank" rel="noopener noreferrer">TMDB 资料 ↗</a>` : ''}
          <span class="modal-react-group">
            <button type="button" class="modal-react-btn ${(m.reaction || '') === 'love' ? 'is-active-love' : ''}" data-modal-react="love">❤️ 喜欢</button>
            <button type="button" class="modal-react-btn ${(m.reaction || '') === 'dislike' ? 'is-active-dislike' : ''}" data-modal-react="dislike">💣 踩雷</button>
          </span>
        </div>
        <div class="progress-editor" id="progressEditor">
          <div class="editor-tabs" role="tablist">
            <button type="button" class="editor-tab-btn is-active" data-edtab="meta">🎨 海报与译名</button>
            <button type="button" class="editor-tab-btn" data-edtab="progress">⏳ 未看完进度与短评</button>
          </div>
          <div class="editor-pane" id="paneMeta">
            <div class="more-edit-body" style="margin-top:0">
              <div class="poster-upload-row">
                <label class="poster-upload-btn"><input type="file" id="posterFileUpload" accept="image/*" hidden /><span>📁 上传本地图</span></label>
                <button type="button" id="btnPickTmdbPoster" class="poster-upload-btn" style="border-style:solid"><span>🖼️ 选 TMDB 其他海报</span></button>
              </div>
              <input type="url" id="editPosterUrl" class="control-input" value="${escapeHtml(draftPosterValue.startsWith('data:') ? '' : draftPosterValue)}" placeholder="${draftPosterValue.startsWith('data:') ? '已使用自定义粘贴/上传海报（可直接 Ctrl+V 重贴或输入链接）' : '粘贴豆瓣剧照页链接 / 图片 URL，或直接按 Ctrl+V 粘贴剪贴板图片'}" />
              <div class="poster-helper-tip">💡 无需下载图片：在豆瓣/TMDB 右键「复制图片」，回到这里按 <strong>Ctrl+V</strong> 直接换海报；也支持直接粘贴豆瓣剧照页链接（如 <code>douban.com/photos/photo/...</code>）自动转高清图。</div>
              <div id="tmdbPickerGallery" class="tmdb-picker-gallery" hidden></div>
              <div class="field-row"><span class="field-label">英文/原名</span><input type="text" id="editSubtitle" class="control-input" style="flex:1" value="${escapeHtml(getSubtitleTitle(m))}" placeholder="中文影片填英文译名（如 The Prisoner of Beauty），外语片填原名" /></div>
              <div class="field-row"><span class="field-label">中文片名</span><input type="text" id="editTitleCn" class="control-input" style="flex:1" value="${escapeHtml(m.title_cn || '')}" placeholder="中文片名" /></div>
              <div class="field-row"><span class="field-label">首播日期</span><input type="text" id="editReleaseDate" class="control-input" style="flex:1" value="${escapeHtml(releaseDisp)}" placeholder="例如 2025-05-13" /></div>
              <div class="field-row"><span class="field-label">Letterboxd</span><input type="url" id="editLbUrl" class="control-input" style="flex:1" value="${escapeHtml(m.letterboxd_url || '')}" placeholder="选填：自定义 Letterboxd 精确影片链接" /></div>
            </div>
          </div>
          <div class="editor-pane" id="paneProgress" hidden>
            <div class="editor-header">
              <h3 class="editor-title">观看完成状态</h3>
              <div class="segmented-control" role="group">
                <button type="button" class="seg-btn ${draftStatus === 'completed' ? 'is-active' : ''}" data-status="completed">✓ 已看完</button>
                <button type="button" class="seg-btn ${draftStatus === 'partial' ? 'is-active-partial' : ''}" data-status="partial">未看完 / 弃看</button>
              </div>
            </div>
            <div class="partial-fields" id="partialFields" ${draftStatus === 'partial' ? '' : 'hidden'}>
              <div class="field-row"><span class="field-label">计量方式</span><div class="segmented-control" role="group"><button type="button" class="seg-btn ${draftUnit === 'minutes' ? 'is-active' : ''}" data-unit="minutes">按分钟（电影）</button><button type="button" class="seg-btn ${draftUnit === 'episodes' ? 'is-active' : ''}" data-unit="episodes">按集数（剧集）</button></div></div>
              <div class="field-row"><span class="field-label" id="watchedLabel">${draftUnit === 'episodes' ? '看到第几集' : '已看分钟'}</span><input type="number" id="inputWatched" class="num-input" min="0" step="1" value="${escapeHtml(initWatched)}" placeholder="${draftUnit === 'episodes' ? '如 12' : '如 15'}" /><span style="color:var(--muted)">/</span><input type="number" id="inputTotal" class="num-input" min="0" step="1" value="${escapeHtml(initTotal)}" placeholder="${draftUnit === 'episodes' ? '总集数(选填)' : '总时长(选填)'}" /><span id="unitSuffix" style="font-size:12px;color:var(--muted)">${draftUnit === 'episodes' ? '集' : '分钟'}</span><span id="livePctPill" class="pct-pill" hidden>0%</span></div>
              <div class="field-row" id="sliderRow" hidden><span class="field-label">拖动调节</span><input type="range" id="progressSlider" class="range-slider" min="0" max="100" value="0" /></div>
              <div class="field-row"><span class="field-label">进度备注</span><input type="text" id="inputProgNote" class="control-input" style="flex:1" value="${escapeHtml(initNote)}" placeholder="选填，例如：第12集弃了 / 看不下去" /></div>
            </div>
            <div class="more-edit-body" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border)">
              <div class="field-row"><span class="field-label">我的评分</span><select id="editRating" class="control-select"><option value="0" ${!m.rating ? 'selected' : ''}>未评分</option><option value="5" ${Math.round(m.rating) === 5 ? 'selected' : ''}>★★★★★ (5)</option><option value="4" ${Math.round(m.rating) === 4 ? 'selected' : ''}>★★★★☆ (4)</option><option value="3" ${Math.round(m.rating) === 3 ? 'selected' : ''}>★★★☆☆ (3)</option><option value="2" ${Math.round(m.rating) === 2 ? 'selected' : ''}>★★☆☆☆ (2)</option><option value="1" ${Math.round(m.rating) === 1 ? 'selected' : ''}>★☆☆☆☆ (1)</option></select></div>
              <textarea id="editComment" class="edit-textarea" placeholder="写下你的短评...">${escapeHtml(m.comment || '')}</textarea>
            </div>
          </div>
          <div class="editor-actions">
            <span class="editor-hint">修改后立即生效并保存在本机</span>
            <div style="display:flex;gap:8px">
              ${hasCustomEdit ? '<button type="button" id="btnResetEdit" class="ghost-btn">恢复原始</button>' : ''}
              <button type="button" id="btnSaveEdit" class="primary-btn">保存修改</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const paneMeta = document.getElementById('paneMeta');
    const paneProgress = document.getElementById('paneProgress');
    els.modalBody.querySelectorAll('[data-edtab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.dataset.edtab;
        els.modalBody.querySelectorAll('[data-edtab]').forEach((b) => b.classList.toggle('is-active', b.dataset.edtab === target));
        paneMeta.hidden = target !== 'meta';
        paneProgress.hidden = target !== 'progress';
      });
    });

    const posterFileUpload = document.getElementById('posterFileUpload');
    const editPosterUrl = document.getElementById('editPosterUrl');
    const editSubtitle = document.getElementById('editSubtitle');
    const modalSubtitlePreview = document.getElementById('modalSubtitlePreview');
    const modalCase3d = document.getElementById('modalCase3d');

    function updateModalPosterPreview(src) {
      const img = modalCase3d.querySelector('img');
      if (img && src) { img.dataset.step = ''; img.dataset.tried = src; img.src = src; }
    }

    async function applyImageFile(file, label) {
      try {
        const dataUrl = await compressPosterImageFile(file);
        draftPosterValue = dataUrl;
        editPosterUrl.value = '';
        editPosterUrl.placeholder = `已载入${label}（点下方保存修改生效）`;
        updateModalPosterPreview(dataUrl);
        showToast(`已载入${label}，点「保存修改」生效`);
      } catch (err) { showToast(err.message || '图片加载失败'); }
    }

    posterFileUpload.addEventListener('change', (e) => { const file = e.target.files?.[0]; if (file) applyImageFile(file, `本地海报：${file.name}`); });

    window.__activeModalPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) { e.preventDefault(); applyImageFile(file, '剪贴板海报'); return; }
        }
      }
    };

    editPosterUrl.addEventListener('input', () => {
      const raw = editPosterUrl.value.trim();
      if (raw) {
        const normalized = normalizePosterUrl(raw);
        draftPosterValue = normalized;
        if (normalized !== raw) { editPosterUrl.value = normalized; showToast('已自动将豆瓣剧照页链接转为高清图片地址'); }
        updateModalPosterPreview(normalized);
      }
    });

    const btnPickTmdbPoster = document.getElementById('btnPickTmdbPoster');
    const tmdbPickerGallery = document.getElementById('tmdbPickerGallery');
    btnPickTmdbPoster.addEventListener('click', async () => {
      let apiKey = '';
      try { apiKey = localStorage.getItem(STORAGE_TMDB_KEY) || ''; } catch {}
      if (!apiKey) {
        const entered = window.prompt('请输入你的 32 位 TMDB API 密钥（仅保存在本机浏览器，后续无需再填）：');
        if (!entered || !entered.trim()) return;
        apiKey = entered.trim();
        try { localStorage.setItem(STORAGE_TMDB_KEY, apiKey); } catch {}
      }
      btnPickTmdbPoster.disabled = true;
      tmdbPickerGallery.hidden = false;
      tmdbPickerGallery.innerHTML = '<span class="poster-helper-tip">正在加载 TMDB 官方备选海报墙...</span>';
      try {
        let mediaType = ''; let tmdbId = '';
        const tm = String(m.tmdb_url || '').match(/themoviedb\.org\/(movie|tv)\/(\d+)/);
        if (tm) { mediaType = tm[1]; tmdbId = tm[2]; }
        else {
          const found = await findTmdbMatch(m, apiKey);
          const fm = String(found?.tmdb_url || '').match(/themoviedb\.org\/(movie|tv)\/(\d+)/);
          if (fm) { mediaType = fm[1]; tmdbId = fm[2]; }
        }
        if (!mediaType || !tmdbId) {
          tmdbPickerGallery.innerHTML = '<span class="poster-helper-tip">未在 TMDB 找到对应条目，可直接右键复制任意海报后按 Ctrl+V 粘贴！</span>';
          btnPickTmdbPoster.disabled = false; return;
        }
        const imgData = await tmdbFetchJson(`/${mediaType}/${tmdbId}/images`, apiKey);
        const posters = (imgData.posters || []).sort((a, b) => (b.vote_average || 0) * Math.log1p(b.vote_count || 1) - (a.vote_average || 0) * Math.log1p(a.vote_count || 1)).slice(0, 24);
        if (!posters.length) { tmdbPickerGallery.innerHTML = '<span class="poster-helper-tip">TMDB 暂无更多备选海报。</span>'; btnPickTmdbPoster.disabled = false; return; }
        tmdbPickerGallery.innerHTML = posters.map((p) => {
          const fullUrl = `https://image.tmdb.org/t/p/w500${p.file_path}`;
          const thumbUrl = `https://image.tmdb.org/t/p/w185${p.file_path}`;
          return `<button type="button" class="tmdb-pick-thumb ${fullUrl === draftPosterValue ? 'is-selected' : ''}" data-pick-poster="${escapeHtml(fullUrl)}" title="语言：${escapeHtml(p.iso_639_1 || '无字版')}（点击选用）"><img src="${escapeHtml(thumbUrl)}" loading="lazy" alt="" /></button>`;
        }).join('');
        tmdbPickerGallery.querySelectorAll('[data-pick-poster]').forEach((thumbBtn) => {
          thumbBtn.addEventListener('click', () => {
            const u = thumbBtn.dataset.pickPoster;
            draftPosterValue = u; editPosterUrl.value = u; updateModalPosterPreview(u);
            tmdbPickerGallery.querySelectorAll('.tmdb-pick-thumb').forEach((b) => b.classList.toggle('is-selected', b === thumbBtn));
            showToast('已选定海报，点「保存修改」生效');
          });
        });
      } catch (err) {
        tmdbPickerGallery.innerHTML = `<span class="poster-helper-tip">拉取失败（${escapeHtml(err.message || err)}）。也可直接右键「复制图片」后按 Ctrl+V 粘贴任意海报！</span>`;
      }
      btnPickTmdbPoster.disabled = false;
    });
    editSubtitle.addEventListener('input', () => { if (modalSubtitlePreview) modalSubtitlePreview.textContent = editSubtitle.value.trim(); });

    const partialFields = document.getElementById('partialFields');
    const watchedLabel = document.getElementById('watchedLabel');
    const unitSuffix = document.getElementById('unitSuffix');
    const inputWatched = document.getElementById('inputWatched');
    const inputTotal = document.getElementById('inputTotal');
    const sliderRow = document.getElementById('sliderRow');
    const progressSlider = document.getElementById('progressSlider');
    const livePctPill = document.getElementById('livePctPill');
    const inputProgNote = document.getElementById('inputProgNote');
    const modalPosterProgress = document.getElementById('modalPosterProgress');

    function buildDraftProgress() {
      if (draftStatus !== 'partial') return { status: 'completed' };
      return { status: 'partial', unit: draftUnit, watched: inputWatched.value === '' ? 0 : Math.max(0, Number(inputWatched.value) || 0), total: inputTotal.value === '' ? 0 : Math.max(0, Number(inputTotal.value) || 0), note: inputProgNote.value.trim() };
    }

    function syncPreview() {
      const w = Number(inputWatched.value) || 0;
      const t = Number(inputTotal.value) || 0;
      if (draftStatus === 'partial' && t > 0) {
        sliderRow.hidden = false; progressSlider.max = String(t); progressSlider.value = String(Math.min(t, w));
        livePctPill.textContent = `${Math.min(100, Math.round((w / t) * 100))}%`; livePctPill.hidden = false;
      } else { sliderRow.hidden = true; livePctPill.hidden = true; }
      const previewMovie = { ...m, progress: buildDraftProgress() };
      modalCase3d.classList.toggle('is-partial', draftStatus === 'partial');
      modalPosterProgress.innerHTML = renderProgressStrip(previewMovie, key);
    }

    els.modalBody.querySelectorAll('[data-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftStatus = btn.dataset.status;
        els.modalBody.querySelectorAll('[data-status]').forEach((b) => b.classList.remove('is-active', 'is-active-partial'));
        btn.classList.add(draftStatus === 'partial' ? 'is-active-partial' : 'is-active');
        partialFields.hidden = draftStatus !== 'partial';
        if (draftStatus === 'partial' && draftUnit === 'minutes' && !inputTotal.value && defaultRuntime) inputTotal.value = String(defaultRuntime);
        syncPreview();
      });
    });

    els.modalBody.querySelectorAll('[data-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draftUnit = btn.dataset.unit;
        els.modalBody.querySelectorAll('[data-unit]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        watchedLabel.textContent = draftUnit === 'episodes' ? '看到第几集' : '已看分钟';
        unitSuffix.textContent = draftUnit === 'episodes' ? '集' : '分钟';
        inputWatched.placeholder = draftUnit === 'episodes' ? '如 12' : '如 15';
        inputTotal.placeholder = draftUnit === 'episodes' ? '总集数(选填)' : '总时长(选填)';
        if (draftUnit === 'minutes' && !inputTotal.value && defaultRuntime) inputTotal.value = String(defaultRuntime);
        else if (draftUnit === 'episodes' && Number(inputTotal.value) === defaultRuntime && defaultRuntime > 60) inputTotal.value = '';
        syncPreview();
      });
    });

    inputWatched.addEventListener('input', syncPreview);
    inputTotal.addEventListener('input', syncPreview);
    inputProgNote.addEventListener('input', syncPreview);
    progressSlider.addEventListener('input', () => { inputWatched.value = progressSlider.value; syncPreview(); });

    els.modalBody.querySelectorAll('[data-modal-react]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.modalReact;
        const cur = state.movies.find((x) => movieKey(x) === key);
        const next = (cur?.reaction || '') === val ? '' : val;
        state.edits[key] = { ...(state.edits[key] || {}), reaction: next };
        saveEdits(); applyEditsToMovies(); updateHeaderStats(); render();
        els.modalBody.querySelectorAll('[data-modal-react]').forEach((b) => {
          b.classList.toggle('is-active-love', b.dataset.modalReact === 'love' && next === 'love');
          b.classList.toggle('is-active-dislike', b.dataset.modalReact === 'dislike' && next === 'dislike');
        });
      });
    });

    document.getElementById('btnSaveEdit').addEventListener('click', () => {
      const subVal = document.getElementById('editSubtitle').value.trim();
      const titleCnVal = document.getElementById('editTitleCn').value.trim();
      const relDateVal = document.getElementById('editReleaseDate').value.trim();
      const urlFieldVal = normalizePosterUrl(editPosterUrl.value.trim());
      const finalPoster = urlFieldVal || draftPosterValue;
      const nextEdit = {
        ...(state.edits[key] || {}),
        progress: buildDraftProgress(),
        rating: Number(document.getElementById('editRating').value) || 0,
        comment: document.getElementById('editComment').value.trim(),
        letterboxd_url: document.getElementById('editLbUrl').value.trim(),
        poster_tmdb: finalPoster,
      };
      if (titleCnVal && titleCnVal !== m.title_cn) nextEdit.title_cn = titleCnVal;
      if (relDateVal !== (m.release_date || m.year || '')) nextEdit.release_date = relDateVal;
      if (subVal !== getSubtitleTitle(m)) {
        if (isPureChinese(titleCnVal || m.title_cn || '') && (!m.title_orig || isPureChinese(m.title_orig))) {
          nextEdit.title_en = subVal;
          nextEdit.title_orig = '';
        } else {
          nextEdit.title_orig = subVal;
        }
      }
      state.edits[key] = nextEdit;
      saveEdits(); applyEditsToMovies(); updateHeaderStats(); render();
      els.detailModal.hidden = true;
      showToast('已保存海报与影片信息修改');
    });

    const resetBtn = document.getElementById('btnResetEdit');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        delete state.edits[key];
        saveEdits(); applyEditsToMovies(); updateHeaderStats(); render();
        els.detailModal.hidden = true;
        showToast('已恢复为原始导入记录');
      });
    }

    syncPreview();
    els.detailModal.hidden = false;
    if (focusEditor) setTimeout(() => editSubtitle.focus(), 60);
  }

  function parseCsvText(text) {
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
    const headers = rows[0];
    return rows.slice(1).map((r) => { const obj = {}; headers.forEach((h, idx) => (obj[h] = r[idx] || '')); return obj; });
  }

  function parseRatingValue(val) {
    if (!val && val !== 0) return 0;
    const s = String(val).trim();
    const map = { 力荐: 5, 推荐: 4, 还行: 3, 较差: 2, 很差: 1 };
    if (map[s]) return map[s];
    if (s.includes('★')) return Math.min(5, (s.match(/★/g) || []).length);
    const num = Number(s.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(num) || num <= 0) return 0;
    return num > 5 ? +(num / 2).toFixed(1) : +num.toFixed(1);
  }

  function normalizeImportedRecords(rawList) {
    const knownGenres = new Set(['剧情','喜剧','动作','爱情','科幻','动画','悬疑','惊悚','恐怖','犯罪','同性','音乐','歌舞','传记','历史','战争','西部','奇幻','冒险','灾难','武侠','古装','运动','家庭','儿童','纪录片','短片','情色','脱口秀','真人秀']);
    const cleaned = rawList.map((item) => {
      const status = String(item['状态'] || item['标记状态'] || item.status || item.type || '').toLowerCase();
      if (status && /(想看|wish)/.test(status) && !/(看过|在看|collect|watched|done|do)/.test(status)) return null;
      const titleCn = String(item.title_cn || item['片名'] || item['标题'] || item['电影名'] || item['名称'] || item.title || '').trim();
      if (!titleCn) return null;
      const url = String(item.douban_url || item['豆瓣链接'] || item['链接'] || item['条目链接'] || item.url || '').trim();
      if (url && (url.includes('book.douban.com') || url.includes('music.douban.com'))) return null;
      const idMatch = url.match(/subject\/(\d+)/);
      const doubanId = String(item.douban_id || item['豆瓣条目ID'] || item['条目ID'] || (idMatch ? idMatch[1] : '')).trim();
      const titleOrig = String(item.title_orig || item['原名/别名'] || item['原名'] || item['英文名'] || item.original_title || '').trim();
      const info = String(item['影片信息'] || '').trim();
      const relDate = item.release_date || (info.match(/(19|20)\d{2}-\d{2}-\d{2}/)?.[0] || '') || (info.match(/(19|20)\d{2}-\d{2}/)?.[0] || '');
      const year = String(item.year || item['年份'] || (relDate || info).match(/(19|20)\d{2}/)?.[0] || '').slice(0, 4);
      const runtime = item.runtime || (info.match(/(\d+)\s*分钟/) ? `${info.match(/(\d+)\s*分钟/)[1]}m` : '');
      const genres = Array.isArray(item.genres) ? item.genres : info.split(/\s*\/\s*/).filter((t) => knownGenres.has(t)).slice(0, 4);
      const dateRaw = item.watched_date || item['标记日期'] || item['创建时间'] || item['标记时间'] || item['观看日期'] || item.date || '';
      const dm = String(dateRaw).match(/(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
      const watched = dm ? `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}` : '';
      const rating = parseRatingValue(item['星级'] || item.rating || item['我的评分(10分)'] || item['我的评分'] || item['评分']);
      const comment = String(item.comment || item['短评'] || item['评论'] || item['我的短评'] || '').replace(/\s*\(\d+\s*有用\)\s*$/, '').trim();
      const posterDouban = String(item.poster_douban || item['封面链接'] || item['封面'] || item.cover || '').replace('/s_ratio_poster/', '/l_ratio_poster/').replace('/m_ratio_poster/', '/l_ratio_poster/');
      return { no: '', douban_id: doubanId, title_cn: titleCn, title_orig: titleOrig, title_en: item.title_en || '', year, release_date: relDate || year, director: item.director || item['导演'] || '', runtime, genres, watched_date: watched, rating, comment, douban_url: url ? (url.endsWith('/') ? url : `${url}/`) : doubanId ? `https://movie.douban.com/subject/${doubanId}/` : '', letterboxd_url: item.letterboxd_url || '', tmdb_url: item.tmdb_url || '', poster_tmdb: item.poster_tmdb || '', poster_douban: posterDouban, progress: item.progress || undefined, reaction: item.reaction || '' };
    }).filter(Boolean);
    cleaned.sort((a, b) => (b.watched_date || '').localeCompare(a.watched_date || ''));
    const width = Math.max(3, String(cleaned.length).length);
    cleaned.forEach((m, i) => (m.no = String(cleaned.length - i).padStart(width, '0')));
    return cleaned;
  }

  function handleLocalFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const raw = file.name.toLowerCase().endsWith('.json')
          ? (() => { const parsed = JSON.parse(text); return Array.isArray(parsed) ? parsed : parsed.movies || parsed.items || []; })()
          : parseCsvText(text);
        const imported = normalizeImportedRecords(raw);
        if (!imported.length) { els.importStatus.textContent = '未识别到有效影视记录。'; return; }
        state.rawMovies = imported; applyEditsToMovies(); state.year = 'all'; state.subTime = 'all'; state.visibleLimit = PAGE_STEP; state.updatedAt = new Date().toISOString();
        updateHeaderStats(); render();
        els.importStatus.textContent = `已导入并上架 ${imported.length} 部影片（原有进度与自定义海报已保留）！`;
      } catch (err) { els.importStatus.textContent = `解析失败：${err.message}`; }
    };
    reader.readAsText(file, 'utf-8');
  }

  function buildExportPayload() { return { updated_at: new Date().toISOString(), owner: state.owner || 'Midsummer Night', movies: state.movies }; }
  function downloadTextFile(filename, content, mime) { const blob = new Blob([content], { type: mime }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url); }

  let tmdbFetching = false; let tmdbStopRequested = false;
  function parseSeasonNumber(m) {
    const cnMap = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
    const text = `${m.title_cn || ''} ${m.title_orig || ''}`;
    const numMatch = text.match(/第\s*(\d+)\s*季|Season\s*(\d+)|\bS(\d{1,2})\b/i);
    if (numMatch) return Number(numMatch[1] || numMatch[2] || numMatch[3]);
    const cnMatch = text.match(/第([一二三四五六七八九十])季/);
    return cnMatch && cnMap[cnMatch[1]] ? cnMap[cnMatch[1]] : 0;
  }

  async function tmdbFetchJson(path, apiKey) {
    const isBearer = apiKey.startsWith('eyJ') || apiKey.length > 60;
    if (isBearer) {
      const res = await fetch(`https://api.themoviedb.org/3${path}`, { headers: { Authorization: `Bearer ${apiKey}` } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }
    const res = await fetch(`https://api.themoviedb.org/3${path}${path.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function pickOriginalTmdbPoster(posters = [], origLang = '', fallback = '') {
    if (!Array.isArray(posters) || !posters.length) return fallback;
    const score = (p) => (Number(p.vote_average) || 0) * Math.log1p(Number(p.vote_count) || 1);
    const best = (list) => [...list].sort((a, b) => score(b) - score(a));
    if (origLang) { const exact = best(posters.filter((p) => p.iso_639_1 === origLang)); if (exact.length) return exact[0].file_path; }
    const en = best(posters.filter((p) => p.iso_639_1 === 'en')); if (en.length) return en[0].file_path;
    const textless = best(posters.filter((p) => !p.iso_639_1)); if (textless.length) return textless[0].file_path;
    return best(posters)[0]?.file_path || fallback;
  }

  async function findTmdbMatch(m, apiKey) {
    const cleanOrig = String(m.title_orig || '').replace(/\.{3}$/, '').replace(/\bSeason\s*\d+\b/gi, '').replace(/\bS\d+\b/gi, '').trim();
    const cleanCn = String(m.title_cn || '').replace(/第[一二三四五六七八九十\d]+季/g, '').trim();
    const queries = Array.from(new Set([cleanOrig, cleanCn].filter(Boolean)));
    const seasonNo = parseSeasonNumber(m);
    for (const q of queries) {
      const data = await tmdbFetchJson(`/search/multi?query=${encodeURIComponent(q)}&language=zh-CN`, apiKey);
      const results = (data.results || []).filter((r) => r.media_type === 'movie' || r.media_type === 'tv');
      if (!results.length) continue;
      const preferTv = seasonNo > 0;
      const pool = preferTv && results.some((r) => r.media_type === 'tv') ? results.filter((r) => r.media_type === 'tv') : results;
      const hit = pool.find((r) => String(r.release_date || r.first_air_date || '').startsWith(m.year || '----') && r.poster_path) || pool.find((r) => r.poster_path) || results.find((r) => r.poster_path);
      if (!hit || !hit.poster_path) continue;
      const origLang = hit.original_language || '';
      const langs = Array.from(new Set([origLang, 'en', 'null'].filter(Boolean))).join(',');
      let posterPath = hit.poster_path;
      try { const imgData = await tmdbFetchJson(`/${hit.media_type}/${hit.id}/images?include_image_language=${langs}`, apiKey); posterPath = pickOriginalTmdbPoster(imgData.posters, origLang, posterPath); } catch {}
      if (hit.media_type === 'tv' && seasonNo > 0) {
        try { const sData = await tmdbFetchJson(`/tv/${hit.id}/season/${seasonNo}/images?include_image_language=${langs}`, apiKey); const sp = pickOriginalTmdbPoster(sData.posters, origLang, ''); if (sp) posterPath = sp; } catch {}
      }
      let titleEn = '';
      if (!m.title_orig || isPureChinese(m.title_orig) || /^(zh|cn|yue)$/i.test(origLang)) {
        try { const enData = await tmdbFetchJson(`/${hit.media_type}/${hit.id}?language=en-US`, apiKey); const c = enData.title || enData.name || ''; if (c && /[A-Za-z]/.test(c)) titleEn = c; } catch {}
      }
      return { poster_tmdb: `https://image.tmdb.org/t/p/w500${posterPath}`, tmdb_url: `https://www.themoviedb.org/${hit.media_type}/${hit.id}`, title_en: titleEn };
    }
    return null;
  }

  let jsonpSeq = 0;
  function jsonpRequest(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      const cbName = `__shelfJsonp_${Date.now()}_${++jsonpSeq}`;
      const script = document.createElement('script');
      let finished = false;
      const cleanup = () => { if (script.parentNode) script.parentNode.removeChild(script); try { delete window[cbName]; } catch { window[cbName] = undefined; } };
      const timer = setTimeout(() => { if (!finished) { finished = true; cleanup(); reject(new Error('timeout')); } }, timeoutMs);
      window[cbName] = (data) => { if (!finished) { finished = true; clearTimeout(timer); cleanup(); resolve(data); } };
      script.onerror = () => { if (!finished) { finished = true; clearTimeout(timer); cleanup(); reject(new Error('network error')); } };
      script.src = `${url}${url.includes('?') ? '&' : '?'}callback=${cbName}`;
      document.head.appendChild(script);
    });
  }

  async function findFreeOriginalPoster(m) {
    const seasonNo = parseSeasonNumber(m);
    const cleanOrig = String(m.title_orig || '').replace(/\.{3}$/, '').replace(/\bSeason\s*\d+\b/gi, '').replace(/\bS\d+\b/gi, '').trim();
    const cleanCn = String(m.title_cn || '').replace(/第[一二三四五六七八九十\d]+季/g, '').trim();
    if (!cleanOrig && !cleanCn) return null;
    if (seasonNo > 0 && cleanOrig) {
      try {
        const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(cleanOrig)}`);
        if (res.ok) {
          const list = await res.json();
          const hit = list.find((x) => x.show?.image && String(x.show.premiered || '').startsWith(m.year || '----')) || list.find((x) => x.show?.image);
          if (hit?.show?.image) return { posterUrl: hit.show.image.original || hit.show.image.medium || '', titleEn: hit.show.name && /[A-Za-z]/.test(hit.show.name) ? hit.show.name : '' };
        }
      } catch {}
    }
    const media = seasonNo > 0 ? 'tvShow' : 'movie';
    const countries = cleanOrig ? ['us', 'hk'] : ['us', 'hk', 'cn'];
    const terms = Array.from(new Set([cleanOrig, cleanCn].filter(Boolean)));
    let bestPoster = ''; let bestEnTitle = '';
    for (const term of terms) {
      for (const country of countries) {
        try {
          const data = await jsonpRequest(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=${media}&country=${country}&limit=6`);
          const results = (data?.results || []).filter((r) => r.artworkUrl100);
          if (!results.length) continue;
          const hit = results.find((r) => String(r.releaseDate || '').startsWith(m.year || '----')) || results[0];
          if (hit) {
            if (!bestPoster && hit.artworkUrl100) bestPoster = hit.artworkUrl100.replace(/100x100bb/i, '600x900bb');
            const rawName = String(hit.trackName || hit.collectionName || '').trim();
            if (!bestEnTitle && rawName && /[A-Za-z]/.test(rawName)) bestEnTitle = rawName;
            if (bestPoster && (!needsEnglishTitle(m) || bestEnTitle)) return { posterUrl: bestPoster, titleEn: bestEnTitle };
          }
        } catch {}
      }
    }
    return bestPoster || bestEnTitle ? { posterUrl: bestPoster, titleEn: bestEnTitle } : null;
  }

  let freeFetching = false; let freeStopRequested = false; const freeCheckedKeys = new Set();
  function formatPosterCoverage() { const hasPoster = state.movies.filter((m) => m.poster_tmdb || m.poster_douban).length; return `当前已配真实海报：${hasPoster} / ${state.movies.length} 部`; }

  async function fetchFreePostersBatch() {
    if (freeFetching) { freeStopRequested = true; els.btnFetchFree.textContent = '正在暂停...'; els.btnFetchFree.disabled = true; return; }
    const limit = Number(els.freeBatchSelect.value) || 24;
    const targets = state.movies.filter((m) => (!m.poster_tmdb || needsEnglishTitle(m)) && !freeCheckedKeys.has(movieKey(m))).slice(0, limit);
    if (!targets.length) { els.freeStatus.textContent = `本轮全部影片都已检查完毕！${formatPosterCoverage()}`; return; }
    freeFetching = true; freeStopRequested = false; els.btnFetchFree.textContent = '⏸ 暂停拉取';
    let done = 0; let matched = 0;
    for (const m of targets) {
      if (freeStopRequested) break;
      done++;
      const key = movieKey(m); freeCheckedKeys.add(key);
      els.freeStatus.textContent = `免 Key 拉取中：${done} / ${targets.length} ｜ 更新 ${matched} 部 —— ${m.title_cn}`;
      const res = await findFreeOriginalPoster(m);
      if (res && (res.posterUrl || res.titleEn)) {
        const patch = { ...(state.edits[key] || {}) };
        if (res.posterUrl && !m.poster_tmdb) patch.poster_tmdb = res.posterUrl;
        if (res.titleEn && needsEnglishTitle(m)) patch.title_en = res.titleEn;
        state.edits[key] = patch;
        matched++; saveEdits(); applyEditsToMovies();
        if (matched <= 12 || matched % 3 === 0) render();
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    saveEdits(); applyEditsToMovies(); render();
    const wasPaused = freeStopRequested; freeFetching = false; freeStopRequested = false; els.btnFetchFree.disabled = false; els.btnFetchFree.textContent = '🍎 免 Key 拉取原版海报';
    els.freeStatus.textContent = `${wasPaused ? '已暂停并保存！' : '本批完成！'}共处理 ${done} 部，成功补全 ${matched} 部。${formatPosterCoverage()}`;
    if (matched > 0) showToast(`成功补全 ${matched} 部原版海报/英文译名`);
  }

  async function fetchPostersBatch() {
    if (tmdbFetching) { tmdbStopRequested = true; els.btnFetchTmdb.textContent = '正在暂停...'; els.btnFetchTmdb.disabled = true; return; }
    const apiKey = els.tmdbKeyInput.value.trim();
    if (!apiKey) { els.tmdbStatus.textContent = '请先粘贴你的 TMDB API Key（32 位 v3 密钥）。'; return; }
    try { localStorage.setItem(STORAGE_TMDB_KEY, apiKey); } catch {}
    const limit = Number(els.tmdbBatchSelect.value) || 24;
    const targets = state.movies.filter((m) => !m.poster_tmdb || needsEnglishTitle(m)).slice(0, limit);
    if (!targets.length) { els.tmdbStatus.textContent = `全部 ${state.movies.length} 部影片都已配齐海报与译名！`; return; }
    tmdbFetching = true; tmdbStopRequested = false; els.btnFetchTmdb.textContent = '⏸ 暂停拉取';
    let done = 0; let matched = 0; let failed = 0; let abortReason = '';
    const isBearer = apiKey.startsWith('eyJ') || apiKey.length > 60;
    for (const m of targets) {
      if (tmdbStopRequested) break;
      done++;
      els.tmdbStatus.textContent = `正在补全：${done} / ${targets.length} ｜ 成功 ${matched} 张 ｜ 失败 ${failed} —— ${m.title_cn}`;
      try {
        const found = await findTmdbMatch(m, apiKey);
        if (found) {
          const key = movieKey(m);
          const patch = { ...(state.edits[key] || {}), poster_tmdb: m.poster_tmdb || found.poster_tmdb, tmdb_url: m.tmdb_url || found.tmdb_url };
          if (found.title_en && needsEnglishTitle(m)) patch.title_en = found.title_en;
          state.edits[key] = patch;
          matched++; saveEdits(); applyEditsToMovies();
          if (matched <= 12 || matched % 4 === 0) render();
        }
      } catch (err) {
        const msg = String(err.message || err);
        if (msg.includes('401') || msg.includes('403')) { abortReason = `TMDB 鉴权失败（${msg}）。`; break; }
        failed++;
        if (failed >= 3 && matched === 0) {
          abortReason = isBearer && window.location.protocol === 'file:' ? `离线页面请使用 32 位 API 密钥（v3）。` : `无法连接 api.themoviedb.org（${msg}）。`;
          break;
        }
      }
    }
    saveEdits(); applyEditsToMovies(); render();
    const wasPaused = tmdbStopRequested; tmdbFetching = false; tmdbStopRequested = false; els.btnFetchTmdb.disabled = false; els.btnFetchTmdb.textContent = '浏览器内拉取';
    els.tmdbStatus.textContent = abortReason || `${wasPaused ? '已暂停并保存！' : '本批完成！'}共处理 ${done} 部，成功匹配 ${matched} 张。${formatPosterCoverage()}`;
    if (matched > 0) showToast(`已保存并显示 ${matched} 张高清海报`);
  }

  els.granTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const next = tab.dataset.granularity;
      if (state.granularity === next) return;
      state.granularity = next; state.subTime = 'all'; state.sort = 'watched_desc'; els.sortSelect.value = 'watched_desc'; state.visibleLimit = PAGE_STEP;
      els.granTabs.forEach((t) => { const active = t.dataset.granularity === next; t.classList.toggle('is-active', active); t.setAttribute('aria-selected', String(active)); });
      renderSubTimeNav(); render();
    });
  });

  els.searchInput.addEventListener('input', (e) => { state.query = e.target.value; state.visibleLimit = PAGE_STEP; render(); });
  els.ratingFilter.addEventListener('change', (e) => { state.minRating = Number(e.target.value) || 0; state.visibleLimit = PAGE_STEP; render(); });
  els.commentOnly.addEventListener('change', (e) => { state.commentOnly = e.target.checked; state.visibleLimit = PAGE_STEP; render(); });
  if (els.showWatchedDate) els.showWatchedDate.addEventListener('change', (e) => { state.showWatchedDate = e.target.checked; render(); });
  if (els.partialOnly) els.partialOnly.addEventListener('change', (e) => { state.partialOnly = e.target.checked; state.visibleLimit = PAGE_STEP; render(); });
  if (els.filterLove) els.filterLove.addEventListener('click', () => { state.reactionFilter = state.reactionFilter === 'love' ? '' : 'love'; state.visibleLimit = PAGE_STEP; updateHeaderStats(); render(); });
  if (els.filterDislike) els.filterDislike.addEventListener('click', () => { state.reactionFilter = state.reactionFilter === 'dislike' ? '' : 'dislike'; state.visibleLimit = PAGE_STEP; updateHeaderStats(); render(); });
  els.sortSelect.addEventListener('change', (e) => { state.sort = e.target.value; state.visibleLimit = PAGE_STEP; render(); });
  els.btnLoadMore.addEventListener('click', () => { state.visibleLimit += PAGE_STEP; render(); });

  function applyTheme(theme) { document.documentElement.setAttribute('data-theme', theme); els.btnTheme.textContent = theme === 'dark' ? '浅色纸感' : '暗夜影院'; try { localStorage.setItem(STORAGE_THEME_KEY, theme); } catch {} }
  els.btnTheme.addEventListener('click', () => applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));
  els.modalClose.addEventListener('click', () => (els.detailModal.hidden = true));
  els.detailModal.addEventListener('click', (e) => { if (e.target === els.detailModal) els.detailModal.hidden = true; });
  els.btnImportPreview.addEventListener('click', () => { els.importStatus.textContent = ''; if (!freeFetching) els.freeStatus.textContent = formatPosterCoverage(); if (!tmdbFetching) els.tmdbStatus.textContent = formatPosterCoverage(); try { els.tmdbKeyInput.value = localStorage.getItem(STORAGE_TMDB_KEY) || ''; } catch {} els.importModal.hidden = false; });
  els.importClose.addEventListener('click', () => (els.importModal.hidden = true));
  els.importModal.addEventListener('click', (e) => { if (e.target === els.importModal) els.importModal.hidden = true; });
  els.btnDownloadJs.addEventListener('click', () => { const payload = buildExportPayload(); downloadTextFile('movies-data.js', `window.INITIAL_MOVIES_DATA = ${JSON.stringify(payload, null, 2)};\n`, 'application/javascript;charset=utf-8'); showToast('已导出 movies-data.js'); });
  els.btnDownloadJson.addEventListener('click', () => { const payload = buildExportPayload(); downloadTextFile('movies.json', JSON.stringify(payload, null, 2) + '\n', 'application/json;charset=utf-8'); showToast('已导出 movies.json'); });
  els.btnFetchFree.addEventListener('click', fetchFreePostersBatch);
  els.btnFetchTmdb.addEventListener('click', fetchPostersBatch);
  els.fileInput.addEventListener('change', (e) => handleLocalFile(e.target.files[0]));
  els.dropzone.addEventListener('dragover', (e) => { e.preventDefault(); els.dropzone.classList.add('is-dragover'); });
  els.dropzone.addEventListener('dragleave', () => els.dropzone.classList.remove('is-dragover'));
  els.dropzone.addEventListener('drop', (e) => { e.preventDefault(); els.dropzone.classList.remove('is-dragover'); handleLocalFile(e.dataTransfer.files[0]); });
  document.addEventListener('paste', (e) => { if (!els.detailModal.hidden && typeof window.__activeModalPaste === 'function') window.__activeModalPaste(e); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { els.detailModal.hidden = true; els.importModal.hidden = true; } });
  let resizeTimer; window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 180); });

  try { const savedTheme = localStorage.getItem(STORAGE_THEME_KEY); if (savedTheme === 'light' || savedTheme === 'dark') applyTheme(savedTheme); } catch {}
  state.edits = loadEdits();

  function bootWithData(data) {
    state.rawMovies = Array.isArray(data) ? data : data.movies || [];
    state.owner = data.owner || 'Midsummer Night';
    state.updatedAt = data.updated_at || '';
    applyEditsToMovies();
    updateHeaderStats();
    render();
  }

  function showOfflineFallback() {
    els.stage.innerHTML = `<div class="empty-state"><p style="margin:0 0 12px;font-size:15px;color:var(--fg);font-weight:600">无法加载影片数据</p><button type="button" id="btnQuickLoadJson" class="primary-btn">选择 data/movies.json 载入</button></div>`;
    const quickBtn = document.getElementById('btnQuickLoadJson');
    if (quickBtn) quickBtn.addEventListener('click', () => els.fileInput.click());
  }

  if (window.location.protocol === 'file:') {
    if (window.INITIAL_MOVIES_DATA) {
      bootWithData(window.INITIAL_MOVIES_DATA);
    } else {
      const s = document.createElement('script');
      s.src = './data/movies-data.js';
      s.onload = () => (window.INITIAL_MOVIES_DATA ? bootWithData(window.INITIAL_MOVIES_DATA) : showOfflineFallback());
      s.onerror = showOfflineFallback;
      document.body.appendChild(s);
    }
  } else {
    const DATA_URL = './data/movies.json';
    const CACHE_NAME = 'midsummer-shelf-data-v1';
    let bootedUpdatedAt = '';
    let bootedCount = -1;

    const bootIfChanged = (data) => {
      const list = Array.isArray(data) ? data : data.movies || [];
      const stamp = data.updated_at || '';
      if (stamp === bootedUpdatedAt && list.length === bootedCount) return;
      bootedUpdatedAt = stamp;
      bootedCount = list.length;
      bootWithData(data);
    };

    const loadFromCache = ('caches' in window)
      ? caches.open(CACHE_NAME).then((cache) => cache.match(DATA_URL)).then((res) => (res ? res.json() : null)).catch(() => null)
      : Promise.resolve(null);

    loadFromCache.then((cached) => { if (cached) bootIfChanged(cached); });

    fetch(DATA_URL, { cache: 'no-cache' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const clone = res.clone();
        const data = await res.json();
        bootIfChanged(data);
        if ('caches' in window) caches.open(CACHE_NAME).then((cache) => cache.put(DATA_URL, clone)).catch(() => {});
      })
      .catch(() => { if (bootedCount < 0) showOfflineFallback(); });
  }
})();
