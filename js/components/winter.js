import { playJingle, playWinterBells } from '../audio/winterBells.js?v=jingle';
import { startSnowfall } from './snowfall.js?v=6';

export function decorateWinter() {
  const gust = startSnowfall();
  const crest = document.querySelector('#language-screen img');
  if (crest) crest.src = 'assets/img/eagle-winter.svg';
  const introSnow = document.createElement('span');
  introSnow.className = 'winter-intro-snow';
  introSnow.setAttribute('aria-hidden', 'true');
  document.querySelector('#brand-intro')?.append(introSnow);
  return gust;
}

function ring(audio) {
  if (!audio.muted && audio.ctx?.state === 'running') {
    playWinterBells(audio.ctx, 'card', 0, audio.sfxBus);
  }
}

export function initWinterSecrets(audio, language, gust) {
  const english = language === 'en';
  const notice = document.createElement('p');
  notice.className = 'winter-secret';
  notice.setAttribute('role', 'status');
  document.body.append(notice);
  let timeout;
  function reveal(message) {
    clearTimeout(timeout);
    notice.textContent = message;
    timeout = setTimeout(() => { notice.textContent = ''; }, 4200);
  }
  function onRepeatedClick(selector, title, callback) {
    const target = document.querySelector(selector);
    if (!target) return;
    let count = 0;
    let last = 0;
    target.addEventListener('click', () => {
      const now = performance.now();
      count = now - last > 2500 ? 1 : count + 1;
      last = now;
      if (count === 3) {
        count = 0;
        callback();
        reveal(title);
      }
    });
  }
  onRepeatedClick('.desk-lamp', english ? 'Weather report intercepted · Blizzard over Pavlton.' :
    'Перехвачена метеосводка · над Павлтоном метель.', () => gust?.());
  onRepeatedClick('[data-desk-photo]', english ? 'Track in the snow · A sleigh passed the post.' :
    'След на снегу · мимо поста проехали сани.', () => ring(audio));
}

export function addWinterCard(audio, language) {
  const footer = document.querySelector('.site-footer');
  const desk = document.querySelector('#desk');
  if (!footer || !desk) return;
  const card = document.createElement('dialog');
  card.className = 'winter-card';
  const paper = document.createElement('article');
  const flap = document.createElement('button');
  flap.type = 'button';
  flap.className = 'winter-letter';
  flap.setAttribute('aria-haspopup', 'dialog');
  const greeting = document.createElement('strong');
  const message = document.createElement('p');
  const english = language === 'en';
  flap.textContent = english ? 'Letter for the next shift' : 'Письмо следующей смене';
  card.setAttribute('aria-label', flap.textContent);
  greeting.textContent = english ? 'HAPPY NEW YEAR!' : 'С НОВЫМ ГОДОМ!';
  message.textContent = english ? 'I left the lamp on. Safe travels home. — The night inspector' :
    'Лампу оставил включённой. Доброй дороги домой. — Ночной инспектор';
  const secret = document.createElement('button');
  let replayAfter = 0;
  function playCardTune() {
    const context = audio.ctx;
    if (audio.muted || context?.state !== 'running' || context.currentTime < replayAfter) return;
    replayAfter = context.currentTime + 3.6;
    playJingle(context, audio.sfxBus);
  }
  secret.type = 'button';
  secret.className = 'winter-card__seal';
  secret.textContent = english ? 'Turn over the seal' : 'Перевернуть печать';
  secret.addEventListener('click', () => {
    message.textContent = english ? 'P.S. The supply office denies receiving three sacks of mandarins.' :
      'P. S. Отдел снабжения отрицает получение трёх мешков мандаринов.';
    playCardTune();
  }, { once: true });
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'winter-card__seal';
  close.textContent = english ? 'Close' : 'Закрыть';
  close.addEventListener('click', () => card.close());
  paper.append(greeting, message, secret, close);
  card.append(paper);
  desk.append(card);
  flap.addEventListener('click', () => {
    card.showModal();
    playCardTune();
  });
  const compact = matchMedia('(max-width: 999px), (max-width: 1199px) and (orientation: portrait)');
  const placeLetter = () => (compact.matches && !document.documentElement.classList.contains('entry-tv')
    ? footer : desk).prepend(flap);
  compact.addEventListener('change', placeLetter);
  placeLetter();
}
