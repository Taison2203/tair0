/** Public API routing. No bot credentials are shipped to the browser. */
export const API_ORIGIN = 'https://tair-portfolio-api.q5yhpcm78q.chatgpt.site';
const idPattern = /^[a-f0-9]{64}$/;
const routes = new Set(['/api/contact', '/api/contact/state', '/api/telegram/link',
  '/api/social', '/api/social/view', '/api/social/like', '/api/news']);

// The pass is a short-lived link to this bot, never an arbitrary URL from a response.
export function telegramPass(data, kind = 'link') {
  const match = typeof data?.url === 'string' && /^https:\/\/t\.me\/tair0_bot\?start=(link|admin)_[a-f0-9]{48}$/.exec(data.url);
  if (!match || match[1] !== kind || !Number.isSafeInteger(data.expiresIn) ||
      data.expiresIn <= 0 || data.expiresIn > (kind === 'admin' ? 300 : 900)) {
    throw Error('Недействительный пропуск Telegram / Invalid Telegram pass');
  }
  return data.url;
}

export function canUsePrivateActions() {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  return window.top === window.self && (local || location.origin === 'https://tair0.me' || location.origin === 'https://www.tair0.me');
}

let visitorId;
function visitor() {
  if (visitorId) return visitorId;
  let saved;
  try { saved = localStorage.getItem('inspector.api.visitor'); } catch { /* restricted storage */ }
  // Migrate old visits. Static hosting does not need this ID with every request.
  try {
    const legacy = document.cookie.split(/;\s*/).find(value => value.startsWith('inspector_visitor='));
    if (legacy) {
      if (!idPattern.test(saved || '')) saved = legacy.split('=')[1];
      document.cookie = 'inspector_visitor=; Path=/; Max-Age=0; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    }
  } catch { /* cookies disabled */ }
  visitorId = idPattern.test(saved || '') ? saved : [...crypto.getRandomValues(new Uint8Array(32))].map(value => value.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem('inspector.api.visitor', visitorId); } catch { /* this visit only */ }
  return visitorId;
}
export function apiFetch(path, options = {}) {
  const route = path.split('?')[0];
  if (!routes.has(route)) throw Error('Unknown API route');
  const headers = new Headers(options.headers);
  const personal = route !== '/api/news';
  if (personal && !canUsePrivateActions()) throw Error('Open https://tair0.me/ directly');
  if (personal) headers.set('X-Visitor-ID', visitor());
  const hosted = ['tair0.me', 'www.tair0.me'].includes(location.hostname);
  const base = personal || hosted ? API_ORIGIN : '';
  return fetch(base + path, { ...options, headers, credentials: 'omit', cache: 'no-store',
    redirect: 'error', referrerPolicy: 'no-referrer' });
}
