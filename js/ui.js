/* ui.js — pantalla, paneles y acciones del jugador. No contiene reglas del juego. */
(function (w) {
  const C = w.Castillo, D = C.DATA, M = C.Money, Uid = C.Uid, Sys = C.Sys;
  const $ = q => document.querySelector(q);
  const esc = v => String(v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const TABS = {
    inv: 'Inventario',
    esc: 'Escuela',
    fin: 'Finanzas',
    rel: 'Relaciones',
    buzon: 'Buzón',
    hech: 'Hechizos',
    prop: 'Propiedades',
    diario: 'Diario'
  };
  const CONSUMABLES = { chocolate: '+8⚡' };
  let S = null, tab = 'inv', txFilter = 'all', ticks = 0;

  const isUnique = itemId => Boolean((Uid && typeof Uid.isUnique === 'function' && Uid.isUnique(itemId)) || (D.items[itemId] && D.items[itemId].unique));
  const restGainFor = loc => (loc === 'dormitorio' ? 15 : (loc === 'sala_comun' ? 12 : 10));
  const fmtHour = h => `${String(h).padStart(2, '0')}:00`;
  const moneySpan = k => `<span title="${esc(M.fmtLong(k))}">${esc(M.fmt(k))}</span>`;

  function fmtMins(mins) {
    const m = Math.max(0, Math.round(mins || 0));
    const d = Math.floor(m / 1440);
    const h = Math.floor((m % 1440) / 60);
    const r = m % 60;
    const parts = [];
    if (d) parts.push(`${d} d`);
    if (h) parts.push(`${h} h`);
    if (r || !parts.length) parts.push(`${r} min`);
    return parts.join(' ');
  }

  function accountLabel(acc) {
    if (acc === 'personal') return 'Personal (efectivo)';
    if (S && S.vault && S.vault.account === acc && S.vault.name) return S.vault.name;
    if (acc === 'boveda_familiar') return 'Bóveda familiar';
    return acc;
  }

  function txTypeLabel(type) {
    const meta = D.transactionTypes && D.transactionTypes[type];
    return (meta && meta.label) || type;
  }

  function setBtnActive(btn, active) {
    if (!btn) return;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.style.borderColor = active ? 'var(--gold)' : '';
    btn.style.color = active ? 'var(--gold)' : '';
  }

  function renderControls() {
    if (!S) return;
    setBtnActive($('[data-act="pause"]'), Boolean(S.paused));
    document.querySelectorAll('[data-act="speed"]').forEach(btn => {
      setBtnActive(btn, !S.paused && Number(btn.dataset.id) === S.speed);
    });
  }

  function start(s) {
    S = s;
    const n = Sys.catchUp(S);
    if (n >= 10) C.note(S, `Mientras no estabas pasaron ${fmtMins(n)} en el castillo.`);
    $('#start').hidden = true;
    $('#game').hidden = false;
    render(true);
  }

  function startNew() {
    const name = ($('#in-name').value || '').trim().slice(0, 24) || 'Estudiante';
    const s = C.newGame(name, $('#in-house').value);
    C.note(s, `Bienvenido a El Castillo, ${name}.`);
    C.Store.save(s);
    start(s);
  }

  function renderTop(i) {
    const en = Sys.energyStatus(S);
    const enTag = en.exhausted ? ' · agotado' : (en.tired ? ' · cansado' : '');
    const curCls = Sys.currentClass(i);
    const sc = Sys.schoolStatus(S);
    const bal = S.ledger.bal('personal');
    $('#top').innerHTML = `
      <b>${esc(S.p.name)}</b><span>${esc(S.p.house)} · Año ${S.p.year}</span>
      <span>${esc(i.label)} · ${esc(i.estacion)}</span>
      <span>⚡ ${en.energy}/${en.max} (${en.pct}%${enTag})</span>
      <span title="${esc(M.fmtLong(bal))}">💰 ${esc(M.fmt(bal))}</span>
      <span>${S.paused ? '⏸ pausado' : '▶ x' + S.speed}</span>
      ${curCls ? `<span class="tag">📚 ${esc(curCls.subject)}</span>` : ''}
      ${sc.detentions > 0 ? `<span class="tag">⚠ ${sc.detentions} castigo${sc.detentions === 1 ? '' : 's'}</span>` : ''}`;
  }

  function renderPlace(i) {
    const pl = D.places[S.p.location], here = Sys.npcsAt(S.p.location, i), known = Sys.known(S);
    const gifts = S.inv.filter(x => D.items[x.item] && !isUnique(x.item));
    const cal = Sys.calendarInfo(S);
    const sc = Sys.schoolStatus(S);
    const off = S.p.lastOffline;

    const offlineHtml = off && off.mins > 0 ? `
      <div class="item">
        <b class="tag">Resumen sin conexión</b>
        <button class="ghost" data-act="dismiss-offline">Ocultar</button><br>
        <small>Pasaron ${esc(fmtMins(off.mins))}${off.capped ? ' (tope de 7 días)' : ''} · +${off.energyRecovered || 0}⚡ recuperados${off.skippedClasses ? ` · ${off.skippedClasses} clase(s) omitida(s) sin falta` : ''}.</small>
      </div>` : '';

    let classHtml = '';
    if (cal.currentClass) {
      const c = cal.currentClass;
      const room = D.places[c.at] ? D.places[c.at].name : c.at;
      const inRoom = S.p.location === c.at;
      classHtml = inRoom
        ? `<p class="tag">Clase en curso: ${esc(c.subject)} (${fmtHour(c.from)}–${fmtHour(c.to)}). Estar aquí al terminar cuenta como asistencia.</p>`
        : `<p class="tag">Clase en curso: ${esc(c.subject)} en ${esc(room)} (hasta las ${fmtHour(c.to)}).</p>`;
    } else if (cal.nextClass) {
      const nc = cal.nextClass;
      const room = D.places[nc.at] ? D.places[nc.at].name : nc.at;
      const when = nc.dayOffset === 0 ? `hoy a las ${fmtHour(nc.from)}` : `en ${nc.dayOffset} d a las ${fmtHour(nc.from)}`;
      classHtml = `<p><small>Próxima clase: ${esc(nc.subject)} en ${esc(room)} (${when}, en ${esc(fmtMins(nc.inMinutes))}).</small></p>`;
    }

    const detentionHtml = sc.detentions > 0
      ? `<p class="tag">Tienes ${sc.detentions} castigo(s) pendiente(s). <button data-act="tab" data-id="esc">Ir a Escuela</button></p>`
      : '';

    const links = pl.links.map(id => {
      const d = D.places[id], ok = S.p.year >= (d.minYear || 1);
      return `<button data-act="travel" data-id="${id}" ${ok ? '' : 'disabled'}>${esc(d.name)} (${d.travel} min)${ok ? '' : ' 🔒'}</button>`;
    }).join('');

    const giftOptions = gifts.length
      ? gifts.map(x => `<option value="${x.uid}">${esc(D.items[x.item].name)}</option>`).join('')
      : '<option value="">Sin objetos regalables</option>';

    $('#place').innerHTML = `
      <h2>${esc(pl.name)}</h2>
      <p class="desc">${esc(pl.desc)}</p>
      ${offlineHtml}
      ${classHtml}
      ${detentionHtml}
      <h3>Personas aquí</h3>
      <div class="row">${here.map(id => `<button data-act="talk" data-id="${id}">Hablar con ${esc(D.npcs[id].name)}</button>`).join('') || '<small>Nadie.</small>'}</div>
      <h3>Magia</h3>
      <div class="row">
        ${known.map(sp => `<button data-act="practice" data-id="${sp}">Practicar ${esc(sp)} (${D.spells[sp].cost}⚡)</button>`).join('')}
        <button data-act="revelio">Revelio (${D.spells.Revelio.cost}⚡)</button>
      </div>
      <h3>Tiempo y descanso</h3>
      <div class="row">
        <button data-act="rest">Descansar 30 min (+${restGainFor(S.p.location)}⚡)</button>
        <button data-act="sleep">Dormir hasta mañana</button>
      </div>
      ${pl.shop ? `<h3>Tienda</h3><div class="row">${pl.shop.map(id => `<button data-act="buy" data-id="${id}" title="${esc(M.fmtLong(D.items[id].price))}">${esc(D.items[id].name)} · ${esc(M.fmt(D.items[id].price))}</button>`).join('')}</div>` : ''}
      <h3>Regalar a alguien presente</h3>
      <div class="row">
        <select id="gift-sel" ${gifts.length ? '' : 'disabled'}>${giftOptions}</select>
        ${here.map(id => `<button data-act="gift" data-id="${id}" ${gifts.length ? '' : 'disabled'}>A ${esc(D.npcs[id].name)}</button>`).join('') || '<small>No hay nadie presente.</small>'}
      </div>
      <h3>Lechuza</h3>
      <div class="row">
        <select id="owl-to">${Object.keys(D.npcs).map(id => `<option value="${id}">${esc(D.npcs[id].name)}</option>`).join('')}</select>
        <input id="owl-txt" maxlength="300" placeholder="Escribe una carta">
        <button data-act="owl">Enviar</button>
      </div>
      <h3>Ir a</h3>
      <div class="row">${links}</div>`;
  }

  function renderSchoolPanel() {
    const cal = Sys.calendarInfo(S);
    const sc = Sys.schoolStatus(S);
    const en = Sys.energyStatus(S);

    let activeBlock = '<small>No hay clase en curso ahora.</small>';
    if (cal.currentClass) {
      const c = cal.currentClass;
      const room = D.places[c.at] ? D.places[c.at].name : c.at;
      activeBlock = `<b>${esc(c.subject)}</b> · ${fmtHour(c.from)}–${fmtHour(c.to)}<br><small>Aula: ${esc(room)}${S.p.location === c.at ? ' (estás aquí)' : ''}</small>`;
    } else if (cal.nextClass) {
      const nc = cal.nextClass;
      const room = D.places[nc.at] ? D.places[nc.at].name : nc.at;
      const when = nc.dayOffset === 0 ? `Hoy ${fmtHour(nc.from)}` : `En ${nc.dayOffset} d · ${fmtHour(nc.from)}`;
      activeBlock = `<small>Siguiente:</small> <b>${esc(nc.subject)}</b> · ${when}<br><small>Aula: ${esc(room)} (en ${esc(fmtMins(nc.inMinutes))})</small>`;
    }

    const todayHtml = cal.todayClasses.length
      ? cal.todayClasses.map(c => {
          const room = D.places[c.at] ? D.places[c.at].name : c.at;
          const isNow = cal.currentClass && cal.currentClass.subject === c.subject && cal.currentClass.from === c.from;
          return `<div class="tx">${fmtHour(c.from)}–${fmtHour(c.to)} · <b>${esc(c.subject)}</b>${isNow ? ' <span class="tag">ahora</span>' : ''}<br><small>${esc(room)}</small></div>`;
        }).join('')
      : '<p><small>Sin clases hoy.</small></p>';

    const housesHtml = Object.entries(S.houses || {})
      .sort((a, b) => b[1] - a[1])
      .map(([name, pts]) => {
        const mine = name === S.p.house;
        return `<div class="tx">${mine ? `<b>${esc(name)}</b>` : esc(name)}: ${pts} pt${pts === 1 ? '' : 's'}</div>`;
      }).join('');

    const subjects = Object.entries(sc.bySubject || {});
    const subjectsHtml = subjects.length
      ? subjects.map(([subj, st]) => `<div class="tx">${esc(subj)} · <small>${st.asist} asist. · ${st.faltas} falta(s)</small></div>`).join('')
      : '<p><small>Sin registros aún.</small></p>';

    const histHtml = (sc.history || []).length
      ? sc.history.slice(0, 15).map(ev => {
          const delta = typeof ev.delta === 'number' && ev.delta !== 0 ? ` (${ev.delta > 0 ? '+' : ''}${ev.delta})` : '';
          return `<div class="tx"><small>Día ${ev.day} · ${esc(ev.kind)}</small><br>${esc(ev.detail)}${esc(delta)}</div>`;
        }).join('')
      : '<p><small>Sin eventos escolares aún.</small></p>';

    const detentionAction = sc.detentions > 0
      ? `<div class="row">
           <button data-act="detention" ${en.energy < 15 ? 'disabled' : ''}>Cumplir castigo (60 min · 15⚡)</button>
           ${en.energy < 15 ? '<small>Necesitas al menos 15⚡.</small>' : ''}
         </div>`
      : '';

    return `<h3>Vida escolar</h3>
      <p><small>Semana ${cal.week} · ${cal.isSchoolDay ? 'Día lectivo' : 'Fin de semana'}</small><br>
      Asistencia: <b>${sc.asist}</b> · Faltas: <b>${sc.faltas}</b> (${sc.rate}%)<br>
      Racha: <b>${sc.streak}</b>${sc.honors ? ` · Menciones: <b>${sc.honors}</b>` : ''} · Faltas seguidas: <b>${sc.missStreak}</b><br>
      Amonestaciones: <b>${sc.warnings}</b> · Castigos: <b>${sc.detentions}</b>${sc.completedDetentions ? ` <small>(cumplidos: ${sc.completedDetentions})</small>` : ''}</p>
      ${detentionAction}
      <h3>Clase actual / siguiente</h3>
      <div class="item">${activeBlock}</div>
      <h3>Horario de hoy</h3>
      ${todayHtml}
      <h3>Puntos de casa</h3>
      ${housesHtml}
      <h3>Por asignatura</h3>
      ${subjectsHtml}
      <h3>Historial escolar</h3>
      ${histHtml}`;
  }

  function renderFinancesPanel() {
    const L = S.ledger;
    const accNames = Object.keys(L.accounts || {});
    const personal = L.bal('personal');
    const totalLiquid = accNames.reduce((sum, a) => sum + L.bal(a), 0);
    const props = S.props.reduce((a, p) => a + (D.properties[p.id] ? D.properties[p.id].price : 0), 0);
    const totalDebt = L.totalDebt();

    const accountsHtml = accNames.map(acc => {
      const bal = L.bal(acc);
      const isVault = (S.vault && S.vault.account === acc) || acc === 'boveda_familiar';
      const meta = isVault && S.vault
        ? `<br><small>N.º ${esc(S.vault.number || 'TMP-000')}${S.vault.canonical === false ? ' · plantilla no canónica' : ''}</small>`
        : '';
      return `<div class="item"><b>${esc(accountLabel(acc))}</b><br>${moneySpan(bal)}<br><small>${esc(M.fmtLong(bal))}</small>${meta}</div>`;
    }).join('');

    let transferHtml = '';
    if (accNames.length >= 2) {
      const defFrom = accNames.includes('boveda_familiar') ? 'boveda_familiar' : accNames[0];
      const defTo = accNames.includes('personal') && defFrom !== 'personal' ? 'personal' : accNames.find(a => a !== defFrom);
      const opts = selected => accNames.map(a => `<option value="${esc(a)}" ${a === selected ? 'selected' : ''}>${esc(accountLabel(a))}</option>`).join('');
      transferHtml = `<h3>Transferencia</h3>
        <div class="row">
          <select id="tx-from" aria-label="Cuenta origen">${opts(defFrom)}</select>
          <small>→</small>
          <select id="tx-to" aria-label="Cuenta destino">${opts(defTo)}</select>
        </div>
        <div class="row">
          <input id="tx-g" type="number" min="0" step="1" placeholder="G" aria-label="Galleons" style="width:68px">
          <input id="tx-s" type="number" min="0" max="16" step="1" placeholder="S" aria-label="Sickles" style="width:62px">
          <input id="tx-k" type="number" min="0" max="28" step="1" placeholder="K" aria-label="Knuts" style="width:62px">
        </div>
        <div class="row">
          <input id="tx-desc" maxlength="80" placeholder="Concepto (opcional)">
          <button data-act="transfer">Transferir</button>
        </div>`;
    }

    const types = Array.isArray(C.TX_TYPES) ? C.TX_TYPES : Object.keys(D.transactionTypes || {});
    if (txFilter !== 'all' && !types.includes(txFilter)) txFilter = 'all';
    const filterOpts = ['<option value="all">Todos los tipos</option>']
      .concat(types.map(t => `<option value="${esc(t)}" ${txFilter === t ? 'selected' : ''}>${esc(txTypeLabel(t))}</option>`))
      .join('');

    const filteredTx = L.tx.filter(t => txFilter === 'all' || t.type === txFilter).slice(-20).reverse();
    const txHtml = filteredTx.length
      ? filteredTx.map(t => {
          const route = t.from && t.to
            ? `${t.from} → ${t.to}`
            : (t.from ? `desde ${t.from}` : (t.to ? `a ${t.to}` : ''));
          const sub = t.subtype && t.subtype !== t.type ? ` <small>(${esc(t.subtype)})</small>` : '';
          return `<div class="tx" data-tx-type="${esc(t.type)}">
            <b>${esc(txTypeLabel(t.type))}</b>${sub} · ${moneySpan(t.amount)}<br>
            <small>${route ? esc(route) + ' · ' : ''}día ${t.day}${t.desc ? ' · ' + esc(t.desc) : ''}</small>
          </div>`;
        }).join('')
      : '<p><small>Sin movimientos para este filtro.</small></p>';

    return `<h3>Finanzas</h3>
      <p>Efectivo: <b>${moneySpan(personal)}</b><br>
      <small>${esc(M.fmtLong(personal))}</small><br>
      Patrimonio total (cuentas + propiedades): <b>${moneySpan(totalLiquid + props)}</b><br>
      Deudas: <b>${moneySpan(totalDebt)}</b></p>
      <h3>Cuentas y bóvedas</h3>
      ${accountsHtml}
      ${transferHtml}
      <h3>Deudas y préstamos</h3>
      <div class="row"><button data-act="borrow">Pedir préstamo de 10 G</button></div>
      ${L.debts.length ? L.debts.map(d => `<div class="item"><b>${esc(d.creditor || 'Acreedor')}</b> · ${esc(d.desc)}<br>
        <small>Pendiente: ${esc(M.fmt(d.remaining))} (${esc(M.fmtLong(d.remaining))})</small>
        <button data-act="repay" data-id="${d.id}">Pagar lo posible</button></div>`).join('') : '<p><small>Sin deudas activas.</small></p>'}
      <h3>Libro mayor</h3>
      <div class="row"><select id="tx-filter" aria-label="Filtrar movimientos">${filterOpts}</select></div>
      ${txHtml}`;
  }

  function panel(i) {
    switch (tab) {
      case 'inv':
        return '<h3>Inventario</h3>' + (S.inv.length ? S.inv.map(x => {
          const d = D.items[x.item];
          if (!d) return '';
          const uniq = isUnique(x.item);
          const useBtn = !uniq && CONSUMABLES[x.item]
            ? ` <button data-act="use" data-id="${x.uid}">Usar (${CONSUMABLES[x.item]})</button>`
            : '';
          const sellPrice = Math.floor((d.price || 0) / 2);
          const sellBtn = !uniq && sellPrice > 0
            ? ` <button data-act="sell" data-id="${x.uid}" title="${esc(M.fmtLong(sellPrice))}">Vender (${esc(M.fmt(sellPrice))})</button>`
            : '';
          return `<div class="item"><b>${esc(d.name)}</b>${uniq ? ' <em>único</em>' : ''}<br>
            <small>${esc(d.cat)} · ${esc(x.origin)}</small><br><small>${esc(d.desc)}</small>
            ${useBtn || sellBtn ? `<div class="row">${useBtn}${sellBtn}</div>` : ''}</div>`;
        }).join('') : '<p>Vacío.</p>');
      case 'esc':
        return renderSchoolPanel(i);
      case 'fin':
        return renderFinancesPanel();
      case 'rel':
        return '<h3>Relaciones</h3>' + Object.keys(D.npcs).map(id => {
          const n = D.npcs[id], r = S.rel[id] || { aff: 0, mem: [] };
          return `<div class="item"><b>${esc(n.name)}</b> · ${esc(n.role)}<br>
            <small>${Sys.tierOf(r.aff)} (${r.aff})</small><br>
            <small>${esc(r.mem.slice(-2).join(' · ') || 'Sin recuerdos aún')}</small></div>`;
        }).join('');
      case 'buzon':
        return `<h3>Buzón</h3><p><small>${S.owls.length} lechuza(s) en camino</small></p>` +
          (S.inbox.slice(0, 15).map(m => `<div class="item"><b>${esc(m.from)}</b> · día ${m.day}<br>${esc(m.text)}</div>`).join('') || '<p>Sin cartas.</p>');
      case 'hech': {
        const secrets = Object.values(D.places).flatMap(p => p.secrets || []).filter(x => S.p.secrets.includes(x.id));
        return '<h3>Hechizos</h3>' + Object.keys(D.spells).map(k => {
          const sp = D.spells[k], ok = sp.year <= S.p.year, m = S.p.spells[k] || 0;
          return `<div class="item"><b>${esc(k)}</b> · ${esc(sp.cat)} · año ${sp.year}<br>
            <small>${ok ? `Dominio ${m}%` : 'Bloqueado'} — ${esc(sp.desc)}</small></div>`;
        }).join('') + '<h3>Secretos encontrados</h3>' +
          (secrets.map(x => `<div class="tx">${esc(x.name)}</div>`).join('') || '<p>Ninguno aún.</p>');
      }
      case 'prop':
        return '<h3>Propiedades</h3>' + S.props.map(p => {
          const pr = D.properties[p.id];
          return `<div class="item"><b>${esc(pr.name)}</b><br><small>Estado: ${esc(p.status)} · Mantenimiento ${esc(M.fmt(pr.upkeep))}/sem · Ingreso ${esc(M.fmt(pr.income))}/sem</small></div>`;
        }).join('') + Object.keys(D.properties).filter(id => !S.props.some(p => p.id === id)).map(id => {
          const pr = D.properties[id];
          return `<div class="item"><b>${esc(pr.name)}</b> · ${moneySpan(pr.price)} · año ${pr.minYear}<br>
            <button data-act="buyprop" data-id="${id}">Comprar</button></div>`;
        }).join('');
      case 'diario':
        return '<h3>Diario</h3>' + S.log.slice(0, 40).map(e =>
          `<div class="tx"><small>${esc(C.Clock.info(e.t).label)}</small><br>${esc(e.text)}</div>`).join('');
    }
    return '';
  }

  function tabsHtml() {
    return Object.entries(TABS).map(([k, v]) =>
      `<button data-act="tab" data-id="${k}" class="${k === tab ? 'on' : ''}">${v}</button>`).join('');
  }

  function render(force = false) {
    if (!S) return;
    const i = C.Clock.info(S.t);
    renderTop(i);
    renderControls();
    // No reconstruir formularios mientras el jugador escribe o elige algo.
    const active = document.activeElement && document.activeElement.tagName;
    if (!force && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active)) return;
    renderPlace(i);
    $('#tabs').innerHTML = tabsHtml();
    $('#panel').innerHTML = panel(i);
  }

  function onChange(e) {
    if (!S || !e.target) return;
    if (e.target.id === 'tx-filter') {
      txFilter = e.target.value || 'all';
      render(true);
    }
  }

  function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || !S || b.disabled) return;
    const id = b.dataset.id, day = C.Clock.info(S.t).day;
    const actions = {
      talk: () => Sys.talk(S, id),
      practice: () => Sys.practice(S, id),
      revelio: () => Sys.revelio(S),
      rest: () => Sys.rest(S),
      sleep: () => Sys.sleep(S),
      travel: () => Sys.travel(S, id),
      buy: () => Sys.buy(S, id),
      sell: () => Sys.sell(S, Number(id)),
      use: () => Sys.useItem(S, Number(id)),
      gift: () => {
        const val = $('#gift-sel') ? $('#gift-sel').value : '';
        if (val) Sys.gift(S, Number(val), id);
      },
      owl: () => { Sys.sendOwl(S, $('#owl-to').value, $('#owl-txt').value); $('#owl-txt').value = ''; },
      buyprop: () => Sys.buyProperty(S, id),
      transfer: () => {
        const from = $('#tx-from') ? $('#tx-from').value : '';
        const to = $('#tx-to') ? $('#tx-to').value : '';
        const g = Number($('#tx-g') ? $('#tx-g').value : 0) || 0;
        const sk = Number($('#tx-s') ? $('#tx-s').value : 0) || 0;
        const k = Number($('#tx-k') ? $('#tx-k').value : 0) || 0;
        const desc = ($('#tx-desc') ? $('#tx-desc').value : '').trim();
        const amt = M.toKnuts(g, sk, k);
        Sys.transfer(S, from, to, amt, desc || undefined);
      },
      borrow: () => { if (S.ledger.borrow('personal', 10 * M.KG, 'Gringotts', 'Préstamo de Gringotts', day)) C.note(S, 'Gringotts te prestó 10 G. La deuda queda registrada.'); },
      repay: () => S.ledger.payDebt('personal', Number(id), S.ledger.bal('personal'), day),
      detention: () => Sys.serveDetention(S),
      'dismiss-offline': () => { delete S.p.lastOffline; },
      tab: () => { tab = id; },
      pause: () => { Sys.togglePause(S); },
      speed: () => { Sys.setSpeed(S, Number(id)); },
      save: () => { C.Store.save(S); C.note(S, 'Partida guardada.'); },
      menu: () => { C.Store.save(S); location.reload(); }
    };
    const act = actions[b.dataset.act];
    if (act) act();
    C.Store.save(S);
    render(true);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const saved = C.Store.load();
    if (saved) { $('#btn-continue').hidden = false; $('#btn-reset').hidden = false; }
    $('#btn-new').onclick = () => {
      if (saved && !confirm('Esto reemplaza la partida guardada. ¿Continuar?')) return;
      C.Store.clear();
      startNew();
    };
    $('#btn-continue').onclick = () => start(saved);
    $('#btn-reset').onclick = () => { if (confirm('¿Borrar la partida guardada?')) { C.Store.clear(); location.reload(); } };
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    // Reloj real: cada segundo avanza el mundo según la velocidad elegida.
    setInterval(() => {
      if (!S) return;
      Sys.tick(S);
      if (++ticks % 15 === 0) C.Store.save(S);
      render(false);
    }, 1000);
    window.addEventListener('beforeunload', () => { if (S) C.Store.save(S); });
  });
})(window);
