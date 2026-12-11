// Search by train number or by any station on the route. Used on the home page and in the train page's top bar.
(function () {
  const DATA = window.SEARCH_INDEX || [];
  const norm = s => s.toLowerCase().replace(/[ʼ'’`]/g, '').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const ALIAS = { 'київ': ['дарниця'] }; // city names that do not appear inside their station names
  for (const e of DATA) { e._nums = e.num.split('/'); e._st = e.stations.map(norm); e._from = norm(e.from); }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tripsWord = n => n % 10 === 1 && n % 100 !== 11 ? 'рейс' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'рейси' : 'рейсів');
  const hit = (st, q) => st.startsWith(q) || (q.length >= 3 && st.split(' ').some(w => w.startsWith(q)));

  function search(raw) {
    const qn = norm(raw);
    if (!qn) return null;
    if (/^\d+$/.test(qn)) {
      const hits = DATA.filter(e => e._nums.some(n => n.startsWith(qn)));
      hits.sort((a, b) => (b._nums.includes(qn) - a._nums.includes(qn)) || (+a._nums[0] - +b._nums[0]) || b.trips - a.trips);
      return [{ title: null, items: hits.map(e => ({ e })) }];
    }
    const terms = [qn, ...(ALIAS[qn] || [])];
    const from = [], through = [];
    for (const e of DATA) {
      const idx = e._st.findIndex(st => terms.some(t => hit(st, t)));
      if (idx < 0) continue;
      const isFrom = terms.some(t => hit(e._from, t));
      (isFrom ? from : through).push({ e, via: isFrom ? null : e.stations[idx] });
    }
    const byTrips = (a, b) => b.e.trips - a.e.trips;
    from.sort(byTrips); through.sort(byTrips);
    return [{ title: 'Відправляються звідси', items: from }, { title: 'Проходять через станцію', items: through }]
      .filter(g => g.items.length);
  }

  function optionHtml(e, via, i) {
    return `<li role="option" id="${i.prefix}-${i.n}" data-i="${i.n}" aria-selected="false">
      <span class="num">${esc(e.num)}</span>
      <span class="route">${esc(e.from)}<span class="arr">→</span>${esc(e.to)}</span>
      <span class="meta">${via ? `через <b>${esc(via)}</b> · ` : ''}${e.trips} ${tripsWord(e.trips)}${e.trips < 3 ? ' · мало даних' : ''}</span>
    </li>`;
  }

  window.trainUrl = e => 'train.html?id=' + encodeURIComponent(e.id);

  window.attachSearch = function (input, list, opts = {}) {
    const prefix = list.id || 'opt';
    let options = [], active = -1;
    function render() {
      const groups = search(input.value);
      options = [];
      if (!groups) { close(); return; }
      let html = '';
      for (const g of groups) {
        if (g.title) html += `<li class="group" role="presentation">${g.title} · ${g.items.length}</li>`;
        for (const { e, via } of g.items.slice(0, 60)) {
          html += optionHtml(e, via, { prefix, n: options.length }); options.push(e);
        }
      }
      if (!options.length) html = norm(input.value) === '404'
        ? `<li class="empty egg">Потяг № 404 не знайдено. Але він теж запізнюється.</li>`
        : `<li class="empty">Нічого не знайдено. Спробуйте номер потяга або іншу назву станції.</li>`;
      list.innerHTML = html;
      list.style.setProperty('--numlen', Math.max(3, ...options.map(e => e.num.length)));
      list.hidden = false; input.setAttribute('aria-expanded', 'true');
      setActive(options.length ? 0 : -1);
    }
    function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; input.removeAttribute('aria-activedescendant'); }
    function setActive(i) {
      const prev = list.querySelector('[aria-selected="true"]'); if (prev) prev.setAttribute('aria-selected', 'false');
      active = i;
      const el = document.getElementById(prefix + '-' + i);
      if (el) { el.setAttribute('aria-selected', 'true'); el.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', el.id); }
    }
    const go = e => { location.href = trainUrl(e); };
    input.addEventListener('input', render);
    input.addEventListener('focus', () => { if (input.value) render(); });
    input.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { close(); return; }
      if (list.hidden || !options.length) return;
      if (ev.key === 'ArrowDown') { ev.preventDefault(); setActive((active + 1) % options.length); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); setActive((active - 1 + options.length) % options.length); }
      else if (ev.key === 'Enter' && active >= 0) { ev.preventDefault(); go(options[active]); }
    });
    list.addEventListener('pointerdown', ev => {
      const li = ev.target.closest('li[data-i]'); if (li) { ev.preventDefault(); go(options[+li.dataset.i]); }
    });
    document.addEventListener('pointerdown', ev => { if (!input.parentElement.contains(ev.target)) close(); });
    if (opts.autofocus) input.focus({ preventScroll: true });
  };

  // home page
  const stats = document.getElementById('stats');
  if (stats) {
    const total = DATA.reduce((s, e) => s + e.trips, 0);
    stats.innerHTML = `<span>${new Set(DATA.map(e => e.num)).size} потягів</span><span>${total.toLocaleString('uk-UA')} рейсів</span><span>${new Set(DATA.flatMap(e => e.stations)).size} станцій</span>`;
  }
  const q = document.getElementById('q');
  if (q && document.body.classList.contains('home')) attachSearch(q, document.getElementById('results'), { autofocus: true });
})();
