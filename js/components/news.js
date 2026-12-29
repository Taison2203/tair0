/** Read the latest publisher issue without blocking the handbook. */

import { el } from '../core/dom.js?v=reception-20261119';
import { apiFetch } from '../core/api.js?v=privacy-1';
import { getLocale } from '../core/i18n.js?v=reception-20261119';

const REFRESH_MS = 15 * 60 * 1000;
const ISSUE_MAX_AGE = 24 * 60 * 60 * 1000;
const PUBLISHED_ISSUE = 'https://raw.githubusercontent.com/Taison2203/tair0/news-feed/assets/data/shift-news.json';

async function readIssue(force) {
  const options = () => ({
    headers: { Accept: 'application/json' },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout?.(4500),
  });
  const sources = [
    () => fetch(PUBLISHED_ISSUE, options()),
    () => apiFetch('/api/news' + (force ? '?refresh=1' : ''), options()),
    () => fetch(new URL('../../assets/data/shift-news.json', import.meta.url), options()),
  ];
  let saved;
  for (const load of sources) {
    try {
      const response = await load();
      if (!response.ok) continue;
      const data = await response.json();
      const checked = Date.parse(data.checkedAt);
      const items = readableItems([...readableItems(data.context), ...readableItems(data.items)]);
      if (!items.length || !Number.isFinite(checked)) continue;
      const fresh = data.live && Date.now() - checked < ISSUE_MAX_AGE;
      const issue = { ...data, items, live: Boolean(fresh) };
      if (fresh) return issue;
      if (!saved || checked > Date.parse(saved.checkedAt)) saved = issue;
    } catch { /* Try the next source. */ }
  }
  if (saved) return saved;
  throw new Error('News feed unavailable');
}

function readableItems(items) {
  if (!Array.isArray(items)) return [];
  return items.filter(item => {
    if (!item || typeof item.title !== 'string' || !Number.isFinite(Date.parse(item.publishedAt))) return false;
    try {
      const url = new URL(item.href);
      return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        ['news.google.com', 'tengrinews.kz', 'euronews.com'].some(domain => url.hostname === domain || url.hostname.endsWith('.' + domain));
    } catch { return false; }
  }).slice(0, 8);
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return '';
  return new Intl.DateTimeFormat(getLocale(), { day: '2-digit', month: '2-digit' }).format(date);
}

function renderItems(list, items) {
  if (!list) return;
  list.replaceChildren(...items.map((item) => {
    const row = el('li', { class: 'dispatch__item' },
      el('span', { class: 'dispatch__category' }, item.category || item.source || 'СООБЩЕНИЕ'),
      el('h3', {'data-no-translate':'',lang:'ru'}, item.title),
      item.summary ? el('p', {'data-no-translate':'',lang:'ru'}, item.summary) : null,
      el('time', { datetime: item.publishedAt || '' }, item.dateLabel || formatDate(item.publishedAt)),
      el('a', { href: item.href, target: '_blank', rel: 'noopener noreferrer' }, 'Открыть сообщение ↗')
    );
    return row;
  }));
  list.setAttribute('aria-busy', 'false');
}

export function initNews(audio) {
  const list = document.querySelector('[data-news-items]');
  const refreshButton = document.querySelector('[data-news-refresh]');
  const status = document.querySelector('[data-news-status]');
  const updated = document.querySelector('[data-news-updated]');
  const sheet = document.querySelector('.dispatch');
  const reader = document.querySelector('#news-reader');
  const openButton = document.querySelector('[data-news-open]');
  const preview = document.querySelector('[data-news-preview]');
  if (!list || !refreshButton || !status || !updated) return;

  // Keep one live newspaper. On compact screens it moves into an accessible reader.
  const compact = matchMedia('(max-width: 999px), (max-width: 1199px) and (orientation: portrait)');
  const usesReader = () => compact.matches && !document.documentElement.classList.contains('entry-tv');
  const desk = document.querySelector('#desk');
  function placeNewspaper() {
    if (!sheet || !reader || !desk) return;
    if (reader.open) reader.close();
    (usesReader() ? reader : desk).append(sheet);
  }
  placeNewspaper();
  compact.addEventListener('change', placeNewspaper);
  openButton?.addEventListener('click', () => {
    if (!reader || reader.open || !usesReader()) return;
    reader.showModal();
    audio?.play('paper');
    openButton.setAttribute('aria-expanded', 'true');
  });
  document.querySelector('[data-news-close]')?.addEventListener('click', () => reader?.close());
  reader?.addEventListener('close', () => { openButton?.setAttribute('aria-expanded', 'false'); audio?.play('documentClose'); });
  reader?.addEventListener('click', (event) => {
    if (event.target !== reader) return;
    const bounds = reader.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) reader.close();
  });

  const renderContext = (items = []) => {
    renderItems(list, items);
    if (preview) preview.textContent = items.length + ' сообщений · читать газету';
  };
  let activeRequest = null;
  let lastUpdate = 0;
  let displayedIssueTime = 0;
  function writeUpdated(value) {
    updated.textContent = value ? formatDate(value) + ' · ' + new Intl.DateTimeFormat(getLocale(), {
      hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Qyzylorda',
    }).format(new Date(value)) : '—';
  }
  try {
    const saved = JSON.parse(localStorage.getItem('post-news-kz-v2') || 'null');
    if (saved?.items?.length && Number.isFinite(Date.parse(saved.checkedAt)) && Date.now()-Date.parse(saved.checkedAt)<24*60*60*1000) {
      renderContext(readableItems(saved.items));
      writeUpdated(saved.checkedAt);
      displayedIssueTime = Date.parse(saved.checkedAt);
    }
  } catch { /* storage is optional; the live feed still works */ }

  async function update({ force = false } = {}) {
    if (activeRequest) return activeRequest;
    if (force) audio?.play('transmit');
    refreshButton.disabled = true;
    refreshButton.setAttribute('aria-busy', 'true');
    list.setAttribute('aria-busy', 'true');
    status.hidden = false;
    status.textContent = 'Проверяем новости Казахстана и мира…';

    activeRequest = (async () => {
      try {
        const data = await readIssue(force);
        const items = data.items;
        if (Date.parse(data.checkedAt) >= displayedIssueTime) {
          renderContext(items);
          writeUpdated(data.checkedAt);
          displayedIssueTime = Date.parse(data.checkedAt);
          try { localStorage.setItem('post-news-kz-v2', JSON.stringify({ items, checkedAt: data.checkedAt })); } catch { /* Optional storage. */ }
        }
        lastUpdate = Date.now();
        if (force) audio?.play(data.live ? 'newsArrived' : 'warning');
        status.textContent = data.live
          ? items.length
            ? data.partial ? 'Часть лент пока недоступна · показаны доступные сообщения' : 'Казахстан и главные темы мира · выпуск обновлён'
            : 'Проверено · новых сообщений пока нет'
          : list.children.length
            ? 'Лента недоступна. Показан последний сохранённый выпуск.'
            : 'Лента недоступна. Попробуйте обновить выпуск позже.';
        status.hidden = data.live && items.length > 0 && !data.partial;
      } catch {
        if (force) audio?.play('warning', { gain: .7 });
        list.setAttribute('aria-busy', 'false');
        status.hidden = false;
        status.textContent = list.children.length
          ? 'Связь с лентой прервана. Показан последний сохранённый выпуск.'
          : 'Лента временно недоступна. Попробуйте обновить выпуск позже.';
      } finally {
        list.setAttribute('aria-busy', 'false');
        refreshButton.disabled = false;
        refreshButton.removeAttribute('aria-busy');
        activeRequest = null;
      }
    })();
    return activeRequest;
  }

  refreshButton.addEventListener('click', () => update({ force: true }));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastUpdate >= REFRESH_MS) update();
  });
  window.setInterval(() => {
    if (!document.hidden) update();
  }, REFRESH_MS);
  update();

  return { refresh: () => update({ force: true }) };
}
