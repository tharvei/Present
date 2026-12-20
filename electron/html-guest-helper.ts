/**
 * Present-owned helper injected into the HTML guest world.
 * No preload, no Node, no Present IPC — only console reports with a fixed prefix.
 */
export const HTML_GUEST_REPORT_PREFIX = 'present-html-guest:'

export const HTML_GUEST_HELPER_SOURCE = `(() => {
  const MAX = 500;
  const PREFIX = ${JSON.stringify(HTML_GUEST_REPORT_PREFIX)};

  function report(msg) {
    try { console.info(PREFIX + JSON.stringify(msg)); } catch (e) {}
  }

  function isEditable(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function textOf(el) {
    return el && el.textContent ? el.textContent.replace(/\\s+/g, ' ').trim() : '';
  }

  function discover() {
    if (!document.querySelectorAll) return { kind: 'page', nodes: [] };
    const sections = Array.from(document.querySelectorAll('section.slide'));
    if (sections.length) return { kind: 'section', nodes: sections.slice(0, MAX) };
    const marked = Array.from(document.querySelectorAll('[data-present-slide]'));
    if (marked.length) return { kind: 'marked', nodes: marked.slice(0, MAX) };
    const page = document.body || document.documentElement;
    return { kind: 'page', nodes: page ? [page] : [] };
  }

  function labelsFor(nodes) {
    const tabs = document.querySelectorAll ? Array.from(document.querySelectorAll('.tab-btn')) : [];
    return nodes.map((node, i) => {
      const tabText = textOf(tabs[i]);
      if (tabText) return tabText;
      const heading = node && node.querySelector && node.querySelector('h1,h2,h3');
      const h = textOf(heading);
      if (h) return h;
      return 'Slide ' + (i + 1);
    });
  }

  function currentIndex(nodes) {
    if (!nodes.length) return 0;
    const active = nodes.findIndex((n) => n.classList && n.classList.contains('active'));
    if (active >= 0) return active;
    const tabs = document.querySelectorAll ? Array.from(document.querySelectorAll('.tab-btn')) : [];
    const tabActive = tabs.findIndex((t) => t.classList && t.classList.contains('active'));
    if (tabActive >= 0 && tabActive < nodes.length) return tabActive;
    const visible = nodes.findIndex((n) => {
      if (!(n instanceof HTMLElement)) return false;
      const style = window.getComputedStyle(n);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
    return visible >= 0 ? visible : 0;
  }

  function snapshot() {
    const found = discover();
    const labels = labelsFor(found.nodes);
    return {
      kind: found.kind,
      slideCount: Math.max(1, found.nodes.length),
      labels: labels.length ? labels : ['Slide 1'],
      index: currentIndex(found.nodes),
    };
  }

  function goTo(index) {
    const found = discover();
    const nodes = found.nodes;
    if (!nodes.length) return snapshot();
    const i = Math.max(0, Math.min(nodes.length - 1, Number(index) || 0));
    const tab = document.querySelector && document.querySelector('.tab-btn[data-slide="' + i + '"]');
    if (tab && typeof tab.click === 'function') {
      tab.click();
      const afterTab = snapshot();
      if (afterTab.index === i) return afterTab;
    }
    if (found.kind === 'page') return snapshot();
    nodes.forEach((n, idx) => {
      if (n.classList) n.classList.toggle('active', idx === i);
      if (n instanceof HTMLElement && nodes.length > 1) {
        if (idx === i) n.style.removeProperty('display');
        else n.style.setProperty('display', 'none', 'important');
      }
    });
    const tabs = document.querySelectorAll ? Array.from(document.querySelectorAll('.tab-btn')) : [];
    tabs.forEach((t, idx) => t.classList && t.classList.toggle('active', idx === i));
    return snapshot();
  }

  function start() {
    if (window.__presentHtmlGuest) return window.__presentHtmlGuest.snapshot();
    if (!document.documentElement || !document.body) return null;

    const denyFs = function () {
      return Promise.reject(new Error('Present owns fullscreen'));
    };
    try { Element.prototype.requestFullscreen = denyFs; } catch (e) {}
    try { HTMLElement.prototype.requestFullscreen = denyFs; } catch (e) {}
    try {
      document.documentElement.requestFullscreen = denyFs;
    } catch (e) {}

    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) {
        try { document.exitFullscreen(); } catch (e) {}
      }
    });

    document.addEventListener('keydown', (e) => {
      const editable = isEditable(e.target);
      const key = e.key;
      const upDown = key === 'ArrowUp' || key === 'ArrowDown';
      const arrows = key === 'ArrowLeft' || key === 'ArrowRight';
      const paging = key === 'PageUp' || key === 'PageDown' || key === ' ' || key === 'Home' || key === 'End';
      const chrome = key === 'f' || key === 'F' || key === 'n' || key === 'N' || key === 'b' || key === 'B' || key === 'w' || key === 'W' || key === 'Escape';
      if (editable) {
        if (!upDown) return;
      } else if (!(upDown || arrows || paging || chrome)) {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      report({
        type: 'key',
        key,
        meta: Boolean(e.metaKey),
        ctrl: Boolean(e.ctrlKey),
        alt: Boolean(e.altKey),
        shift: Boolean(e.shiftKey),
        editable,
      });
    }, true);

    let lastIndex = -1;
    const emitIndex = () => {
      const snap = snapshot();
      if (snap.index === lastIndex) return;
      lastIndex = snap.index;
      report({ type: 'index', index: snap.index, slideCount: snap.slideCount });
    };

    const observer = new MutationObserver(() => emitIndex());
    observer.observe(document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden'],
      childList: true,
    });

    const api = { snapshot, goTo };
    window.__presentHtmlGuest = api;
    const ready = snapshot();
    lastIndex = ready.index;
    report({ type: 'ready', ...ready });
    return ready;
  }

  if (window.__presentHtmlGuest) return window.__presentHtmlGuest.snapshot();
  const readyNow = start();
  if (readyNow) return readyNow;
  const onReady = () => { start(); };
  document.addEventListener('DOMContentLoaded', onReady, { once: true });
  document.addEventListener('readystatechange', () => {
    if (document.readyState !== 'loading') start();
  });
  return null;
})()`
