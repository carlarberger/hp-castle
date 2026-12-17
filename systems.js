/* systems.js — lógica del mundo: tiempo, NPC, lechuzas, magia y economía.
   Todo movimiento de dinero pasa por el libro mayor (core.js). */
(function (w) {
  const C = w.Castillo, D = C.DATA, M = C.Money, note = C.note;
  const Sys = (C.Sys = {});
  const info = t => C.Clock.info(t);
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const newUid = s => s.nextUid++;
  const ALLOWANCE = 7 * M.KS; // asignación semanal de estudiante
  const OFFLINE_CAP = 7 * 1440; // máximo de minutos que avanza el mundo sin jugador

  function getRel(s, id) {
    return s.rel[id] || (s.rel[id] = { aff: 0, mem: [], gifted: 0, talked: 0, init: 0 });
  }
  function relate(s, id, d, memo) {
    const r = getRel(s, id);
    r.aff = Math.max(-100, Math.min(100, r.aff + d));
    if (memo) { r.mem.push(memo); if (r.mem.length > 20) r.mem.shift(); }
  }
  function spendEnergy(s, cost) {
    if (s.p.energy < cost) { note(s, 'Estás agotado. Descansa antes de seguir.'); return false; }
    s.p.energy -= cost;
    return true;
  }

  // ---------- NPC ----------
  Sys.npcLocation = (id, i) => {
    const n = D.npcs[id], dt = i.weekend ? 'weekend' : 'school';
    const slot = n.schedule.find(x => (x.d === 'all' || x.d === dt) && i.hour >= x.from && i.hour < x.to);
    return slot ? slot.at : n.home;
  };
  Sys.npcsAt = (place, i) => Object.keys(D.npcs).filter(id => Sys.npcLocation(id, i) === place);
  Sys.tierOf = a => a < 0 ? 'Enemistad' : a < 10 ? 'Conocido' : a < 30 ? 'Amistad' : 'Confianza';

  Sys.talk = (s, id) => {
    const i = info(s.t), n = D.npcs[id], r = getRel(s, id);
    if (Sys.npcLocation(id, i) !== s.p.location) return note(s, `${n.name} no está aquí ahora.`);
    if (r.talked === i.day) return note(s, `Ya hablaste con ${n.name} hoy.`);
    if (!spendEnergy(s, 2)) return;
    r.talked = i.day;
    advance(s, 10);
    relate(s, id, 2, `Hablamos sobre ${n.topic}`);
    note(s, `Conversaste con ${n.name} sobre ${n.topic}.`);
  };

  Sys.gift = (s, uid, id) => {
    const i = info(s.t), n = D.npcs[id], r = getRel(s, id);
    const idx = s.inv.findIndex(x => x.uid === uid);
    if (idx < 0) return;
    const it = s.inv[idx], def = D.items[it.item];
    if (def.unique) return note(s, 'Los objetos únicos no se pueden regalar.');
    if (Sys.npcLocation(id, i) !== s.p.location) return note(s, `${n.name} no está aquí ahora.`);
    if (r.gifted === i.day) return note(s, `${n.name} ya recibió un regalo hoy.`);
    s.inv.splice(idx, 1);
    r.gifted = i.day;
    const liked = n.likes.includes(it.item);
    relate(s, id, liked ? 6 : 2, `Me regaló ${def.name}`);
    note(s, `Regalaste ${def.name} a ${n.name}${liked ? ' (le encantó)' : ''}.`);
  };

  Sys.sendOwl = (s, id, text) => {
    const t = (text || '').trim();
    if (!t || !D.npcs[id]) return;
    s.owls.push({ to: id, at: s.t + 60 + Math.floor(Math.random() * 120), text: t.slice(0, 300) });
    note(s, `Lechuza enviada a ${D.npcs[id].name}.`);
  };

  function deliverOwl(s, o) {
    const n = D.npcs[o.to], i = info(o.at), r = getRel(s, o.to);
    relate(s, o.to, 1, 'Recibí una carta tuya');
    s.inbox.unshift({ from: n.name, day: i.day, text: rnd(n.replies) });
    if (r.aff >= 20 && Math.random() < 0.35) {
      const item = rnd(n.likes);
      s.inv.push({ uid: newUid(s), item, origin: `Regalo de ${n.name}` });
      s.inbox.unshift({ from: n.name, day: i.day, text: `Te envié ${D.items[item].name}.` });
    }
  }

  function npcInitiative(s, i) {
    for (const id of Object.keys(D.npcs)) {
      const r = getRel(s, id);
      if (r.aff >= 15 && r.init !== i.day && Math.random() < 0.2) {
        r.init = i.day;
        s.inbox.unshift({ from: D.npcs[id].name, day: i.day, text: rnd(D.npcs[id].initiative) });
      }
    }
  }

  // ---------- Magia ----------
  Sys.known = s => Object.keys(D.spells).filter(k => D.spells[k].year <= s.p.year);

  Sys.practice = (s, sp) => {
    if (!Sys.known(s).includes(sp)) return note(s, 'Aún no conoces ese hechizo.');
    if (!spendEnergy(s, D.spells[sp].cost)) return;
    s.p.spells[sp] = Math.min(100, (s.p.spells[sp] || 0) + 4 + Math.floor(Math.random() * 6));
    s.p.xp += 3;
    advance(s, 30);
    note(s, `Practicaste ${sp}. Dominio: ${s.p.spells[sp]}%.`);
  };

  // Revelio: los secretos no aparecen solos; solo se descubren al lanzarlo.
  Sys.revelio = s => {
    if (!spendEnergy(s, D.spells.Revelio.cost)) return;
    const m = s.p.spells.Revelio || 0, chance = Math.min(95, 25 + m * 0.7);
    const hidden = (D.places[s.p.location].secrets || []).filter(x => !s.p.secrets.includes(x.id));
    advance(s, 10);
    s.p.spells.Revelio = Math.min(100, m + 1);
    if (!hidden.length) return note(s, 'Revelio no encuentra nada nuevo aquí.');
    if (Math.random() * 100 < chance) {
      const sec = hidden[0], day = info(s.t).day;
      s.p.secrets.push(sec.id);
      if (sec.reward.knuts) s.ledger.income('personal', sec.reward.knuts, `Hallazgo: ${sec.name}`, day, 'hallazgo');
      if (sec.reward.item) s.inv.push({ uid: newUid(s), item: sec.reward.item, origin: `Hallazgo: ${sec.name}` });
      note(s, `Revelio descubre: ${sec.name}.`);
    } else {
      note(s, 'Revelio no reveló nada. Practica más.');
    }
  };

  // ---------- Economía ----------
  Sys.buy = (s, item) => {
    const def = D.items[item], day = info(s.t).day;
    if (!def || def.unique || !def.price) return;
    if (!(D.places[s.p.location].shop || []).includes(item)) return note(s, 'Aquí no venden eso.');
    if (!s.ledger.expense('personal', def.price, `Compra: ${def.name}`, day, 'compra'))
      return note(s, 'No tienes dinero suficiente.');
    s.inv.push({ uid: newUid(s), item, origin: `Comprado en ${D.places[s.p.location].name}` });
    note(s, `Compraste ${def.name} por ${M.fmt(def.price)}.`);
  };

  Sys.sell = (s, uid) => {
    const idx = s.inv.findIndex(x => x.uid === uid);
    if (idx < 0) return;
    const def = D.items[s.inv[idx].item];
    if (def.unique) return note(s, 'Los objetos únicos no se venden.');
    const price = Math.floor(def.price / 2), day = info(s.t).day;
    s.inv.splice(idx, 1);
    s.ledger.income('personal', price, `Venta: ${def.name}`, day, 'venta');
    note(s, `Vendiste ${def.name} por ${M.fmt(price)}.`);
  };

  Sys.buyProperty = (s, pid) => {
    const pr = D.properties[pid], day = info(s.t).day;
    if (!pr) return;
    if (s.p.year < pr.minYear) return note(s, `Esa propiedad requiere año ${pr.minYear}.`);
    if (s.props.some(p => p.id === pid)) return note(s, 'Ya tienes esa propiedad.');
    if (!s.ledger.expense('personal', pr.price, `Compra: ${pr.name}`, day, 'compra de propiedad'))
      return note(s, 'No tienes dinero suficiente para esa propiedad.');
    s.props.push({ id: pid, status: 'ok' });
    note(s, `Compraste ${pr.name}.`);
  };

  function weekly(s, i) {
    s.ledger.income('personal', ALLOWANCE, 'Asignación semanal', i.day, 'asignación');
    for (const p of s.props) {
      const pr = D.properties[p.id];
      s.ledger.income('personal', pr.income, `Ingresos: ${pr.name}`, i.day);
      if (s.ledger.expense('personal', pr.upkeep, `Mantenimiento: ${pr.name}`, i.day)) {
        p.status = 'ok';
      } else {
        p.status = 'impagada';
        s.p.rep -= 2;
        note(s, `No pudiste pagar el mantenimiento de ${pr.name}.`);
      }
    }
  }

  // ---------- Tiempo y mundo ----------
  function newDay(s, i) {
    if (i.year > s.p.year) {
      s.p.year = i.year;
      note(s, `Comienza el año ${i.year}. Tu libertad aumenta.`);
    }
    if (i.wd === 0) weekly(s, i);
  }

  function finishClass(s, c) {
    if (s.p.location === c.at) {
      s.p.asist++; s.p.xp += 5;
      s.houses[s.p.house] = (s.houses[s.p.house] || 0) + 1;
      s.p.energy = Math.max(0, s.p.energy - 8);
      note(s, `Asististe a ${c.subject}. +5 XP y +1 punto para ${s.p.house}.`);
    } else {
      s.p.faltas++; s.p.rep -= 1;
      note(s, `Faltaste a ${c.subject}.`);
    }
  }

  // Avanza el mundo 10 minutos. Es el único punto donde ocurren eventos del tiempo.
  function step(s, mins) {
    const before = info(s.t);
    s.t += mins;
    const now = info(s.t);
    if (now.day !== before.day) newDay(s, now);
    if (now.hour === 8 && now.min === 0) npcInitiative(s, now);
    const bm = before.hour * 60 + before.min, nm = now.hour * 60 + now.min;
    for (const c of D.timetable) {
      if (before.day !== now.day || !c.d.includes(now.wd)) continue;
      if (bm < c.to * 60 && nm >= c.to * 60) finishClass(s, c);
    }
    s.owls = s.owls.filter(o => {
      if (o.at > s.t) return true;
      deliverOwl(s, o);
      return false;
    });
  }

  function advance(s, mins) {
    for (let k = 0; k < Math.round(mins / 10); k++) step(s, 10);
  }
  Sys.advance = advance;

  Sys.travel = (s, to) => {
    const pl = D.places[to], cur = D.places[s.p.location];
    if (!cur.links.includes(to)) return note(s, 'No hay camino directo hasta allí.');
    if (s.p.year < (pl.minYear || 1)) return note(s, `Aún no puedes ir: se permite desde el año ${pl.minYear}.`);
    advance(s, pl.travel);
    s.p.location = to;
    note(s, `Llegaste a ${pl.name}.`);
  };

  Sys.rest = s => {
    advance(s, 30);
    s.p.energy = Math.min(s.p.maxEnergy, s.p.energy + 10);
    note(s, 'Descansaste un rato.');
  };

  Sys.sleep = s => {
    const i = info(s.t), mod = i.hour * 60 + i.min;
    const toWake = mod < 7 * 60 ? 7 * 60 - mod : 1440 - mod + 7 * 60;
    s.p.location = 'dormitorio';
    advance(s, toWake);
    s.p.energy = s.p.maxEnergy;
    note(s, 'Dormiste. Energía al máximo.');
  };

  // Tiempo transcurrido sin jugar: 1 minuto de juego por cada minuto real, con tope.
  Sys.catchUp = s => {
    const realMin = Math.floor((Date.now() - (s.savedAt || Date.now())) / 60000);
    const mins = Math.min(realMin, OFFLINE_CAP);
    if (mins >= 10) advance(s, mins - (mins % 10));
    return mins;
  };
})(window);
