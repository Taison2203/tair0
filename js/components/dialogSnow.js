import { clearSnowRim, paintSnowRim } from './snowRim.js';

const segmentWidth = 11;
const colors = ['#edf7fc', '#c9e1ef', '#a8c5da'];
const random = (min, max) => min + Math.random() * (max - min);
const paperSelector = ':scope > :is(article, .noticeboard, .dispatch, .inspection, .visitor-guide__paper, .capture-shield__order), :scope > .contact-desk > :is(.request, .submission-result)';

export function createDialogSnow(refresh) {
  const canvas = document.createElement('canvas');
  const canPopover = typeof canvas.showPopover === 'function' && CSS.supports('selector(:popover-open)');
  const context = canvas.getContext('2d');
  if (!context) return null;

  // A modal lives in the browser's top layer, above any ordinary z-index.
  canvas.className = 'winter-dialog-snow';
  canvas.setAttribute('popover', 'manual');
  canvas.setAttribute('aria-hidden', 'true');
  if (canPopover) document.body.append(canvas);
  const openDialogs = new Map();
  const falling = [];
  let front, width, height;

  function release({ rect, depths }) {
    if (!rect) return;
    depths.forEach((depth, index) => {
      for (let i = 0; i < Math.ceil(depth / 2.4); i++) {
        falling.push({
          x: Math.min(rect.right - 2, rect.left + (index + Math.random()) * segmentWidth),
          y: rect.top - random(1, depth + 1),
          vx: random(-43, 43), vy: random(18, 86), size: random(1.8, 4),
          lifetime: random(.55, 1.1), age: 0, color: colors[i % colors.length],
        });
      }
    });
    if (falling.length > 400) falling.splice(0, falling.length - 400);
  }

  const observer = new MutationObserver((changes) => {
    let changed = false;
    for (const { target, attributeName } of changes) {
      if (attributeName === 'hidden' && target.matches('.contact-desk > :is(.request, .submission-result)')) {
        refresh();
        continue;
      }
      if (target.tagName !== 'DIALOG') continue;
      changed = true;
      if (target.open && !openDialogs.has(target)) openDialogs.set(target, { depths: [], age: 0 });
      else if (!target.open && openDialogs.has(target)) {
        const bank = openDialogs.get(target);
        release(bank);
        clearSnowRim(bank.paper);
        openDialogs.delete(target);
      }
    }
    if (!changed) return;
    const next = Array.from(openDialogs.keys()).at(-1);
    if (canPopover && next && next !== front && canvas.matches(':popover-open')) canvas.hidePopover();
    front = next;
    if (canPopover && (front || falling.length) && !canvas.matches(':popover-open')) canvas.showPopover();
    refresh();
  });
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });

  return {
    resize(viewWidth, viewHeight, scale) {
      width = viewWidth;
      height = viewHeight;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
    },
    draw(delta, reduced, storm, narrow) {
      if (!front && !falling.length) {
        if (canPopover && canvas.matches(':popover-open')) canvas.hidePopover();
        return;
      }
      context.clearRect(0, 0, width, height);
      if (front) {
        const bank = openDialogs.get(front);
        bank.age += delta;
        const attached = narrow || !canPopover || front.matches('#news-reader, #doc-inspection');
        if (!attached || reduced || bank.age >= (bank.nextPaint ?? 0)) {
          bank.nextPaint = bank.age + .12;
          const paper = Array.from(front.querySelectorAll(paperSelector)).find(element =>
            !element.hidden && element.getClientRects().length) ?? front;
          if (paper !== bank.paper) {
            clearSnowRim(bank.paper);
            bank.paper = paper;
          }
          const rect = paper.getBoundingClientRect();
          if (rect.width && rect.height) {
            bank.rect = rect;
            const segments = Math.ceil(rect.width / segmentWidth);
            bank.depths.length = Math.min(bank.depths.length, segments);
            for (let i = 0; i < segments; i++) {
              const crest = 2 + (i * 13 % 9) * .55;
              const depth = reduced ? 3 : Math.min(storm ? 12 : 8, 1 + Math.min(bank.age / 2, 1) * crest + bank.age * (storm ? 1.4 : .84));
              bank.depths[i] = depth;
              if (attached) continue;
              const x = Math.round(rect.left + i * segmentWidth);
              const span = Math.min(segmentWidth, rect.right - x);
              if (span <= 0) continue;
              const rim = Math.round(rect.top);
              context.fillStyle = colors[1];
              context.fillRect(x, rim - 1, span, 2);
              context.fillStyle = colors[0];
              context.fillRect(x, rim - Math.round(depth), span, Math.round(depth));
            }
            if (attached) {
              paintSnowRim(paper, bank.depths.reduce((sum, depth) => sum + depth, 0) / segments);
            }
          }
        }
      }
      if (reduced) falling.length = 0;
      for (let i = falling.length - 1; i >= 0; i--) {
        const flake = falling[i];
        flake.age += delta;
        flake.vy += 480 * delta;
        flake.x += flake.vx * delta;
        flake.y += flake.vy * delta;
        if (flake.age >= flake.lifetime || flake.y > height + 4) {
          falling.splice(i, 1);
          continue;
        }
        context.globalAlpha = Math.min(1, (flake.lifetime - flake.age) * 4);
        context.fillStyle = flake.color;
        context.fillRect(Math.round(flake.x), Math.round(flake.y), flake.size, flake.size);
      }
      context.globalAlpha = 1;
      if (canPopover && !front && !falling.length) canvas.hidePopover();
    },
  };
}
