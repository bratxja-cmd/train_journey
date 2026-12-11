// Train page: route map, delays per station, trips, moving train model.
(function () {
  const IDX = window.SEARCH_INDEX || [];
  const params = new URLSearchParams(location.search);
  const entry = IDX.find(e => e.id === params.get('id')); // unknown id: say so, never show another train
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // phones: narrow screen; touch: no hover, so hover tooltips would only get stuck under the finger
  const isPhone = () => matchMedia('(max-width: 900px)').matches;
  const noHover = matchMedia('(hover: none)').matches;
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- formatting ----------
  const MONTHS = ['січ.', 'лют.', 'бер.', 'квіт.', 'трав.', 'черв.', 'лип.', 'серп.', 'вер.', 'жовт.', 'лист.', 'груд.'];
  const fmtDate = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };
  function fmtDur(min) {
    if (min == null) return '—';
    const m = Math.round(Math.abs(min)), sign = min < 0 ? '−' : '';
    if (m < 60) return `${sign}${m} хв`;
    const h = Math.floor(m / 60), r = m % 60;
    return `${sign}${h} год${r ? ` ${r} хв` : ''}`;
  }
  function fmtShort(min) {
    if (min == null) return '—';
    const m = Math.round(Math.abs(min)), sign = min < 0 ? '−' : '';
    return m < 60 ? `${sign}${m}′` : `${sign}${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  }
  const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
  // a delay put into everyday units; one is picked at random each time
  function worth(min) {
    const opts = [
      min >= 40 && (() => { const n = Math.round(min / 20); return `${n} ${plural(n, 'склянка', 'склянки', 'склянок')} чаю з підсклянником`; }),
      min >= 60 && (() => { const n = Math.round(min / 60 * 5); return `${n} км пішки`; }),
      min >= 90 && (() => { const n = Math.round(min / 45); return `${n} ${plural(n, 'серія', 'серії', 'серій')} серіалу`; }),
      min >= 180 && (() => { const n = Math.round(min / 90); return `${n} ${plural(n, 'цикл', 'цикли', 'циклів')} сну`; }),
    ].filter(Boolean);
    return opts.length ? opts[Math.floor(Math.random() * opts.length)]() : null;
  }
  const fmtDelta = v => v == null ? '' : (Math.round(v) > 0 ? '+' : Math.round(v) < 0 ? '−' : '±') + Math.abs(Math.round(v));
  const inTrips = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'рейсі' : 'рейсах'}`;
  const tripsWord = n => n % 10 === 1 && n % 100 !== 11 ? 'рейс' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'рейси' : 'рейсів');

  // ---------- colour scales: cold blue → frost → signal red ----------
  const BLUE = [61, 111, 176], FROST = [190, 207, 232], RED = [226, 50, 60];
  const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  function scale(v, mid, hi) {
    if (v == null) return '#4a5568';
    if (v <= 0) return mix(BLUE, BLUE, 0);
    if (v <= mid) return mix(BLUE, FROST, v / mid);
    return mix(FROST, RED, Math.min(1, (v - mid) / (hi - mid)));
  }
  const colDelay = v => scale(v, 30, 180);   // delay at a station, minutes
  const colDelta = v => scale(v, 8, 40);     // minutes gained on a segment

  // ---------- reasons ----------
  const ICON = {
    uav: '<rect x="6.5" y="6.5" width="3" height="3" rx=".6"/><circle cx="3.5" cy="3.5" r="2"/><circle cx="12.5" cy="3.5" r="2"/><circle cx="3.5" cy="12.5" r="2"/><circle cx="12.5" cy="12.5" r="2"/><path d="M5 5l1.6 1.6M11 5L9.4 6.6M5 11l1.6-1.6M11 11L9.4 9.4"/>',
    tech: '<path d="M10.5 2.3a3.2 3.2 0 0 0-3.4 4.2L2.3 11.3l2.4 2.4 4.8-4.8a3.2 3.2 0 0 0 4.2-3.4l-1.9 1.9-1.9-.5-.5-1.9z"/>',
    turn: '<path d="M3 8a5 5 0 0 1 8.6-3.5M13 8a5 5 0 0 1-8.6 3.5"/><path d="M11.8 1.6v3.1H8.7M4.2 14.4v-3.1h3.1"/>',
    border: '<path d="M3 14.5V2.5M3 6h11v3H3M6.5 6l2 3M10.5 6l2 3"/>',
    link: '<rect x="1.5" y="5.5" width="7.5" height="5" rx="2.5"/><rect x="7" y="5.5" width="7.5" height="5" rx="2.5"/>',
    meet: '<path d="M2 5.5h10.5L10.5 3.5M14 10.5H3.5l2 2"/>',
  };
  const REASON_LABEL = {
    uav: 'Загрози БПЛА', tech: 'Технічні причини', turn: 'Затримка обігового поїзда',
    border: 'Прикордонний контроль', link: 'Очікування стиковки', meet: 'Затримка зустрічного',
  };
  const icon = k => k ? `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true">${ICON[k]}</svg>` : '';

  // ---------- state ----------
  let D, mode = 'avg', tripIdx = -1, sel = -1;
  // the model is picked at random and changes with every newly chosen trip
  const MODEL_KEYS = Object.keys(TRAIN_MODELS);
  let modelKey = MODEL_KEYS[Math.floor(Math.random() * MODEL_KEYS.length)];
  window.NK = window.NK || {}; NK.model = modelKey;
  function nextModel() {
    const others = MODEL_KEYS.filter(k => k !== modelKey);
    modelKey = NK.model = others[Math.floor(Math.random() * others.length)];
    if (trainMarker) trainMarker.setIcon(trainIcon());
  }

  // ---------- load data ----------
  if (!entry) {
    document.body.classList.add('not-found');
    $('num').textContent = 'Потяг не знайдено';
    $('route').innerHTML = '<a href="index.html">Повернутися до пошуку</a>';
    $('period').textContent = 'Посилання застаріле або пошкоджене';
    attachSearch($('q'), $('results'));
    return;
  }
  const sc = document.createElement('script');
  sc.src = `data/trains/${entry.file}.js`;
  sc.onload = () => init(window.TRAIN_DATA);
  sc.onerror = () => { $('num').textContent = 'Не вдалося завантажити дані'; };
  document.head.append(sc);

  // localStorage may be blocked (Safari) or hold anything: every other site on the same origin can write to it
  // (all GitHub Pages sites of one account share <account>.github.io), so read it defensively
  const storeGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const storeSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } };
  function recentIds() {
    try {
      const r = JSON.parse(storeGet('nk-recent') || '[]');
      return Array.isArray(r) ? r.filter(x => typeof x === 'string').slice(0, 8) : [];
    } catch (e) { return []; }
  }

  function remember() {
    const r = recentIds().filter(x => x !== D.id);
    r.unshift(D.id); storeSet('nk-recent', JSON.stringify(r.slice(0, 8)));
  }

  function init(data) {
    D = data;
    document.title = `${D.num} ${D.from} → ${D.to} — Нічна колія`;
    remember();
    renderHead(); renderKpis(); renderReasons(); renderTrips(); renderLegend();
    buildMap(); refresh();
    attachSearch($('q'), $('results'));
    setupSwitcher();
    $('modeAvg').onclick = () => setMode('avg');
    if (tripsWithData() === 1) { $('modeAvg').textContent = 'Усі дані (1 рейс)'; $('colDelay').textContent = 'Затримка'; }
    const lastWithStops = D.trips.map(hasStops).lastIndexOf(true);
    if (lastWithStops < 0) $('modeTrip').disabled = true;
    $('modeTrip').onclick = () => lastWithStops >= 0 && setMode('trip', tripIdx >= 0 ? tripIdx : lastWithStops);
  }

  // ---------- panel ----------
  function renderHead() {
    $('swNum').textContent = D.num;
    $('swRoute').textContent = `${D.from} → ${D.to}`;
    $('num').textContent = D.num;
    $('route').innerHTML = `${esc(D.from)}<span class="arr">→</span>${esc(D.to)}`;
    $('period').textContent = `${D.totals.trips} ${tripsWord(D.totals.trips)} · ${fmtDate(D.period[0])} — ${fmtDate(D.period[1])} 2026`;
  }
  function renderKpis() {
    const t = D.totals;
    $('kpis').innerHTML = `
      <div class="kpi big"><span class="v">${t.sumH.toLocaleString('uk-UA')}<small> год</small></span><span class="l">сумарне запізнення за період${t.sumH >= 48 ? ` · це ${(t.sumH / 24).toLocaleString('uk-UA', { maximumFractionDigits: 1 })} доби понад розклад` : ''}</span></div>
      <div class="kpi"><span class="v">${fmtDur(t.mean)}</span><span class="l">у середньому на рейс</span></div>
      <div class="kpi"><span class="v">${fmtDur(t.median)}</span><span class="l">медіана</span></div>
      <div class="kpi"><span class="v hot">${fmtDur(t.max)}</span><span class="l">найбільше</span></div>`;
  }
  function renderReasons() {
    const r = D.totals.reasons, known = Object.values(r).reduce((a, b) => a + b, 0);
    const items = Object.entries(r).sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `<span class="chip" title="${REASON_LABEL[k]}">${icon(k)}${REASON_LABEL[k]}<b>${n}</b></span>`);
    const none = D.totals.trips - known;
    if (none) items.push(`<span class="chip muted">Причину не вказано<b>${none}</b></span>`);
    $('reasons').innerHTML = `<h2>Причини затримок</h2><div class="chips">${items.join('')}</div>`;
  }
  // calendar over the whole monitoring period; a day may hold several trips
  function renderTrips() {
    const P = window.PERIOD || D.period;
    const byDay = {};
    D.trips.forEach((t, i) => { if (hasStops(t)) (byDay[t.date] = byDay[t.date] || []).push(i); }); // trips without stations are not shown
    const toD = iso => new Date(iso + 'T12:00:00Z');
    const wd = d => (d.getUTCDay() + 6) % 7; // Monday = 0
    const start = toD(P[0]); start.setUTCDate(start.getUTCDate() - wd(start));
    const end = toD(P[1]); end.setUTCDate(end.getUTCDate() + 6 - wd(end));
    let html = '<div class="cal-h">' + ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'].map(x => `<span>${x}</span>`).join('') + '</div><div class="cal">';
    for (const d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10), day = d.getUTCDate(), inP = iso >= P[0] && iso <= P[1];
      const mon = day === 1 || iso === P[0] ? `<span class="cm">${MONTHS[d.getUTCMonth()]}</span>` : '';
      const ids = byDay[iso];
      if (ids) {
        const ts = ids.map(i => D.trips[i]);
        const worst = Math.max(...ts.map(t => t.delay));
        const reason = (ts.find(t => t.reason) || {}).reason;
        const title = ts.map(t => `${fmtDur(t.delay)} — ${t.reasonText || 'причину не вказано'}${t.fc >= .3 ? ' (прогноз)' : ''}`).join('\n');
        html += `<button class="day has" data-date="${iso}" style="--c:${colDelay(worst)}" title="${esc(title)}">${mon}
          <span class="dn">${day}</span><span class="dv">${fmtShort(worst)}</span>
          <span class="dm">${icon(reason)}${ts.some(t => t.fc >= .3) ? '<i class="fcdot" title="прогноз"></i>' : ''}${ids.length > 1 ? `<b>×${ids.length}</b>` : ''}</span></button>`;
      } else {
        html += `<span class="day${inP ? ' none' : ' out'}">${mon}<span class="dn">${day}</span></span>`;
      }
    }
    html += `</div><p class="cal-key"><span><i class="sw" style="background:${colDelay(10)}"></i>до 30 хв</span><span><i class="sw" style="background:${colDelay(90)}"></i>1–2 год</span><span><i class="sw" style="background:${colDelay(240)}"></i>3+ год</span><span><i class="fcdot"></i>прогноз</span><span class="nt">порожньо — рейсу не було в даних</span></p>`;
    $('trips').innerHTML = html;
    $('trips').onclick = ev => {
      const b = ev.target.closest('.day.has'); if (!b) return;
      const ids = byDay[b.dataset.date], at = ids.indexOf(tripIdx);
      setMode('trip', mode === 'trip' && at >= 0 ? ids[(at + 1) % ids.length] : ids[0]);
    };
  }
  function setMode(m, i) {
    if (m === 'trip' && i !== tripIdx) nextModel(); // a new trip gets a new train
    mode = m; tripIdx = m === 'trip' ? i : tripIdx;
    $('modeAvg').setAttribute('aria-selected', m === 'avg');
    $('modeTrip').setAttribute('aria-selected', m === 'trip');
    $('trips').hidden = m !== 'trip'; $('tripNote').hidden = m !== 'trip';
    const onDate = tripIdx >= 0 ? D.trips[tripIdx].date : null;
    for (const b of $('trips').querySelectorAll('.day.has')) b.classList.toggle('on', m === 'trip' && b.dataset.date === onDate);
    if (m === 'trip') {
      const t = D.trips[tripIdx];
      const bits = [`<b>${fmtDate(t.date)}</b>: прибув із запізненням ${fmtDur(t.delay)}, найбільше в дорозі — ${fmtDur(t.max)}.`];
      bits.push(t.reason ? `${icon(t.reason)} ${esc(t.reasonText || REASON_LABEL[t.reason])}.` : 'Причину не вказано.');
      if (t.fc > 0) bits.push(`<span class="fc">прогноз</span> на ${Math.round(t.fc * 100)}% станцій.`);
      if (!t.clean) bits.push('Рейс не входить у середні значення (сумнівні дані).');
      const w = t.reason !== 'uav' && worth(t.delay);
      if (w) bits.push(`<span class="worth">Це приблизно ${w}.</span>`);
      $('tripNote').innerHTML = bits.join(' ');
    }
    $('colDelay').textContent = m === 'avg' && tripsWithData() > 1 ? 'Сер. затримка' : 'Затримка';
    if (sel >= 0 && !shown().includes(sel)) { sel = -1; map && map.closePopup(); closeSheet(); }
    refresh();
    if (sel >= 0) openCard(sel);
  }

  // values for the current mode, aligned to D.stations
  function values() {
    if (mode === 'avg') return D.stations.map(s => ({ v: s.mean, d: s.delta, fc: s.fc > .5 }));
    const t = D.trips[tripIdx]; let prev = null;
    return D.stations.map((s, i) => {
      const v = t.d[i], d = v != null && prev != null ? v - prev : null;
      if (v != null) prev = v;
      return { v, d, fc: t.f[i] === 'f' };
    });
  }

  // An irregular station (unscheduled stop, detour, rarely monitored point) is marked "rare" in the data.
  const isRare = i => !!D.stations[i].rare;
  // the average view shows the regular route only; a trip shows exactly the stations it had
  const shown = () => D.stations.map((s, i) => i).filter(i => mode === 'avg' ? !isRare(i) : D.trips[tripIdx].d[i] != null);
  const hasStops = t => t.d.some(v => v != null);
  const tripsWithData = () => D.trips.filter(hasStops).length;

  function renderStations(vals) {
    if (!D.stations.length) {
      $('stations').innerHTML = '<li class="nodata">Для цього напрямку немає даних по станціях, є лише підсумки рейсів.</li>';
      return;
    }
    const idx = shown();
    if (!idx.length) {
      $('stations').innerHTML = '<li class="nodata">У цьому рейсі немає даних по станціях.</li>';
      return;
    }
    $('stations').innerHTML = idx.map((i, n) => {
      const s = D.stations[i], x = vals[i], nx = n + 1 < idx.length ? vals[idx[n + 1]] : null;
      const rare = mode === 'trip' && isRare(i);
      const dCls = x.d == null ? '' : x.d >= 5 ? 'up' : x.d <= -5 ? 'down' : '';
      return `<li data-i="${i}" class="${i === sel ? 'sel' : ''}${n === 0 || n === idx.length - 1 ? ' term' : ''}${s.ll ? '' : ' nocoord'}${rare ? ' rare' : ''}"
          style="--dot:${colDelay(x.v)};--seg:${nx ? colDelta(nx.d) : 'transparent'}">
        <span class="dot"></span>
        <span class="nm">${esc(s.name)}${rare ? `<small>поза розкладом</small>` : ''}${s.ll ? '' : `<small class="nc" title="${s.llBad ? 'Координати з файлу належать іншій станції з такою самою назвою, тому на карті її немає' : 'Координат станції немає'}">${s.llBad ? 'не на карті' : 'без координат'}</small>`}</span>
        <span class="sch">${esc(s.sched || '')}</span>
        <span class="dl${x.fc ? ' isfc' : ''}" ${x.fc ? 'title="Прогноз"' : ''}>${fmtShort(x.v)}</span>
        <span class="dt ${dCls}">${n === 0 ? '' : fmtDelta(x.d)}</span>
      </li>`;
    }).join('');
  }
  $('stations').addEventListener('click', ev => { const li = ev.target.closest('li[data-i]'); if (li) selectStation(+li.dataset.i); });

  // ---------- map ----------
  let map, segs = [], marks = [], trainMarker, pts = [], ptOf = [], cum = [], curPos = 0, anim = 0, facing = 1;

  function hav(a, b) {
    const R = 6371, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function buildMap() {
    map = L.map('map', { zoomControl: false, attributionControl: true, maxZoom: 13 });
    if (!isPhone()) L.control.zoom({ position: 'bottomright' }).addTo(map);
    drawBasemap(map);

    const withLL = D.stations.map((s, i) => i).filter(i => D.stations[i].ll);
    if (!withLL.length) { map.setView([49, 31], 6); return; }
    // circle area grows with the total delay of all trips through the station
    const maxSum = Math.max(1, ...withLL.filter(i => !isRare(i)).map(stationSumH));
    withLL.forEach(i => {
      const r = isRare(i) ? 4 : 3 + 13 * Math.sqrt(stationSumH(i) / maxSum);
      const m = L.circleMarker(D.stations[i].ll, { radius: r, baseRadius: r, weight: 1.5, color: '#05080f', fillOpacity: .92,
        interactive: !noHover, bubblingMouseEvents: false });
      if (!noHover) m.bindTooltip(esc(D.stations[i].name), { direction: 'top', offset: [0, -6], className: 'st-tip' });
      m.on('click', () => selectStation(i));
      marks[i] = m;
    });
    // keep the view inside the drawn area: no empty black fields around it
    const area = L.latLngBounds([[42.5, 12], [56.5, 42.5]]);
    map.setMaxBounds(area); map.options.maxBoundsViscosity = 1;
    const setMinZoom = () => map.setMinZoom(Math.max(4, map.getBoundsZoom(area, true)));
    setMinZoom(); addEventListener('resize', setMinZoom);
    showWholeRoute(false);
    // on a phone the whole route is too small to read: start on the first few stations instead
    if (isPhone()) showStations(shown().filter(i => D.stations[i].ll).slice(0, 5), false);
    addRouteButton();
    if (isPhone()) addMapHandle();
    trainMarker = L.marker(D.stations[withLL[0]].ll, { icon: trainIcon(), interactive: true, keyboard: false, zIndexOffset: 1000, bubblingMouseEvents: false }).addTo(map);
    trainMarker.on('dblclick', ev => { L.DomEvent.stop(ev); toot(); });
    map.on('click', pickStation);
    addSoundToggle();
  }

  // the line follows the stations of the current view; on average, rare stops stay off the line
  function buildPath(vals) {
    segs.forEach(({ glow, line }) => { glow.remove(); line.remove(); });
    segs = [];
    const idx = shown();
    const onLine = idx.filter(i => D.stations[i].ll);
    const here = trainMarker ? trainMarker.getLatLng() : null;
    pts = onLine.map(i => ({ ll: D.stations[i].ll, i }));
    cum = pts.map((p, k) => k ? hav(pts[k - 1].ll, p.ll) : 0);
    for (let k = 1; k < cum.length; k++) cum[k] += cum[k - 1];
    // station index -> point on the line: itself, or the nearest earlier point
    ptOf = []; let lastK = 0;
    D.stations.forEach((s, i) => { const k = pts.findIndex(p => p.i === i); if (k >= 0) lastK = k; ptOf[i] = lastK; });
    for (let k = 1; k < pts.length; k++) {
      const ll = [pts[k - 1].ll, pts[k].ll], c = colDelta(vals[pts[k].i].d);
      const glow = L.polyline(ll, { weight: 10, opacity: .16, color: c, interactive: false, lineCap: 'round' }).addTo(map);
      const line = L.polyline(ll, { weight: 3.5, opacity: .95, color: c, lineCap: 'round', interactive: !noHover, bubblingMouseEvents: false }).addTo(map);
      line.on('click', () => selectStation(pts[k].i));
      segs.push({ glow, line });
    }
    // markers: show only this view's stations, rare stops hollow
    const set = new Set(idx), first = idx[0], last = idx[idx.length - 1];
    marks.forEach((m, i) => {
      if (!m) return;
      if (!set.has(i)) { m.remove(); return; }
      m.setStyle({ fillColor: colDelay(vals[i].v) });
      if (mode === 'trip') m.setRadius(isRare(i) ? 4 : m.options.baseRadius); else m.setRadius(m.options.baseRadius);
      m.addTo(map);
      if (!noHover) m.unbindTooltip().bindTooltip(esc(D.stations[i].name) + (mode === 'trip' && isRare(i) ? ' · поза розкладом' : ''),
        { direction: 'top', offset: [0, -6], className: 'st-tip' });
    });
    // station names on the map: the terminals on average, every station of the trip (space permitting)
    stLabels.forEach(x => x.marker.remove()); stLabels = [];
    idx.filter(i => D.stations[i].ll && (mode === 'trip' || i === first || i === last)).forEach(i => {
      const r = marks[i].getRadius(), term = i === first || i === last;
      const marker = L.marker(D.stations[i].ll, { pane: 'stlabels', interactive: true, bubblingMouseEvents: false, keyboard: false, icon: L.divIcon({
        className: 'st-label' + (term ? ' term' : ''), html: `<span>${esc(D.stations[i].name)}</span>`,
        iconSize: [0, 0], iconAnchor: [-(r + 5), 8] }) }).addTo(map);
      marker.on('click', () => selectStation(i));
      stLabels.push({ marker, i, term });
    });
    declutter();
    // keep the train where it stands: snap it to the nearest point of the new line
    if (pts.length && here) {
      let best = 0, bd = Infinity;
      pts.forEach((p, k) => { const d = hav([here.lat, here.lng], p.ll); if (d < bd) { bd = d; best = k; } });
      curPos = cum[best]; trainMarker.setLatLng(pts[best].ll);
      if (pts.length > 1) { const a = pts[Math.max(0, best - 1)].ll, b = pts[Math.min(pts.length - 1, Math.max(1, best))].ll; setFacing(b[1] >= a[1] ? 1 : -1); }
    }
  }

  // own dark basemap (Ukraine, oblasts, neighbours, cities) from data/basemap.js; nothing is loaded from outside
  function drawBasemap(map) {
    const B = window.BASEMAP;
    if (!B) return; // no basemap file: the route is drawn on the plain dark background
    map.attributionControl.addAttribution(esc(B.attribution));
    map.createPane('base').style.zIndex = 200;      // under the route (overlayPane, 400)
    map.createPane('cities').style.zIndex = 350;
    map.createPane('stlabels').style.zIndex = 450;   // above the route, below the train (markerPane, 600)
    const base = { pane: 'base', interactive: false };
    L.geoJSON(B.countries, { ...base, style: { color: '#22324d', weight: .8, fillColor: '#0a1120', fillOpacity: 1 } }).addTo(map);
    L.geoJSON(B.ukraine, { ...base, style: { stroke: false, fillColor: '#111d33', fillOpacity: 1 } }).addTo(map);
    L.geoJSON(B.oblasts, { ...base, style: { color: '#2b3f62', weight: .8, dashArray: '3 4', fill: false } }).addTo(map);
    // the sea mask trims the oblast lines to the real coastline, then Ukraine's outline goes on top
    L.geoJSON(B.sea, { ...base, style: { stroke: false, fillColor: '#060a13', fillOpacity: 1, fillRule: 'evenodd' } }).addTo(map);
    L.geoJSON(B.ukraine, { ...base, style: { color: '#4f6f9f', weight: 1.4, fill: false } }).addTo(map);
    // big cities and oblast centres always; towns only when zoomed in (tier 3 from zoom 9, tier 4 from 10)
    const MIN_Z = { 1: 0, 2: 0, 3: 9, 4: 10 };
    B.cities.forEach(c => cityMarks.push({ tier: c.tier, minZ: MIN_Z[c.tier], marker: L.marker(c.ll, {
      pane: 'cities', interactive: false, keyboard: false, icon: L.divIcon({
        className: 'city t' + c.tier + (c.tier === 1 ? ' big' : ''), html: `<i></i><span>${esc(c.name)}</span>`, iconSize: [0, 0] }) }).addTo(map) }));
    map.on('zoomend moveend', declutter);
    if (document.fonts) document.fonts.ready.then(declutter);
  }

  // Hide labels that would overlap: station names first (terminals and the selected one always), then cities by tier.
  // Station circles count as obstacles, so city names never cover the route.
  let cityMarks = [], stLabels = [];
  function declutter() {
    if (!map) return;
    const z = map.getZoom(), box = map.getContainer().getBoundingClientRect(), taken = [];
    const hit = r => taken.some(t => r.l < t.r && r.r > t.l && r.t < t.b && r.b > t.t);
    marks.forEach(m => {
      if (!m || !map.hasLayer(m)) return;
      const p = map.latLngToContainerPoint(m.getLatLng()), r = m.getRadius() + 2;
      taken.push({ l: p.x - r, r: p.x + r, t: p.y - r, b: p.y + r });
    });
    const items = [
      ...stLabels.map(x => ({ m: x.marker, force: x.term || x.i === sel, pr: x.term || x.i === sel ? 0 : 1 })),
      ...cityMarks.map(x => ({ m: x.marker, pr: 1 + x.tier, minZ: x.minZ })),
    ].sort((a, b) => a.pr - b.pr);
    for (const it of items) {
      const el = it.m.getElement(); if (!el) continue;
      if (it.minZ && z < it.minZ) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = 'visible';
      const q = el.querySelector('span').getBoundingClientRect();
      const r = { l: q.left - box.left - 3, r: q.right - box.left + 3, t: q.top - box.top - 2, b: q.bottom - box.top + 2 };
      if (!it.force && hit(r)) { el.style.visibility = 'hidden'; continue; }
      taken.push(r);
    }
  }

  function toot() {
    NK.horn(modelKey);
    const w = trainMarker.getElement() && trainMarker.getElement().querySelector('.tm-wrap'); if (!w) return;
    w.classList.remove('toot'); void w.offsetWidth; w.classList.add('toot');
    setTimeout(() => w.classList.remove('toot'), 1600);
  }
  function addSoundToggle() {
    const Ctl = L.Control.extend({ options: { position: 'bottomleft' }, onAdd() {
      const b = L.DomUtil.create('button', 'sound-btn');
      const draw = () => {
        const on = NK.soundOn();
        b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10l-4-3H2z" fill="currentColor"/>${on ? '<path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.6a6 6 0 0 1 0 8.8" fill="none" stroke="currentColor" stroke-width="1.3"/>' : '<path d="M11 6l4 4M15 6l-4 4" stroke="currentColor" stroke-width="1.3"/>'}</svg><span>${on ? 'Звук увімк.' : 'Звук вимк.'}</span>`;
        b.title = 'Звук гудка. Двічі клацніть на потяг, щоб посигналити.';
        b.setAttribute('aria-pressed', on);
      };
      draw();
      L.DomEvent.on(b, 'click', ev => { L.DomEvent.stop(ev); NK.setSound(!NK.soundOn()); draw(); if (NK.soundOn()) toot(); });
      return b;
    } });
    new Ctl().addTo(map);
  }

  // ---------- phones: a handle under the map to make it taller or shorter ----------
  // Drag it, or tap it to switch between the default height and an almost full-screen map.
  function addMapHandle() {
    const wrap = document.querySelector('.mapwrap');
    const h = document.createElement('button');
    h.className = 'map-handle'; h.type = 'button';
    h.setAttribute('aria-label', 'Змінити висоту карти');
    h.innerHTML = '<i></i><span>Тягніть, щоб змінити висоту карти</span>';
    wrap.append(h);
    const bar = () => document.querySelector('.bar').offsetHeight;
    const MIN = 220, max = () => innerHeight - bar() - 70, def = () => Math.round((innerHeight - bar()) * 0.68);
    const setH = px => {
      wrap.style.height = Math.max(MIN, Math.min(max(), px)) + 'px';
      map.invalidateSize({ pan: false });
    };
    let startY = 0, startH = 0, moved = false;
    h.addEventListener('pointerdown', ev => {
      startY = ev.clientY; startH = wrap.offsetHeight; moved = false;
      h.setPointerCapture(ev.pointerId); h.classList.add('drag');
    });
    h.addEventListener('pointermove', ev => {
      if (!h.hasPointerCapture(ev.pointerId)) return;
      if (Math.abs(ev.clientY - startY) > 4) moved = true;
      if (moved) setH(startH + ev.clientY - startY);
    });
    h.addEventListener('pointerup', ev => {
      h.releasePointerCapture(ev.pointerId); h.classList.remove('drag');
      if (!moved) setH(wrap.offsetHeight < max() - 10 ? max() : def()); // a tap toggles tall / default
    });
    setH(def());
    addEventListener('resize', () => setH(wrap.offsetHeight));
  }

  // ---------- tapping the map ----------
  // A finger is ~40 px wide and the circles are 6–30 px, so a tap is matched to the nearest station within reach
  // (30 px from its edge on touch, 12 px with a mouse). Where two or more stations are about as close (Lviv, Kyiv),
  // the map first zooms in on the spot instead of guessing.
  function pickStation(ev) {
    const reach = noHover ? 30 : 12, p = map.latLngToContainerPoint(ev.latlng);
    const near = shown().filter(i => marks[i] && map.hasLayer(marks[i]))
      .map(i => ({ i, d: Math.max(0, p.distanceTo(map.latLngToContainerPoint(marks[i].getLatLng())) - marks[i].getRadius()) }))
      .filter(c => c.d <= reach).sort((a, b) => a.d - b.d);
    if (!near.length) return;
    const ambiguous = near.length > 1 && near[1].d - near[0].d < 10;
    if (ambiguous && map.getZoom() < map.getMaxZoom() - 1) {
      map.setView(ev.latlng, Math.min(map.getZoom() + 2, map.getMaxZoom()), { animate: !reduced });
      return;
    }
    selectStation(near[0].i);
  }

  // ---------- what part of the route the map shows ----------
  function showWholeRoute(animate = true) {
    const ll = shown().filter(i => D.stations[i].ll).map(i => D.stations[i].ll);
    const all = ll.length ? ll : D.stations.filter(s => s.ll).map(s => s.ll);
    if (!all.length) return;
    const pad = isPhone() ? [20, 20] : [40, 40];
    map.fitBounds(L.latLngBounds(all), { paddingTopLeft: pad, paddingBottomRight: [pad[0], isPhone() ? 30 : 70], maxZoom: 10, animate });
  }
  function showStations(idx, animate = true) {
    const ll = idx.map(i => D.stations[i].ll).filter(Boolean);
    if (!ll.length) return;
    if (ll.length === 1) { map.setView(ll[0], Math.max(map.getZoom(), 9), { animate }); return; }
    map.fitBounds(L.latLngBounds(ll), { paddingTopLeft: [36, 36], paddingBottomRight: [36, 36 + sheetOverlap()], maxZoom: 10, animate });
  }
  // how much of the map the station card covers on a phone (0 when it is closed)
  function sheetOverlap() {
    const sh = $('sheet'); if (!sh || !sh.classList.contains('open')) return 0;
    const mapBottom = $('map').getBoundingClientRect().bottom;
    return Math.max(0, Math.round(mapBottom - (innerHeight - sh.offsetHeight)));
  }
  // a selected station with its neighbours on the route (the part of the route worth seeing on a phone)
  function neighbours(i) {
    const idx = shown().filter(k => D.stations[k].ll), at = idx.indexOf(i);
    if (at < 0) return [i];
    return idx.slice(Math.max(0, at - 1), at + 2);
  }
  function addRouteButton() {
    const Ctl = L.Control.extend({ options: { position: 'topright' }, onAdd() {
      const b = L.DomUtil.create('button', 'route-btn');
      b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg><span>Весь маршрут</span>';
      b.title = 'Показати весь маршрут';
      L.DomEvent.on(b, 'click', ev => { L.DomEvent.stop(ev); showWholeRoute(); });
      return b;
    } });
    new Ctl().addTo(map);
  }

  function stationSumH(i) { const s = D.stations[i]; return s.mean != null ? s.mean * s.n / 60 : 0; }

  function trainIcon() {
    return L.divIcon({
      className: 'train-marker',
      html: `<div class="tm-wrap ${modelKey}${facing < 0 ? ' flip' : ''}" title="Двічі клацніть, щоб посигналити"><div class="tm-shadow"></div>${TRAIN_MODELS[modelKey].svg}<i class="fx a"></i><i class="fx b"></i><i class="fx c"></i></div>`,
      iconSize: [105, 21], iconAnchor: [42, 19],
    });
  }
  function setFacing(f) {
    if (f === facing) return; facing = f;
    const el = trainMarker && trainMarker.getElement();
    if (el) el.querySelector('.tm-wrap').classList.toggle('flip', f < 0);
  }

  function posToLatLng(pos) { // pos in km along the route
    let k = 1; while (k < cum.length - 1 && cum[k] < pos) k++;
    if (cum.length < 2) return { ll: pts[0].ll, dir: 1 };
    const a = pts[k - 1].ll, b = pts[k].ll, seg = cum[k] - cum[k - 1] || 1;
    const t = Math.max(0, Math.min(1, (pos - cum[k - 1]) / seg));
    return { ll: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: b[1] >= a[1] ? 1 : -1 };
  }

  function moveTrainTo(pk, done) {
    cancelAnimationFrame(anim);
    const from = curPos, to = cum[pk] ?? 0, dist = Math.abs(to - from);
    const dur = reduced ? 0 : Math.min(4200, 500 + dist * 4.2);
    const t0 = performance.now(), sgn = Math.sign(to - from) || 1;
    const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    (function step(now) {
      const p = dur ? Math.min(1, (now - t0) / dur) : 1;
      curPos = from + (to - from) * ease(p);
      const { ll, dir } = posToLatLng(curPos + (sgn > 0 ? 0.001 : -0.001));
      trainMarker.setLatLng(ll);
      setFacing(dir * sgn);
      if (p < 1) anim = requestAnimationFrame(step); else done && done();
    })(t0);
  }

  function selectStation(i) {
    sel = i;
    for (const li of $('stations').children) li.classList.toggle('sel', +li.dataset.i === i);
    const li = $('stations').querySelector(`[data-i="${i}"]`); if (li) li.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    map.closePopup();
    if (!pts.length) return;
    const pk = ptOf[i];
    const target = D.stations[i].ll || pts[pk].ll;
    openCard(i);        // the card opens at once, the train is still on its way
    if (isPhone()) showStations(D.stations[i].ll ? neighbours(i) : [pk >= 0 ? pts[pk].i : i], !reduced);
    else if (!map.getBounds().pad(-0.1).contains(target)) map.panTo(target, { animate: !reduced });
    declutter();
    moveTrainTo(pk);
  }

  function openCard(i) {
    const s = D.stations[i], x = values()[i];
    const pk = ptOf[i]; if (!pts.length) return;
    const at = s.ll || pts[pk].ll;
    let body, scope;
    const sumH = stationSumH(i).toLocaleString('uk-UA', { maximumFractionDigits: 1 });
    if (mode === 'avg') {
      scope = s.n === 1 ? 'Дані одного рейсу — середнього немає' : `Усі рейси за період · ${s.n} ${tripsWord(s.n)}`;
      body = s.n === 1 ? `
        <div class="row"><span>Затримка</span><b style="color:${colDelay(s.mean)}">${fmtDur(s.mean)}</b></div>
        ${i && s.delta != null ? `<div class="row"><span>Набрав на ділянці</span><b>${fmtDelta(s.delta)} хв</b></div>` : ''}` : `
        <div class="row"><span>Середня затримка</span><b style="color:${colDelay(s.mean)}">${fmtDur(s.mean)}</b></div>
        <div class="row"><span>Медіана</span><b>${fmtDur(s.median)}</b></div>
        <div class="row"><span>Найбільша</span><b>${fmtDur(s.max)}</b></div>
        <div class="row"><span>Сумарно через станцію</span><b>${sumH} год</b></div>
        ${i ? `<div class="row"><span>Набирає на ділянці</span><b>${fmtDelta(s.delta)} хв</b></div>` : ''}
        ${s.fc ? `<p class="src">з них прогноз — ${Math.round(s.fc * 100)}% значень</p>` : ''}`;
    } else {
      const t = D.trips[tripIdx];
      scope = `Рейс ${fmtDate(t.date)}${isRare(i) ? ' · зупинка поза розкладом' : ''}`;
      body = `
        <div class="row"><span>Затримка цього рейсу</span><b style="color:${colDelay(x.v)}">${fmtDur(x.v)}${x.fc ? ' <span class="fc">прогноз</span>' : ''}</b></div>
        ${i ? `<div class="row"><span>Набрав на ділянці</span><b>${x.d != null ? fmtDelta(x.d) + ' хв' : '—'}</b></div>` : ''}
        ${isRare(i) ? `<p class="src">Ця станція була лише в ${inTrips(s.k)}, тому в середні значення вона не входить.</p>` : `<h4>Для порівняння, усі рейси</h4>
        <div class="row"><span>Середня затримка</span><b>${fmtDur(s.mean)}</b></div>
        ${i ? `<div class="row"><span>Зазвичай набирає на ділянці</span><b>${fmtDelta(s.delta)} хв</b></div>` : ''}`}`;
    }
    const note = s.ll ? '' : `<p class="src">${s.llBad ? 'Координати у файлі належать іншій станції з такою самою назвою, тому на карті її немає.' : 'Координат станції немає.'} Потяг стоїть на найближчій попередній.</p>`;
    const r = marks[i] ? marks[i].getRadius() : 6;
    const dl = mode === 'avg' ? s.mean : x.v, late = dl != null && dl >= 5;
    const actual = s.sched && dl != null ? addMinutes(s.sched, dl) : '--:--';
    const actualLabel = mode === 'avg' && s.n !== 1 ? 'В середньому' : x.fc ? 'Прогноз' : 'Фактично';
    const board = `<div class="board">
        <div class="bname">${esc(s.name)}</div>
        <div class="brow"><span>${esc(D.num)} · розклад</span><div class="flaps" data-text="${esc(s.sched || '--:--')}"></div></div>
        <div class="brow"><span>${actualLabel}</span><div class="flaps${late ? ' late' : ''}" data-text="${esc(actual)}"></div></div>
        <div class="brow"><span>Затримка</span><div class="flaps${late ? ' late' : ''}" data-text="${esc(dl == null ? '--' : fmtBoardDelay(dl))}"></div></div>
      </div>`;
    const content = `<p class="scope">${esc(scope)}</p>${board}${body}${note}`;
    if (isPhone()) { openSheet(i, content); return; }
    const pop = L.popup({ className: 'st-pop', closeButton: true, offset: [0, -r - 4], autoPanPadding: [30, 30], maxWidth: 320 })
      .setLatLng(at)
      .setContent(content)
      .openOn(map);
    flipBoard(pop.getElement());
  }

  // phones: the card slides up from the bottom, with buttons to step to the previous / next station
  function openSheet(i, content) {
    let sh = $('sheet');
    if (!sh) {
      sh = document.createElement('section');
      sh.id = 'sheet'; sh.className = 'sheet st-pop'; sh.setAttribute('aria-live', 'polite');
      document.body.append(sh);
      sh.addEventListener('click', ev => {
        const b = ev.target.closest('button[data-go]'); if (!b) return;
        if (b.dataset.go === 'close') closeSheet(); else selectStation(+b.dataset.go);
      });
    }
    const idx = shown(), at = idx.indexOf(i), prev = idx[at - 1], next = idx[at + 1];
    const nav = (k, dir) => k == null ? `<button class="nav" disabled>${dir < 0 ? '‹' : '›'}</button>`
      : `<button class="nav" data-go="${k}" title="${esc(D.stations[k].name)}">${dir < 0 ? '‹ ' + esc(D.stations[k].name) : esc(D.stations[k].name) + ' ›'}</button>`;
    sh.innerHTML = `<div class="sheet-bar">${nav(prev, -1)}${nav(next, 1)}<button class="close" data-go="close" aria-label="Закрити">×</button></div>${content}`;
    sh.classList.add('open'); document.body.classList.add('sheet-open');
    flipBoard(sh);
  }
  function closeSheet() {
    const sh = $('sheet'); if (sh) sh.classList.remove('open');
    document.body.classList.remove('sheet-open');
  }

  // +0:43 / +1:58 / −0:04: always h:mm, so the tiles line up
  const fmtBoardDelay = v => { const m = Math.round(Math.abs(v)); return `${v < 0 ? '−' : '+'}${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
  const addMinutes = (hhmm, min) => {
    const [h, m] = hhmm.split(':').map(Number), t = ((h * 60 + m + Math.round(min)) % 1440 + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  };
  // split-flap: every tile runs through a few random characters before settling
  function flipBoard(root) {
    if (!root) return;
    const CH = '0123456789';
    root.querySelectorAll('.flaps').forEach(el => {
      const text = el.dataset.text;
      el.innerHTML = [...text].map(c => `<b class="${c === ' ' ? 'sp' : ''}">${c === ' ' ? '&nbsp;' : ''}</b>`).join('');
      [...el.children].forEach((tile, k) => {
        const c = text[k]; if (c === ' ') return;
        if (reduced) { tile.textContent = c; return; }
        let n = 4 + Math.floor(k * 0.8) + Math.floor(Math.random() * 3);
        const tick = () => {
          tile.classList.remove('flip'); void tile.offsetWidth; tile.classList.add('flip');
          tile.textContent = n-- > 0 && /\d/.test(c) ? CH[Math.floor(Math.random() * CH.length)] : c; if (!/\d/.test(c)) n = -1;
          if (n >= 0) setTimeout(tick, 55);
        };
        setTimeout(tick, k * 18);
      });
    });
  }

  function refresh() {
    const vals = values();
    renderStations(vals);
    if (map && marks.length) buildPath(vals);
  }

  // ---------- legend ----------
  function renderLegend() {
    $('legend').innerHTML = `<span class="lg-t">Набирає на ділянці</span>
      <span class="lg-bar"></span>
      <span class="lg-s"><span>0</span><span>8 хв</span><span>40+ хв</span></span>
      <span class="lg-t lg-size"><i></i><i></i><i></i>розмір кола — сумарна затримка через станцію</span>`;
    const b = document.createElement('button');
    b.className = 'lg-btn'; b.type = 'button'; b.textContent = 'Легенда'; b.setAttribute('aria-expanded', 'false');
    b.onclick = () => { const open = $('legend').classList.toggle('open'); b.setAttribute('aria-expanded', open); };
    $('legend').after(b);
    $('legend').onclick = () => { $('legend').classList.remove('open'); b.setAttribute('aria-expanded', 'false'); };
  }

  // ---------- switcher ----------
  function setupSwitcher() {
    const btn = $('switchBtn'), menu = $('switchMenu');
    const item = e => `<a href="${trainUrl(e)}"><span class="num">${esc(e.num)}</span><span>${esc(e.from)} → ${esc(e.to)}</span><small>${e.trips}</small></a>`;
    function build() {
      const sec = [];
      const same = IDX.filter(e => e.num === D.num && e.id !== D.id);
      if (same.length) sec.push(['Цей потяг, інший напрямок', same]);
      if (sel >= 0) {
        const name = D.stations[sel].name;
        const via = IDX.filter(e => e.id !== D.id && e.stations.includes(name)).sort((a, b) => b.trips - a.trips).slice(0, 10);
        if (via.length) sec.push([`Також через ${name}`, via]);
      }
      const recent = recentIds().filter(x => x !== D.id)
        .map(x => IDX.find(e => e.id === x)).filter(Boolean);
      if (recent.length) sec.push(['Нещодавно переглянуті', recent]);
      if (sel < 0) {
        const name = D.from;
        const via = IDX.filter(e => e.id !== D.id && e.num !== D.num && e.stations.includes(name)).sort((a, b) => b.trips - a.trips).slice(0, 8);
        if (via.length) sec.push([`Також через ${name}`, via]);
      }
      menu.style.setProperty('--numlen', Math.max(3, ...sec.flatMap(([, l]) => l.map(e => e.num.length))));
      menu.innerHTML = sec.length ? sec.map(([t, l]) => `<h4>${esc(t)}</h4>${l.map(item).join('')}`).join('')
        : '<p class="empty">Скористайтеся пошуком праворуч.</p>';
    }
    const toggle = open => { menu.hidden = !open; btn.setAttribute('aria-expanded', open); if (open) build(); };
    btn.onclick = () => toggle(menu.hidden);
    document.addEventListener('pointerdown', ev => { if (!$('switch').contains(ev.target)) toggle(false); });
    document.addEventListener('keydown', ev => { if (ev.key === 'Escape') toggle(false); });
  }
})();
