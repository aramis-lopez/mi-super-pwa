/* Mi Súper — lista de compras offline
   Todo el estado vive en localStorage, en este dispositivo. */
(() => {
  'use strict';

  const KEY = 'misuper:v1';
  const MAX_SUGG = 12;

  const $ = (id) => document.getElementById(id);
  const el = {
    pendingList: $('pendingList'), doneList: $('doneList'),
    pendingSection: $('pendingSection'), doneSection: $('doneSection'),
    pendingCount: $('pendingCount'), doneCount: $('doneCount'),
    empty: $('emptyState'), allDone: $('allDone'),
    fill: $('progressFill'), bar: $('progressBar'), progressText: $('progressText'),
    form: $('addForm'), input: $('itemInput'), chips: $('chips'),
    toast: $('toast'), toastMsg: $('toastMsg'), toastAction: $('toastAction'),
    menu: $('menu'), menuBtn: $('menuBtn'), wakeRow: $('wakeRow'),
    installBtn: $('installBtn'), iosHint: $('iosHint'),
    offline: $('offlineBadge'), addbar: $('addbar'),
  };

  /* ---------- Estado ---------- */
  // items: [{id, name, qty, done, created, doneAt}]
  // history: { "leche": {name:"Leche", count: 4, last: 1700000000000} }
  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (Array.isArray(s.items)) return { items: s.items, history: s.history || {} };
      }
    } catch (_) { /* almacenamiento no disponible */ }
    return { items: [], history: {} };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {}
  }

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const norm = (s) => s.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const cap = (s) => s.charAt(0).toLocaleUpperCase('es') + s.slice(1);

  /* «3 manzanas», «manzanas x3», «manzanas 3» → {name, qty} */
  function parse(text) {
    let t = text.replace(/\s+/g, ' ').trim();
    let qty = 1, m;
    if ((m = t.match(/^(\d{1,3})\s*[x×]?\s+(.+)$/i))) { qty = +m[1]; t = m[2]; }
    else if ((m = t.match(/^(.+?)\s*[x×]\s*(\d{1,3})$/i))) { t = m[1]; qty = +m[2]; }
    else if ((m = t.match(/^(.+?)\s+(\d{1,3})$/))) { t = m[1]; qty = +m[2]; }
    qty = Math.max(1, Math.min(999, qty || 1));
    return { name: cap(t.trim()), qty };
  }

  /* ---------- Acciones ---------- */
  function addItem(text) {
    const { name, qty } = parse(text);
    if (!name) return;
    const key = norm(name);

    // Si ya existe, suma cantidad (y lo regresa a pendientes)
    const existing = state.items.find((i) => norm(i.name) === key);
    if (existing) {
      if (existing.done) { existing.done = false; existing.qty = qty; }
      else existing.qty = Math.min(999, existing.qty + qty);
      flash(existing.id);
      toast(`${existing.name}: ahora ${existing.qty}`);
    } else {
      state.items.push({ id: uid(), name, qty, done: false, created: Date.now() });
    }

    const h = state.history[key] || { name, count: 0 };
    h.name = name; h.count += 1; h.last = Date.now();
    state.history[key] = h;

    commit();
  }

  function toggle(id) {
    const it = state.items.find((i) => i.id === id);
    if (!it) return;
    it.done = !it.done;
    it.doneAt = it.done ? Date.now() : undefined;
    if (it.done && navigator.vibrate) navigator.vibrate(12);
    commit();
  }

  function setQty(id, delta) {
    const it = state.items.find((i) => i.id === id);
    if (!it) return;
    it.qty = Math.max(1, Math.min(999, it.qty + delta));
    commit();
  }

  function remove(id) {
    const idx = state.items.findIndex((i) => i.id === id);
    if (idx < 0) return;
    const [it] = state.items.splice(idx, 1);
    commit();
    toast(`Se quitó «${it.name}»`, 'Deshacer', () => {
      state.items.splice(Math.min(idx, state.items.length), 0, it);
      commit();
    });
  }

  function bulk(label, mutate) {
    const before = JSON.parse(JSON.stringify(state));
    mutate();
    commit();
    toast(label, 'Deshacer', () => { state = before; commit(); });
  }

  function commit() { save(); render(); publicarWidget(); }

  /* ---------- Render ---------- */
  const ICON_MINUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 12h14"/></svg>';
  const ICON_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

  function itemNode(it) {
    const li = document.createElement('li');
    li.className = 'item' + (it.done ? ' done' : '');
    li.dataset.id = it.id;

    const check = document.createElement('button');
    check.type = 'button';
    check.className = 'check';
    check.setAttribute('role', 'checkbox');
    check.setAttribute('aria-checked', String(it.done));
    check.dataset.act = 'toggle';
    const box = document.createElement('span'); box.className = 'box'; box.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span'); name.className = 'name'; name.textContent = it.name;
    check.append(box, name);

    const qty = document.createElement('div');
    qty.className = 'qty';
    qty.innerHTML =
      `<button type="button" data-act="dec" aria-label="Menos ${esc(it.name)}" ${it.qty <= 1 ? 'disabled' : ''}>${ICON_MINUS}</button>` +
      `<span class="n" aria-label="Cantidad">${it.qty > 1 || !it.done ? '×' + it.qty : ''}</span>` +
      `<button type="button" data-act="inc" aria-label="Más ${esc(it.name)}">${ICON_PLUS}</button>`;

    const del = document.createElement('button');
    del.type = 'button'; del.className = 'del'; del.dataset.act = 'del';
    del.setAttribute('aria-label', `Quitar ${it.name}`);
    del.innerHTML = ICON_X;

    li.append(check, qty, del);
    return li;
  }

  function esc(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function render() {
    const pending = state.items.filter((i) => !i.done);
    const done = state.items.filter((i) => i.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    const total = state.items.length;

    el.pendingList.replaceChildren(...pending.map(itemNode));
    el.doneList.replaceChildren(...done.map(itemNode));

    el.pendingSection.hidden = pending.length === 0;
    el.doneSection.hidden = done.length === 0;
    el.empty.hidden = total > 0;
    el.allDone.hidden = !(total > 0 && pending.length === 0);
    el.pendingCount.textContent = pending.length;
    el.doneCount.textContent = done.length;

    const pct = total ? Math.round((done.length / total) * 100) : 0;
    el.fill.style.width = pct + '%';
    el.bar.setAttribute('aria-valuenow', pct);
    el.progressText.textContent = total === 0
      ? 'Tu lista está vacía'
      : `${done.length} de ${total} en el carrito`;

    document.title = pending.length ? `(${pending.length}) Mi Súper` : 'Mi Súper · Lista de compras';
    renderChips();
  }

  function renderChips() {
    const inList = new Set(state.items.filter((i) => !i.done).map((i) => norm(i.name)));
    const q = norm(el.input.value);
    const list = Object.entries(state.history)
      .filter(([k]) => !inList.has(k) && (!q || k.includes(q)) && k !== q)
      .sort((a, b) => (b[1].count - a[1].count) || (b[1].last - a[1].last))
      .slice(0, MAX_SUGG);

    el.chips.replaceChildren(...list.map(([, h]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sugg'; b.textContent = '+ ' + h.name;
      b.dataset.name = h.name;
      return b;
    }));
    el.chips.hidden = list.length === 0;
    syncAddbarHeight();
  }

  function flash(id) {
    requestAnimationFrame(() => {
      const li = document.querySelector(`.item[data-id="${id}"]`);
      if (li) li.animate?.([{ transform: 'scale(1.03)' }, { transform: 'none' }], { duration: 220 });
    });
  }

  function syncAddbarHeight() {
    document.documentElement.style.setProperty('--addbar-h', el.addbar.offsetHeight + 'px');
  }

  /* ---------- Toast ---------- */
  let toastTimer, toastUndo;
  function toast(msg, actionLabel, onAction) {
    clearTimeout(toastTimer);
    el.toastMsg.textContent = msg;
    toastUndo = onAction || null;
    el.toastAction.hidden = !actionLabel;
    el.toastAction.textContent = actionLabel || '';
    el.toast.classList.add('show');
    toastTimer = setTimeout(hideToast, actionLabel ? 5000 : 2200);
  }
  function hideToast() { el.toast.classList.remove('show'); toastUndo = null; }
  el.toastAction.addEventListener('click', () => { const f = toastUndo; hideToast(); if (f) f(); });

  /* ---------- Eventos ---------- */
  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = el.input.value;
    if (!v.trim()) { el.input.focus(); return; }
    // Permite pegar varias cosas separadas por coma o salto de línea
    v.split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean).forEach(addItem);
    el.input.value = '';
    renderChips();
    el.input.focus();
  });

  el.input.addEventListener('input', renderChips);

  el.chips.addEventListener('click', (e) => {
    const b = e.target.closest('.sugg');
    if (!b) return;
    addItem(b.dataset.name);
    el.input.value = '';
    renderChips();
  });

  const onListClick = (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const id = btn.closest('.item').dataset.id;
    const act = btn.dataset.act;
    if (act === 'toggle') toggle(id);
    else if (act === 'inc') setQty(id, 1);
    else if (act === 'dec') setQty(id, -1);
    else if (act === 'del') remove(id);
  };
  el.pendingList.addEventListener('click', onListClick);
  el.doneList.addEventListener('click', onListClick);

  /* ---------- Menú ---------- */
  el.menuBtn.addEventListener('click', () => {
    if (typeof el.menu.showModal === 'function') el.menu.showModal();
    else el.menu.setAttribute('open', '');
  });
  el.menu.addEventListener('click', (e) => {
    if (e.target === el.menu) { el.menu.close(); return; } // toque en el fondo
    const row = e.target.closest('[data-action]');
    if (!row) return;
    const a = row.dataset.action;
    if (a !== 'wake') el.menu.close();
    actions[a]?.();
  });

  const actions = {
    uncheck() {
      if (!state.items.some((i) => i.done)) return toast('No hay nada marcado');
      bulk('Se desmarcó todo', () => state.items.forEach((i) => { i.done = false; i.doneAt = undefined; }));
    },
    clearDone() {
      const n = state.items.filter((i) => i.done).length;
      if (!n) return toast('El carrito está vacío');
      bulk(`Se quitaron ${n} del carrito`, () => { state.items = state.items.filter((i) => !i.done); });
    },
    clearAll() {
      if (!state.items.length) return toast('La lista ya está vacía');
      bulk('Lista vaciada', () => { state.items = []; });
    },
    forget() {
      if (!Object.keys(state.history).length) return toast('No hay sugerencias guardadas');
      bulk('Sugerencias borradas', () => { state.history = {}; });
    },
    async share() {
      const pending = state.items.filter((i) => !i.done);
      if (!pending.length) return toast('No hay nada pendiente para compartir');
      const text = '🛒 Lista de compras\n' + pending.map((i) => `• ${i.name}${i.qty > 1 ? ' ×' + i.qty : ''}`).join('\n');
      try {
        if (navigator.share) { await navigator.share({ title: 'Lista de compras', text }); return; }
        await navigator.clipboard.writeText(text);
        toast('Lista copiada al portapapeles');
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        toast('No se pudo compartir');
      }
    },
    wake: toggleWake,
  };

  /* ---------- Pantalla encendida (Wake Lock) ---------- */
  let wakeLock = null, wantWake = false;
  if (!('wakeLock' in navigator)) el.wakeRow.hidden = true;

  async function toggleWake() {
    wantWake = !wantWake;
    if (wantWake) await requestWake(); else releaseWake();
    el.wakeRow.setAttribute('aria-checked', String(wantWake));
  }
  async function requestWake() {
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (_) {
      wantWake = false;
      el.wakeRow.setAttribute('aria-checked', 'false');
      toast('No se pudo mantener la pantalla encendida');
    }
  }
  function releaseWake() { if (wakeLock) wakeLock.release(); wakeLock = null; }
  document.addEventListener('visibilitychange', () => {
    if (wantWake && document.visibilityState === 'visible' && !wakeLock) requestWake();
  });

  /* ---------- Instalación ---------- */
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    el.installBtn.hidden = false;
  });
  el.installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    el.installBtn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { el.installBtn.hidden = true; toast('¡App instalada!'); });

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (isIOS && !standalone) el.iosHint.hidden = false;

  /* ---------- Conexión ---------- */
  const updateOnline = () => { el.offline.hidden = navigator.onLine; };
  window.addEventListener('online', updateOnline);
  window.addEventListener('offline', updateOnline);
  updateOnline();

  /* ---------- Sincronizar entre pestañas ---------- */
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) { state = load(); render(); }
  });

  window.addEventListener('resize', syncAddbarHeight);

  /* ---------- Service worker ---------- */
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  // Pide almacenamiento persistente para que el navegador no borre la lista
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  /* ---------- Widget de Windows 11 ---------- */
  // El service worker (sw.js) dibuja el widget del panel de widgets, pero no puede leer
  // localStorage: por eso aquí se publican los datos ya listos para la plantilla
  // widgets/misuper-template.json. El nombre de la caché y la clave deben coincidir con sw.js.
  const CACHE_WIDGET = 'misuper-widget';
  const CLAVE_WIDGET = './widget-datos.json';
  const WIDGET_MAX = 4; // artículos que caben en el widget

  function datosWidget() {
    const pendientes = state.items.filter((i) => !i.done);
    const total = state.items.length;
    const faltan = pendientes.length - WIDGET_MAX;
    return {
      progreso: total === 0 ? 'Tu lista está vacía' : `${total - pendientes.length} de ${total} en el carrito`,
      pendientes: pendientes.slice(0, WIDGET_MAX).map((i) => ({ nombre: i.name, cantidad: i.qty > 1 ? '×' + i.qty : '' })),
      hayPendientes: pendientes.length > 0,
      hayExtra: faltan > 0,
      extra: faltan > 0 ? `+${faltan} más en la lista` : '',
      vacio: pendientes.length === 0,
      mensajeVacio: total === 0
        ? 'Toca «Agregar» para escribir tu primer artículo.'
        : '¡Todo está en el carrito! Ya puedes pasar a la caja.',
    };
  }

  // Guarda los datos del widget y avisa al service worker para que lo vuelva a dibujar
  async function publicarWidget() {
    if (!('caches' in window) || !('serviceWorker' in navigator)) return;
    try {
      const cache = await caches.open(CACHE_WIDGET);
      await cache.put(CLAVE_WIDGET, new Response(JSON.stringify(datosWidget()), {
        headers: { 'Content-Type': 'application/json' },
      }));
      const registro = await navigator.serviceWorker.ready;
      if (registro.active) registro.active.postMessage({ tipo: 'widgets-actualizar' });
    } catch (_) { /* sin caché o sin service worker: el widget conserva sus datos anteriores */ }
  }

  // El botón «Agregar» del widget abre la app con ?accion=agregar
  if (new URLSearchParams(location.search).get('accion') === 'agregar') {
    history.replaceState(null, '', location.pathname); // quita el parámetro de la dirección
    el.input.focus();
  }

  render();
  publicarWidget();
})();
