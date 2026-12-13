// Entry points load this only for the Ukrainian interface. Translate rendered
// labels while keeping native menu values, camera state and saved settings intact.
(async function () {
  const base = document.currentScript.src;
  const response = await fetch(new URL('sony-uk.json?v=20261204', base));
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const dictionary = new Map(Object.entries(await response.json()));
  const cache = new Map();
  const letters = /\p{L}/u;
  const index = new Map();
  for (const key of dictionary.keys()) {
    const first = key[0];
    if (!index.has(first)) index.set(first, []);
    index.get(first).push(key);
  }
  for (const bucket of index.values()) bucket.sort((a, b) => b.length - a.length);

  function translate(text) {
    if (!text || !/[а-яё]/iu.test(text)) return text;
    if (cache.has(text)) return cache.get(text);
    const trimmed = text.trim();
    let result = '';
    if (dictionary.has(trimmed)) {
      result = text.replace(trimmed, () => dictionary.get(trimmed));
    } else {
      for (let i = 0; i < text.length;) {
        const leftIsLetter = i && letters.test(text[i-1]);
        const key = (!leftIsLetter || !letters.test(text[i])) && index.get(text[i])?.find(s => {
          if (!text.startsWith(s, i)) return false;
          const end = i + s.length;
          return end === text.length || !letters.test(s.at(-1)) || !letters.test(text[end]);
        });
        if (key) { result += dictionary.get(key); i += key.length; }
        else result += text[i++];
      }
    }
    if (cache.size > 4000) cache.clear();
    cache.set(text, result);
    return result;
  }

  // The native model searches its part names and descriptions, including the
  // parts that are not currently displayed. Supply their Ukrainian equivalents.
  window.sonyTranslate = translate;
  const written = new WeakMap();
  function translateNode(node) {
    const old = node.nodeValue;
    if (!old || written.get(node) === old || !node.parentElement ||
        node.parentElement.closest('script,style,textarea,[contenteditable=true]')) return;
    const value = translate(old);
    if (value === old) return;
    if (node.parentElement.matches('option:not([value])')) {
      node.parentElement.value = node.parentElement.value;
    }
    written.set(node, value);
    node.nodeValue = value;
  }

  const attrs = ['title', 'placeholder', 'aria-label', 'alt'];
  const attrValues = new WeakMap();
  function element(el) {
    for (const attr of attrs) {
      if (!el.hasAttribute(attr)) continue;
      const old = el.getAttribute(attr);
      let values = attrValues.get(el);
      if (values && values.get(attr) === old) continue;
      const next = translate(old);
      if (old === next) continue;
      if (!values) { values = new Map(); attrValues.set(el, values); }
      values.set(attr, next);
      el.setAttribute(attr, next);
    }
    if (el.matches('a[href]')) {
      const u = new URL(el.href, location.href);
      if (u.origin === location.origin && /^\/trenazher\/sony-a7iv\/(?:shoot\/)?$/.test(u.pathname)) {
        u.searchParams.set('lang','uk');
        if (el.href !== u.href) el.href = u.href;
      } else if (u.href === 'https://helpguide.sony.net/ilc/2110/v1/en/index.html') {
        el.href = u.href.replace('/en/', '/uk/');
      }
    }
  }

  function subtree(node) {
    if (node.nodeType === Node.TEXT_NODE) { translateNode(node); return; }
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches('script,style,textarea')) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        return n.nodeType === Node.ELEMENT_NODE && n.matches('script,style,textarea')
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    let current = node;
    do {
      if (current.nodeType === Node.TEXT_NODE) translateNode(current);
      else element(current);
    } while ((current = walker.nextNode()));
  }

  function start() {
    document.documentElement.lang = 'uk';
    document.title = translate(document.title);
    const meta = document.querySelector('meta[name=description]');
    if (meta) meta.content = translate(meta.content);
    subtree(document.body);
    const languageButton = document.querySelector('.lang-b[data-lang=ru]');
    if (languageButton) languageButton.textContent = 'UA';
    const languageGroup = languageButton?.parentElement;
    if (languageGroup) languageGroup.setAttribute('aria-label','Мова');
    new MutationObserver(records => {
      if (document.documentElement.lang !== 'uk') document.documentElement.lang = 'uk';
      for (const record of records) {
        if (record.type === 'attributes') element(record.target);
        else if (record.type === 'characterData') translateNode(record.target);
        else record.addedNodes.forEach(subtree);
      }
    }).observe(document.body, {
      subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attrs
    });
    const english = document.querySelector('.lang-b[data-lang=en]');
    if (english) english.addEventListener('click', ev => {
      ev.stopImmediatePropagation();
      const u = new URL(location.href);
      u.searchParams.set('lang', 'en');
      u.searchParams.set('from', 'uk');
      location.assign(u.href);
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})().catch(err => console.error('Sony locale:', err.message));
