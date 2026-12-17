/* ui.js — pantalla, paneles y acciones del jugador. No contiene reglas del juego. */
(function (w) {
  const C = w.Castillo, D = C.DATA, M = C.Money, Sys = C.Sys;
  const $ = q => document.querySelector(q);
  const esc = v => String(v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const TABS = { inv: 'Inventario', rel: 'Relaciones', fin: 'Finanzas', buzon: 'Buzón', hech: 'Hechizos', prop: 'Propiedades', diario: 'Diario' };
  let S = null, tab = 'inv', ticks = 0;

  function start(s) {
    S = s;
    const n = Sys.catchUp(S);
    if (n >= 10) C.note(S, `Mientras no estabas pasaron ${Math.round(n / 60)} h en el castillo.`);
    $('#start').hidden = true;
    $('#game').hidden = false;
    render();
  }

  function startNew() {
    const name = ($('#in-name').value || '').trim().slice(0, 24) || 'Estudiante';
    const s = C.newGame(name, $('#in-house').value);
    C.note(s, `Bienvenido a El Castillo, ${name}.`);
    C.Store.save(s);
    start(s);
  }

  function renderTop(i) {
    $('#top').innerHTML = `
      <b>${esc(S.p.name)}</b><span>${esc(S.p.house)} · Año ${S.p.year}</span>
      <span>${esc(i.label)} · ${i.estacion}</span>
      <span>⚡ ${Math.round(S.p.energy)}/${S.p.maxEnergy}</span>
      <span>💰 ${M.fmt(S.ledger.bal('personal'))}</span>
      <span>${S.paused ? '⏸ pausado' : '▶ x' + S.speed}</span>`;
  }

  function renderPlace(i) {
    const pl = D.places[S.p.location], here = Sys.npcsAt(S.p.location, i), known = Sys.known(S);
    const gifts = S.inv.filter(x => !D.items[x.item].unique);
    const cls = D.timetable.find(c => c.at === S.p.location && c.d.includes(i.wd) && i.hour >= c.from && i.hour < c.to);
    const links = pl.links.map(id => {
      const d = D.places[id], ok = S.p.year >= (d.minYear || 1);
      return `<button data-act="travel" data-id="${id}" ${ok ? '' : 'disabled'}>${d.name} (${d.travel} min)${ok ? '' : ' 🔒'}</button>`;
    }).join('');
    $('#place').innerHTML = `
      <h2>${pl.name}</h2>
      <p class="desc">${pl.desc}</p>
      ${cls ? `<p class="tag">Clase en curso: ${cls.subject}. Estar aquí al terminar cuenta como asistencia.</p>` : ''}
      <h3>Personas aquí</h3>
      <div class="row">${here.map(id => `<button data-act="talk" data-id="${id}">Hablar con ${esc(D.npcs[id].name)}</button>`).join('') || '<small>Nadie.</small>'}</div>
      <h3>Magia</h3>
      <div class="row">
        ${known.map(sp => `<button data-act="practice" data-id="${sp}">Practicar ${sp} (${D.spells[sp].cost}⚡)</button>`).join('')}
        <button data-act="revelio">Revelio (${D.spells.Revelio.cost}⚡)</button>
      </div>
      <h3>Tiempo</h3>
      <div class="row"><button data-act="rest">Descansar 30 min</button><button data-act="sleep">Dormir hasta mañana</button></div>
      ${pl.shop ? `<h3>Tienda</h3><div class="row">${pl.shop.map(id => `<button data-act="buy" data-id="${id}">${D.items[id].name} · ${M.fmt(D.items[id].price)}</button>`).join('')}</div>` : ''}
      <h3>Regalar a alguien presente</h3>
      <div class="row">
        <select id="gift-sel">${gifts.map(x => `<option value="${x.uid}">${esc(D.items[x.item].name)}</option>`).join('')}</select>
        ${here.map(id => `<button data-act="gift" data-id="${id}">A ${esc(D.npcs[id].name)}</button>`).join('')}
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

  function panel(i) {
    const L = S.ledger;
    switch (tab) {
      case 'inv':
        return '<h3>Inventario</h3>' + (S.inv.length ? S.inv.map(x => {
          const d = D.items[x.item];
          const sell = d.unique ? '' : ` <button data-act="sell" data-id="${x.uid}">Vender (${M.fmt(Math.floor(d.price / 2))})</button>`;
          return `<div class="item"><b>${esc(d.name)}</b>${d.unique ? ' <em>único</em>' : ''}<br>
            <small>${esc(d.cat)} · ${esc(x.origin)}</small><br><small>${esc(d.desc)}</small>${sell}</div>`;
        }).join('') : '<p>Vacío.</p>');
      case 'rel':
        return '<h3>Relaciones</h3>' + Object.keys(D.npcs).map(id => {
          const n = D.npcs[id], r = S.rel[id] || { aff: 0, mem: [] };
          return `<div class="item"><b>${esc(n.name)}</b> · ${esc(n.role)}<br>
            <small>${Sys.tierOf(r.aff)} (${r.aff})</small><br>
            <small>${esc(r.mem.slice(-2).join(' · ') || 'Sin recuerdos aún')}</small></div>`;
        }).join('');
      case 'fin': {
        const props = S.props.reduce((a, p) => a + D.properties[p.id].price, 0);
        return `<h3>Finanzas</h3>
          <p>Efectivo: <b>${M.fmt(L.bal('personal'))}</b><br>Patrimonio (efectivo + propiedades): <b>${M.fmt(L.bal('personal') + props)}</b><br>
          Deudas: <b>${M.fmt(L.totalDebt())}</b></p>
          <div class="row"><button data-act="borrow">Pedir préstamo de 10 G</button></div>
          ${L.debts.map(d => `<div class="item">${esc(d.desc)} · pendiente ${M.fmt(d.remaining)}
            <button data-act="repay" data-id="${d.id}">Pagar lo posible</button></div>`).join('')}
          <h3>Movimientos</h3>
          ${L.tx.slice(-12).reverse().map(t => `<div class="tx">${esc(t.type)} · ${M.fmt(t.amount)} · ${esc(t.desc || '')}</div>`).join('')}`;
      }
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
          return `<div class="item"><b>${esc(pr.name)}</b><br><small>Estado: ${p.status} · Mantenimiento ${M.fmt(pr.upkeep)}/sem · Ingreso ${M.fmt(pr.income)}/sem</small></div>`;
        }).join('') + Object.keys(D.properties).filter(id => !S.props.some(p => p.id === id)).map(id => {
          const pr = D.properties[id];
          return `<div class="item"><b>${esc(pr.name)}</b> · ${M.fmt(pr.price)} · año ${pr.minYear}<br>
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

  function render() {
    if (!S) return;
    const i = C.Clock.info(S.t);
    renderTop(i);
    // No reconstruir formularios mientras el jugador escribe o elige algo.
    const active = document.activeElement && document.activeElement.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(active)) return;
    renderPlace(i);
    $('#tabs').innerHTML = tabsHtml();
    $('#panel').innerHTML = panel(i);
  }

  function onClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || !S) return;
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
      gift: () => Sys.gift(S, Number($('#gift-sel').value), id),
      owl: () => { Sys.sendOwl(S, $('#owl-to').value, $('#owl-txt').value); $('#owl-txt').value = ''; },
      buyprop: () => Sys.buyProperty(S, id),
      borrow: () => { if (S.ledger.borrow('personal', 10 * M.KG, 'Gringotts', 'Préstamo de Gringotts', day)) C.note(S, 'Gringotts te prestó 10 G. La deuda queda registrada.'); },
      repay: () => S.ledger.payDebt('personal', Number(id), S.ledger.bal('personal'), day),
      tab: () => { tab = id; },
      pause: () => { S.paused = !S.paused; },
      speed: () => { S.speed = Number(id); S.paused = false; },
      save: () => { C.Store.save(S); C.note(S, 'Partida guardada.'); },
      menu: () => { C.Store.save(S); location.reload(); }
    };
    const act = actions[b.dataset.act];
    if (act) act();
    C.Store.save(S);
    render();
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
    // Reloj real: cada segundo avanza el mundo según la velocidad elegida.
    setInterval(() => {
      if (!S) return;
      if (!S.paused) Sys.advance(S, 10 * S.speed);
      if (++ticks % 15 === 0) C.Store.save(S);
      render();
    }, 1000);
    window.addEventListener('beforeunload', () => { if (S) C.Store.save(S); });
  });
})(window);
