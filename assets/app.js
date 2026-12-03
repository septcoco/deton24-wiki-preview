(function () {
  'use strict';
  var body = document.body;
  var root = body.getAttribute('data-root') || './';
  var desktop = window.matchMedia('(min-width: 901px)');

  // ---- theme
  document.getElementById('theme-toggle').addEventListener('click', function () {
    var cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', cur);
    localStorage.setItem('theme', cur);
  });

  // ---- sidebar toggle (collapse on desktop, drawer on mobile)
  if (localStorage.getItem('navHidden') === '1' && desktop.matches) body.classList.add('nav-hidden');
  document.getElementById('nav-toggle').addEventListener('click', function () {
    if (desktop.matches) {
      body.classList.toggle('nav-hidden');
      localStorage.setItem('navHidden', body.classList.contains('nav-hidden') ? '1' : '0');
    } else {
      body.classList.toggle('nav-open');
    }
  });
  document.getElementById('scrim').addEventListener('click', function () { body.classList.remove('nav-open'); });

  // keep the active page visible in the tree
  var active = document.querySelector('.tree .active');
  var explorer = document.getElementById('pane-explorer');
  if (active && explorer) {
    var r = active.getBoundingClientRect(), pr = explorer.getBoundingClientRect();
    if (r.top < pr.top || r.bottom > pr.bottom) explorer.scrollTop += r.top - pr.top - explorer.clientHeight / 2;
  }

  // ---- edit button: explain what the real wiki does
  var toast = document.getElementById('toast');
  var toastTimer;
  function say(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('show'); }, 3600);
  }
  document.getElementById('login-btn').addEventListener('click', function () {
    say('This preview is read-only. On the real wiki, editors log in here and edit pages in the browser.');
  });

  // ---- tabs
  var tabs = document.querySelectorAll('.tab');
  var paneExplorer = document.getElementById('pane-explorer');
  var paneSearch = document.getElementById('pane-search');
  var q = document.getElementById('q');
  function showTab(name) {
    tabs.forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-tab') === name); });
    paneExplorer.hidden = name !== 'explorer';
    paneSearch.hidden = name !== 'search';
    if (name === 'search') { loadIndex(); setTimeout(function () { q.focus(); }, 0); }
  }
  tabs.forEach(function (t) { t.addEventListener('click', function () { showTab(t.getAttribute('data-tab')); }); });
  function openSearch() {
    if (!desktop.matches) body.classList.add('nav-open');
    body.classList.remove('nav-hidden');
    showTab('search');
  }
  document.getElementById('search-btn').addEventListener('click', openSearch);
  document.addEventListener('keydown', function (e) {
    var typing = /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName);
    if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'F' || e.key === 'f'))) {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape' && typing) {
      showTab('explorer');
    }
  });

  // ---- search
  var index = null, loading = false;
  var results = document.getElementById('results');
  function loadIndex() {
    if (index || loading) return;
    loading = true;
    results.innerHTML = '<div class="info">Loading the search index…</div>';
    fetch(root + 'assets/search.json').then(function (r) { return r.json(); }).then(function (data) {
      index = data.map(function (d) {
        d.lt = d.t.toLowerCase(); d.ls = d.s.toLowerCase(); d.lx = d.x.toLowerCase();
        return d;
      });
      results.innerHTML = '<div class="info">Type at least 2 characters. Searches every page, including the archive.</div>';
      if (q.value) run();
    }).catch(function () {
      results.innerHTML = '<div class="info">The search index could not be loaded. Open the site through a web server (GitHub Pages works); browsers block it on file:// pages.</div>';
    });
  }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mark(s, terms) {
    var out = esc(s);
    terms.forEach(function (t) {
      if (!t) return;
      var re = new RegExp('(' + esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      out = out.replace(re, '<mark>$1</mark>');
    });
    return out;
  }
  function snippet(text, terms) {
    var lx = text.toLowerCase(), pos = -1;
    for (var i = 0; i < terms.length && pos < 0; i++) pos = lx.indexOf(terms[i]);
    if (pos < 0) pos = 0;
    var start = Math.max(0, pos - 60), end = Math.min(text.length, pos + 140);
    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }
  var timer;
  q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 120); });
  function run() {
    if (!index) return;
    var query = q.value.trim().toLowerCase();
    if (query.length < 2) { results.innerHTML = '<div class="info">Type at least 2 characters.</div>'; return; }
    var phrase = /^".*"$/.test(query) ? query.slice(1, -1) : null;
    var terms = phrase ? [phrase] : query.split(/\s+/).filter(Boolean);
    var hits = [];
    for (var i = 0; i < index.length; i++) {
      var d = index[i], score = 0, ok = true;
      for (var j = 0; j < terms.length; j++) {
        var t = terms[j], s = 0, k;
        if (d.lt.indexOf(t) >= 0) s += 12;
        if (d.ls.indexOf(t) >= 0) s += 8;
        k = d.lx.indexOf(t);
        if (k >= 0) { s += 2; var c = 0; while (k >= 0 && c < 20) { c++; k = d.lx.indexOf(t, k + t.length); } s += Math.min(c, 10) * 0.3; }
        if (!s) { ok = false; break; }
        score += s;
      }
      if (ok) {
        if (d.p.indexOf('archive/') === 0) score *= 0.45;
        hits.push([score, d]);
      }
    }
    hits.sort(function (a, b) { return b[0] - a[0]; });
    if (!hits.length) { results.innerHTML = '<div class="info">No results.</div>'; return; }
    var html = '<div class="info">' + hits.length + ' result' + (hits.length > 1 ? 's' : '') + (hits.length > 60 ? ', best 60 shown' : '') + '</div>';
    hits.slice(0, 60).forEach(function (h) {
      var d = h[1];
      var href = (root + d.p) + (d.a ? '#' + d.a : '');
      html += '<a class="hit" href="' + esc(href) + '"><b>' + mark(d.t, terms) + '</b>' +
        (d.s ? '<i>' + mark(d.s, terms) + '</i>' : '') +
        '<span>' + mark(snippet(d.x || d.s || d.t, terms), terms) + '</span></a>';
    });
    results.innerHTML = html;
  }

  // ---- table of contents highlight
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.toc a'));
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var map = {};
    tocLinks.forEach(function (a) { map[decodeURIComponent(a.getAttribute('href').slice(1))] = a; });
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && map[en.target.id]) {
          tocLinks.forEach(function (a) { a.classList.remove('on'); });
          map[en.target.id].classList.add('on');
        }
      });
    }, { rootMargin: '-60px 0px -70% 0px' });
    Object.keys(map).forEach(function (id) { var el = document.getElementById(id); if (el) obs.observe(el); });
  }
})();
