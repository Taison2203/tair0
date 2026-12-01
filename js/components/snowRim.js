// A shadow painted on the element itself stays with it during native scrolling.
const originalShadows = new WeakMap();

export function paintSnowRim(element, depth) {
  const pixels = Math.round(depth);
  if (element.style.getPropertyValue('--snow-depth') === pixels + 'px') return;
  if (!originalShadows.has(element)) {
    const shadow = getComputedStyle(element).boxShadow;
    originalShadows.set(element, true);
    element.style.setProperty('--snow-original-shadow', shadow === 'none' ? '0 0 transparent' : shadow);
    element.classList.add('has-snow-rim');
  }
  element.style.setProperty('--snow-depth', pixels + 'px');
}

export function clearSnowRim(element) {
  if (!element || !originalShadows.delete(element)) return;
  element.classList.remove('has-snow-rim');
  element.style.removeProperty('--snow-depth');
  element.style.removeProperty('--snow-original-shadow');
}
