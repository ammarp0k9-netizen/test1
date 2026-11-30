// Rendering policy only. It never changes simulation clocks, input, entities or rewards.
export function createQualityGovernor(apply, preset = () => 'balanced') {
  const caps = { ultra: 1, balanced: 1, stable: .92, turbo: .84 };
  let ceiling = caps[preset()] || 1, scale = ceiling, previous = 0, average = 16.67, drawAverage = 0;
  let slow = 0, healthy = 0, changed = -Infinity, checked = 0, probeAt = 0, recoveryWait = 15000, lastRecovery = false, disposed = false;
  apply(scale);
  function change(value, now) {
    const next = Math.round(Math.max(.8, Math.min(ceiling, value)) * 100) / 100;
    if (next === scale) return;
    lastRecovery = next > scale; scale = next; changed = now; slow = healthy = 0; apply(scale);
  }
  function sample(now, drawTime) {
    if (disposed) return;
    if (now - checked >= 1000) { checked = now; ceiling = caps[preset()] || 1; if (scale > ceiling) change(ceiling, now); }
    const delta = previous ? now - previous : 0; previous = now;
    if (delta < 4 || delta > 1000) { slow = healthy = 0; return; }
    average += (Math.min(delta, 100) - average) * .12; drawAverage += (drawTime - drawAverage) * .2;
    if (average > 24 && (drawAverage > 5 || average > 36)) { slow += delta; healthy = 0; } else { slow = Math.max(0, slow - delta * 2); }
    if (average < 18.5 && drawAverage < 8) healthy += delta; else healthy = 0;
    if (slow >= 2200 && now - changed >= 3500 && scale > .8) {
      if (lastRecovery && now - changed < 5000) recoveryWait = Math.min(60000, recoveryWait * 2);
      change(scale - .06, now); probeAt = now + recoveryWait;
    } else if (healthy >= 10000 && now >= probeAt && scale < ceiling) {
      change(scale + .06, now); probeAt = now + recoveryWait;
    }
  }
  return { sample, reset() { previous = 0; slow = healthy = 0; }, destroy() { disposed = true; },
    diagnostics: () => ({ scale, ceiling, frameAverage: average, drawAverage, disposed }) };
}

export function graphicsPreset() {
  return typeof window.getPerformanceModePreference === 'function' ? window.getPerformanceModePreference() : 'balanced';
}

// One removal observer for the small set of mounted previews, never one observer per frame.
const previews = new Map();
let removalObserver;
export function previewLifetime(canvas, refresh, dispose) {
  previews.get(canvas)?.();
  const lifetime = new AbortController();
  const listen = (target, type, callback = () => refresh()) => target.addEventListener(type, callback, { signal: lifetime.signal });
  let closed = false;
  const destroy = () => {
    if (closed) return;
    closed = true; lifetime.abort(); previews.delete(canvas); dispose();
    if (!previews.size) { removalObserver?.disconnect(); removalObserver = null; }
  };
  previews.set(canvas, destroy);
  if (!removalObserver) {
    removalObserver = new MutationObserver(records => {
      let removed = false;
      for (const record of records) {
        for (const node of record.removedNodes) if (node.nodeType === 1) { removed = true; break; }
        if (removed) break;
      }
      if (!removed) return;
      for (const [element, release] of previews) if (!element.isConnected) release();
    });
    removalObserver.observe(document.body, { childList: true, subtree: true });
  }
  for (const type of ['resize', 'pageshow', 'lootlingua:runner-input-active', 'lootlingua:runner-input-inactive']) listen(window, type);
  listen(document, 'visibilitychange'); listen(window, 'pagehide', () => refresh(true));
  return { listen, destroy, get closed() { return closed; } };
}
