// theme.js
// The "old school" theme: the site set as if an 18th-century astronomer had
// printed it (assets/css/oldschool.css does the look). The visitor's choice
// is remembered; ?theme=old or ?theme=modern in the address also picks one.
//
// Load in <head>, after i18n.js and before the page is drawn, so the right
// theme shows from the first paint. While the old theme is on, the long s
// (ſ) is set in running text the way printers of the time did; switching
// back restores the text exactly.

var Theme = (function () {
  "use strict";

  var KEY = "theme";
  var root = document.documentElement;
  var old = false;
  try { old = localStorage.getItem(KEY) === "old"; } catch (e) { /* storage blocked */ }
  var q = location.search.match(/[?&]theme=(old|modern)\b/);
  if (q) old = q[1] === "old";

  // ---- long s -------------------------------------------------------------
  // The usual rules: ſ at the start and in the middle of a word; round s at
  // the end, before f, b, k or an apostrophe, and after f. Capitals are
  // untouched, and so are web and email addresses and code.
  var LONG = /(?<!f)s(?=[ac-egh-jl-zà-öø-ÿ])/g;
  var SKIP_TAGS = /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION|PRE|CODE|KBD|SAMP|NOSCRIPT|svg|text|title)$/;
  var SKIP_SEL = "pre, code, kbd, textarea, svg, .sw-repo, .lk-host, .no-longs, [contenteditable], .pub-bib, .preview-banner";
  var originals = new Map();     // text node -> its text before the ſ
  var okCache = new WeakMap();   // element -> may it take the ſ?
  var observer = null;
  var busy = false;

  function longS(text) {
    return text.replace(/\S+/g, function (w) {
      if (/(:\/\/|^www\.|@|\.[a-z]{2,4}\/|[\\_{}<>=])/i.test(w)) return w;
      return w.replace(LONG, "ſ");
    });
  }

  function elementOk(el) {
    if (!el || el.nodeType !== 1) return false;
    if (okCache.has(el)) return okCache.get(el);
    var ok = !SKIP_TAGS.test(el.tagName) && !(el.closest && el.closest(SKIP_SEL));
    if (ok) {
      var cs = getComputedStyle(el);
      // small capitals and capitals have no long s
      ok = cs.textTransform !== "uppercase" && cs.fontVariantCaps !== "small-caps" &&
        cs.fontVariant.indexOf("small-caps") < 0 && cs.fontFamily.indexOf("SC") < 0;
    }
    okCache.set(el, ok);
    return ok;
  }

  function convertNode(node) {
    if (!elementOk(node.parentNode)) return;
    var orig = originals.get(node);
    // a script rewrote the text since: start again from its new text
    if (orig === undefined || node.data !== longS(orig)) orig = node.data;
    var after = longS(orig);
    if (after === orig) { originals.delete(node); return; }
    originals.set(node, orig);
    if (node.data !== after) node.data = after;
  }

  function walk(rootEl) {
    if (rootEl.nodeType === 3) { convertNode(rootEl); return; }
    if (rootEl.nodeType !== 1 || SKIP_TAGS.test(rootEl.tagName)) return;
    var it = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { return /s/.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; }
    });
    var list = [];
    while (it.nextNode()) list.push(it.currentNode);
    list.forEach(convertNode);
  }

  function startLongS() {
    if (!document.body) return;
    busy = true;
    okCache = new WeakMap();
    walk(document.body);
    busy = false;
    if (observer || !window.MutationObserver) return;
    observer = new MutationObserver(function (muts) {
      if (busy) return;
      busy = true;
      muts.forEach(function (m) {
        if (m.type === "characterData") convertNode(m.target);
        else Array.prototype.forEach.call(m.addedNodes, walk);
      });
      observer.takeRecords();
      busy = false;
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function stopLongS() {
    if (observer) { observer.disconnect(); observer = null; }
    originals.forEach(function (text, node) {
      if (node.isConnected && node.data === longS(text)) node.data = text;
    });
    originals.clear();
  }

  // ---- roman numerals, for the imprint and the chapters -------------------
  function roman(n) {
    var out = "";
    [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
      [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]].forEach(function (p) {
      while (n >= p[0]) { out += p[1]; n -= p[0]; }
    });
    return out;
  }

  // words that CSS writes in (chapter and figure labels), in the page's language
  function cssWords() {
    var t = window.I18n ? I18n.t : function (k) { return k; };
    function q(s) { return '"' + String(s).replace(/["\\]/g, "\\$&") + '"'; }
    root.style.setProperty("--old-chap", q(t("old.chap")));
    root.style.setProperty("--old-fig", q(t("old.fig")));
    root.style.setProperty("--old-finis", q(t("old.finis")));
    root.style.setProperty("--old-year", q(roman(new Date().getFullYear())));
  }

  function ready(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }

  function apply() {
    root.classList.toggle("theme-old", old);
    if (old) {
      cssWords();
      // after the page's own scripts have filled it in
      ready(function () { setTimeout(function () { if (old) startLongS(); }, 0); });
    } else {
      stopLongS();
    }
  }

  function set(on) {
    old = !!on;
    try { localStorage.setItem(KEY, old ? "old" : "modern"); } catch (e) { /* storage blocked */ }
    apply();
    try { document.dispatchEvent(new CustomEvent("themechange", { detail: { old: old } })); } catch (e) { /* old browser */ }
    // the header and other parts size themselves to the page
    if (window.jQuery) jQuery(window).trigger("resize");
  }

  apply();

  return {
    isOld: function () { return old; },
    set: set,
    toggle: function () { set(!old); },
    roman: roman
  };
})();
