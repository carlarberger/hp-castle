/* systems.js — lógica del mundo: tiempo, energía, escuela, NPC, lechuzas, magia y economía.
   Todo movimiento de dinero pasa por Castillo.Money / Castillo.Ledger y todo objeto por Castillo.Uid. */
(function (w) {
  const C = w.Castillo, D = C.DATA, M = C.Money, Uid = C.Uid, note = C.note;
  const Sys = (C.Sys = {});
  const info = t => C.Clock.info(t);
  const rnd = a => a[Math.floor(Math.random() * a.length)];

  const SPEEDS = Object.freeze([1, 2, 4]);
  const STEP_MAX = 10; // máximo de minutos por paso interno de simulación
  const ALLOWANCE = M.toKnuts(0, 7, 0); // asignación semanal de estudiante (7 Sickles)
  const OFFLINE_CAP = 7 * 1440; // máximo de minutos que avanza el mundo sin jugador
  const OFFLINE_MIN_PER_ENERGY = 5; // 1 energía recuperada cada 5 min offline
  const HISTORY_CAP = 40;
  const RESOLVED_CAP = 60;
  const CONSUMABLE_ENERGY = { chocolate: 8 };

  Sys.SPEEDS = SPEEDS;
  Sys.OFFLINE_CAP = OFFLINE_CAP;
  Sys.ALLOWANCE = ALLOWANCE;

  const isPlainObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const normalizeSpeed = spd => (SPEEDS.includes(Number(spd)) ? Number(spd) : 1);

  function ensureLedger(s) {
    if (!(s.ledger instanceof C.Ledger)) {
      s.ledger = new C.Ledger(s.ledger);
    }
    return s.ledger;
  }

  function ensureSchool(s) {
    if (!isPlainObj(s.p.school)) s.p.school = {};
    const sc = s.p.school;
    if (!Number.isSafeInteger(sc.streak) || sc.streak < 0) sc.streak = 0;
    if (!Number.isSafeInteger(sc.missStreak) || sc.missStreak < 0) sc.missStreak = 0;
    if (!isPlainObj(sc.bySubject)) sc.bySubject = {};
    if (!isPlainObj(sc.resolved)) sc.resolved = {};
    if (!Number.isSafeInteger(sc.warnings) || sc.warnings < 0) sc.warnings = 0;
    if (!Number.isSafeInteger(sc.detentions) || sc.detentions < 0) sc.detentions = 0;
    if (!Number.isSafeInteger(sc.completedDetentions) || sc.completedDetentions < 0) sc.completedDetentions = 0;
    if (!Number.isSafeInteger(sc.honors) || sc.honors < 0) sc.honors = 0;
    if (!Number.isSafeInteger(sc.lastInitDay)) sc.lastInitDay = 0;
    if (!Array.isArray(sc.history)) sc.history = [];
    return sc;
  }

  function recordSchoolEvent(sc, day, kind, detail, delta) {
    const entry = { day, kind, detail };
    if (delta !== undefined) entry.delta = delta;
    sc.history.unshift(entry);
    if (sc.history.length > HISTORY_CAP) sc.history.length = HISTORY_CAP;
  }

  function markResolved(sc, key, outcome) {
    sc.resolved[key] = outcome;
    const keys = Object.keys(sc.resolved);
    if (keys.length > RESOLVED_CAP) {
      for (const old of keys.slice(0, keys.length - RESOLVED_CAP)) {
        delete sc.resolved[old];
      }
    }
  }

  function subjectStats(sc, subject) {
    if (!isPlainObj(sc.bySubject[subject])) {
      sc.bySubject[subject] = { asist: 0, faltas: 0 };
    }
    return sc.bySubject[subject];
  }

  function getRel(s, id) {
    return s.rel[id] || (s.rel[id] = { aff: 0, mem: [], gifted: 0, talked: 0, init: 0 });
  }

  function relate(s, id, d, memo) {
    const r = getRel(s, id);
    r.aff = Math.max(-100, Math.min(100, r.aff + d));
    if (memo) { r.mem.push(memo); if (r.mem.length > 20) r.mem.shift(); }
  }

  // ---------- Energía ----------
  function clampEnergy(s) {
    const max = Number.isFinite(s.p.maxEnergy) && s.p.maxEnergy > 0 ? s.p.maxEnergy : 100;
    s.p.maxEnergy = max;
    s.p.energy = Math.max(0, Math.min(max, Number.isFinite(s.p.energy) ? Math.round(s.p.energy) : max));
    return s.p.energy;
  }

  function spendEnergy(s, cost) {
    clampEnergy(s);
    const need = Number.isFinite(cost) && cost > 0 ? Math.round(cost) : 0;
    if (s.p.energy < need) {
      note(s, 'Estás agotado. Descansa antes de seguir.');
      return false;
    }
    s.p.energy = Math.max(0, s.p.energy - need);
    return true;
  }

  function restoreEnergy(s, amount) {
    const before = clampEnergy(s);
    const add = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 0;
    s.p.energy = Math.min(s.p.maxEnergy, before + add);
    return s.p.energy - before;
  }

  Sys.energyStatus = s => {
    const energy = clampEnergy(s);
    const max = s.p.maxEnergy;
    const pct = Math.round((energy / max) * 100);
    return {
      energy,
      max,
      pct,
      tired: pct <= 25,
      exhausted: energy <= 0 || pct <= 10
    };
  };

  // ---------- Objetos (via Castillo.Uid) ----------
  function isUniqueItem(itemId) {
    const def = D.items[itemId];
    return Boolean((Uid && typeof Uid.isUnique === 'function' && Uid.isUnique(itemId)) || (def && def.unique));
  }

  function hasUniqueItem(s, itemId) {
    if (!isUniqueItem(itemId)) return false;
    if (Uid && typeof Uid.hasUnique === 'function') return Uid.hasUnique(s, itemId);
    const inInv = Array.isArray(s.inv) && s.inv.some(x => x && x.item === itemId);
    const inVault = isPlainObj(s.vault) && Array.isArray(s.vault.items) && s.vault.items.some(x => x && x.item === itemId);
    return inInv || inVault;
  }

  function grantItem(s, itemId, origin, opts = {}) {
    if (!s || !Array.isArray(s.inv) || !D.items[itemId]) return null;
    if (hasUniqueItem(s, itemId)) return null;
    const label = typeof origin === 'string' && origin.trim() ? origin.trim() : 'Desconocido';
    let instance;
    if (Uid && typeof Uid.createItem === 'function') {
      instance = Uid.createItem(s, itemId, { origin: label });
    } else {
      const next = Number.isSafeInteger(s.nextUid) && s.nextUid >= 1 ? s.nextUid : 1;
      s.nextUid = next + 1;
      instance = { uid: next, item: itemId, origin: label };
    }
    if (!instance) return null;
    const target = opts.toVault && isPlainObj(s.vault) && Array.isArray(s.vault.items) ? s.vault.items : s.inv;
    target.push(instance);
    return instance;
  }
  Sys.grantItem = grantItem;

  Sys.useItem = (s, uid) => {
    if (!s || !Array.isArray(s.inv)) return false;
    const id = Number(uid);
    const idx = s.inv.findIndex(x => x && x.uid === id);
    if (idx < 0) return false;
    const it = s.inv[idx], def = D.items[it.item];
    if (!def) return false;
    if (isUniqueItem(it.item)) {
      note(s, `${def.name} es un objeto único y no se puede consumir.`);
      return false;
    }
    const gain = CONSUMABLE_ENERGY[it.item];
    if (!gain) {
      note(s, `${def.name} no se puede usar directamente ahora.`);
      return false;
    }
    s.inv.splice(idx, 1);
    const recovered = restoreEnergy(s, gain);
    note(s, `Usaste ${def.name} (+${recovered}⚡).`);
    return true;
  };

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
    if (!n) return;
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
    if (!n) return false;
    const numUid = Number(uid);
    const idx = s.inv.findIndex(x => x && x.uid === numUid);
    if (idx < 0) return false;
    const it = s.inv[idx], def = D.items[it.item];
    if (!def) return false;
    if (isUniqueItem(it.item)) {
      note(s, 'Los objetos únicos no se pueden regalar.');
      return false;
    }
    if (Sys.npcLocation(id, i) !== s.p.location) {
      note(s, `${n.name} no está aquí ahora.`);
      return false;
    }
    if (r.gifted === i.day) {
      note(s, `${n.name} ya recibió un regalo hoy.`);
      return false;
    }
    s.inv.splice(idx, 1);
    r.gifted = i.day;
    const liked = n.likes.includes(it.item);
    relate(s, id, liked ? 6 : 2, `Me regaló ${def.name}`);
    note(s, `Regalaste ${def.name} a ${n.name}${liked ? ' (le encantó)' : ''}.`);
    return true;
  };

  Sys.sendOwl = (s, id, text) => {
    const t = (text || '').trim();
    if (!t || !D.npcs[id]) return false;
    s.owls.push({ to: id, at: s.t + 60 + Math.floor(Math.random() * 120), text: t.slice(0, 300) });
    note(s, `Lechuza enviada a ${D.npcs[id].name}.`);
    return true;
  };

  function deliverOwl(s, o) {
    const n = D.npcs[o.to];
    if (!n) return;
    const i = info(o.at), r = getRel(s, o.to);
    relate(s, o.to, 1, 'Recibí una carta tuya');
    s.inbox.unshift({ from: n.name, day: i.day, text: rnd(n.replies) });
    if (r.aff >= 20 && Math.random() < 0.35) {
      const candidates = n.likes.filter(itemId => D.items[itemId] && !hasUniqueItem(s, itemId));
      if (candidates.length) {
        const item = rnd(candidates);
        if (grantItem(s, item, `Regalo de ${n.name}`)) {
          s.inbox.unshift({ from: n.name, day: i.day, text: `Te envié ${D.items[item].name}.` });
        }
      }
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
      const sec = hidden[0], day = info(s.t).day, L = ensureLedger(s);
      s.p.secrets.push(sec.id);
      if (sec.reward && M.isValidAmount(sec.reward.knuts)) {
        L.income('personal', sec.reward.knuts, `Hallazgo: ${sec.name}`, day, 'hallazgo');
      }
      if (sec.reward && sec.reward.item) {
        grantItem(s, sec.reward.item, `Hallazgo: ${sec.name}`);
      }
      note(s, `Revelio descubre: ${sec.name}.`);
    } else {
      note(s, 'Revelio no reveló nada. Practica más.');
    }
  };

  // ---------- Economía ----------
  Sys.buy = (s, item) => {
    const def = D.items[item], day = info(s.t).day, L = ensureLedger(s);
    if (!def || isUniqueItem(item) || !M.isValidAmount(def.price)) return false;
    if (!(D.places[s.p.location].shop || []).includes(item)) {
      note(s, 'Aquí no venden eso.');
      return false;
    }
    if (L.bal('personal') < def.price || !L.expense('personal', def.price, `Compra: ${def.name}`, day, 'compra')) {
      note(s, 'No tienes dinero suficiente.');
      return false;
    }
    const created = grantItem(s, item, `Comprado en ${D.places[s.p.location].name}`);
    if (!created) {
      L.income('personal', def.price, `Reembolso: ${def.name}`, day, 'ingreso');
      note(s, `No se pudo añadir ${def.name} al inventario.`);
      return false;
    }
    note(s, `Compraste ${def.name} por ${M.fmt(def.price)}.`);
    return true;
  };

  Sys.sell = (s, uid) => {
    const numUid = Number(uid), L = ensureLedger(s);
    const idx = s.inv.findIndex(x => x && x.uid === numUid);
    if (idx < 0) return false;
    const it = s.inv[idx], def = D.items[it.item];
    if (!def) return false;
    if (isUniqueItem(it.item)) {
      note(s, 'Los objetos únicos no se venden.');
      return false;
    }
    const price = Math.floor(def.price / 2), day = info(s.t).day;
    if (!M.isValidAmount(price)) {
      note(s, `${def.name} no tiene valor de venta.`);
      return false;
    }
    if (!L.income('personal', price, `Venta: ${def.name}`, day, 'venta')) return false;
    s.inv.splice(idx, 1);
    note(s, `Vendiste ${def.name} por ${M.fmt(price)}.`);
    return true;
  };

  Sys.transfer = (s, from, to, knuts, desc) => {
    const L = ensureLedger(s), day = info(s.t).day;
    if (!M.isValidAmount(knuts)) {
      note(s, 'Importe inválido para transferir.');
      return false;
    }
    if (!L.transfer(from, to, knuts, desc, day)) {
      note(s, 'No se pudo realizar la transferencia (fondos insuficientes o cuentas inválidas).');
      return false;
    }
    note(s, `Transferencia de ${M.fmt(knuts)} de ${from} a ${to}.`);
    return true;
  };

  Sys.buyProperty = (s, pid) => {
    const pr = D.properties[pid], day = info(s.t).day, L = ensureLedger(s);
    if (!pr || !M.isValidAmount(pr.price)) return false;
    if (s.p.year < pr.minYear) {
      note(s, `Esa propiedad requiere año ${pr.minYear}.`);
      return false;
    }
    if (s.props.some(p => p.id === pid)) {
      note(s, 'Ya tienes esa propiedad.');
      return false;
    }
    if (L.bal('personal') < pr.price || !L.expense('personal', pr.price, `Compra: ${pr.name}`, day, 'compra de propiedad')) {
      note(s, 'No tienes dinero suficiente para esa propiedad.');
      return false;
    }
    s.props.push({ id: pid, status: 'ok', boughtDay: day });
    note(s, `Compraste ${pr.name} por ${M.fmt(pr.price)}.`);
    return true;
  };

  function weekly(s, i) {
    const L = ensureLedger(s), sc = ensureSchool(s);
    if (M.isValidAmount(ALLOWANCE)) {
      L.income('personal', ALLOWANCE, 'Asignación semanal', i.day, 'asignación');
    }
    for (const p of s.props) {
      const pr = D.properties[p.id];
      if (!pr) continue;
      if (M.isValidAmount(pr.income)) {
        L.income('personal', pr.income, `Ingresos: ${pr.name}`, i.day, 'ingreso');
      }
      if (!M.isValidAmount(pr.upkeep) || L.expense('personal', pr.upkeep, `Mantenimiento: ${pr.name}`, i.day, 'gasto')) {
        p.status = 'ok';
      } else {
        p.status = 'impagada';
        s.p.rep -= 2;
        L.addDebt('Administración', pr.upkeep, `Mantenimiento impagado: ${pr.name}`, i.day);
        recordSchoolEvent(sc, i.day, 'deuda_propiedad', `Mantenimiento impagado: ${pr.name}`, pr.upkeep);
        note(s, `No pudiste pagar el mantenimiento de ${pr.name} (${M.fmt(pr.upkeep)}). Queda registrado como deuda.`);
      }
    }
  }

  // ---------- Calendario escolar, puntos de casa y consecuencias ----------
  Sys.scheduleForDay = wdOrInfo => {
    const wd = isPlainObj(wdOrInfo) ? wdOrInfo.wd : Number(wdOrInfo);
    if (!Number.isInteger(wd) || wd < 0 || wd > 6) return [];
    return D.timetable
      .filter(c => c.d.includes(wd))
      .slice()
      .sort((a, b) => a.from - b.from);
  };

  Sys.currentClass = tOrInfo => {
    const i = isPlainObj(tOrInfo) ? tOrInfo : info(tOrInfo);
    return D.timetable.find(c => c.d.includes(i.wd) && i.hour >= c.from && i.hour < c.to) || null;
  };

  Sys.nextClass = tOrInfo => {
    const i = isPlainObj(tOrInfo) ? tOrInfo : info(tOrInfo);
    const nowMin = i.hour * 60 + i.min;
    for (let offset = 0; offset < 7; offset++) {
      const wd = (i.wd + offset) % 7;
      const slots = Sys.scheduleForDay(wd);
      for (const slot of slots) {
        const startMin = slot.from * 60;
        if (offset === 0 && startMin <= nowMin) continue;
        return Object.assign({}, slot, {
          dayOffset: offset,
          inMinutes: offset * 1440 + (startMin - nowMin)
        });
      }
    }
    return null;
  };

  Sys.calendarInfo = sOrT => {
    const t = isPlainObj(sOrT) ? sOrT.t : Number(sOrT);
    const i = info(Number.isFinite(t) && t >= 0 ? t : 0);
    return Object.assign({}, i, {
      week: Math.floor((i.day - 1) / 7) + 1,
      isSchoolDay: !i.weekend,
      todayClasses: Sys.scheduleForDay(i),
      currentClass: Sys.currentClass(i),
      nextClass: Sys.nextClass(i)
    });
  };

  Sys.schoolStatus = s => {
    const sc = ensureSchool(s);
    const total = (s.p.asist || 0) + (s.p.faltas || 0);
    return {
      asist: s.p.asist || 0,
      faltas: s.p.faltas || 0,
      rate: total > 0 ? Math.round((s.p.asist / total) * 100) : 100,
      streak: sc.streak,
      missStreak: sc.missStreak,
      warnings: sc.warnings,
      detentions: sc.detentions,
      completedDetentions: sc.completedDetentions,
      honors: sc.honors,
      housePoints: (s.houses && s.houses[s.p.house]) || 0,
      bySubject: sc.bySubject,
      history: sc.history
    };
  };

  Sys.awardHousePoints = (s, delta, reason) => {
    if (!s || !s.p || !s.p.house || !Number.isFinite(delta)) return 0;
    const house = s.p.house;
    const d = Math.round(delta);
    if (!d) return 0;
    const before = Number.isFinite(s.houses[house]) ? s.houses[house] : 0;
    const after = Math.max(0, before + d);
    const applied = after - before;
    s.houses[house] = after;
    const sc = ensureSchool(s);
    recordSchoolEvent(sc, info(s.t).day, applied >= 0 ? 'puntos_ganados' : 'puntos_perdidos', reason || house, applied);
    return applied;
  };

  Sys.serveDetention = s => {
    const sc = ensureSchool(s);
    if (sc.detentions <= 0) {
      note(s, 'No tienes castigos pendientes.');
      return false;
    }
    if (!spendEnergy(s, 15)) return false;
    const day = info(s.t).day;
    advance(s, 60);
    sc.detentions--;
    sc.completedDetentions++;
    sc.missStreak = 0;
    s.p.rep += 2;
    recordSchoolEvent(sc, day, 'castigo_cumplido', 'Cumpliste un castigo escolar.', -1);
    note(s, `Cumpliste tu castigo escolar (+2 reputación). Castigos pendientes: ${sc.detentions}.`);
    return true;
  };

  function finishClass(s, c, now, opts = {}) {
    const sc = ensureSchool(s);
    const key = `${now.day}:${c.subject}:${c.to}`;
    if (sc.resolved[key]) return;

    if (opts.offline) {
      markResolved(sc, key, 'offline');
      if (opts.stats) opts.stats.skippedClasses++;
      return;
    }

    const stats = subjectStats(sc, c.subject);
    if (s.p.location === c.at) {
      s.p.asist = (s.p.asist || 0) + 1;
      s.p.xp = (s.p.xp || 0) + 5;
      stats.asist++;
      sc.streak++;
      sc.missStreak = 0;
      clampEnergy(s);
      s.p.energy = Math.max(0, s.p.energy - 8);
      const pts = Sys.awardHousePoints(s, 1, `Asistencia a ${c.subject}`);
      markResolved(sc, key, 'asist');
      recordSchoolEvent(sc, now.day, 'asistencia', c.subject, pts);
      note(s, `Asististe a ${c.subject}. +5 XP y +${pts} punto para ${s.p.house}.`);

      if (sc.streak > 0 && sc.streak % 5 === 0) {
        sc.honors++;
        s.p.rep += 2;
        const bonus = Sys.awardHousePoints(s, 5, `Racha de ${sc.streak} asistencias`);
        recordSchoolEvent(sc, now.day, 'mencion', `Racha de ${sc.streak} clases seguidas`, bonus);
        note(s, `Reconocimiento escolar: ${sc.streak} clases seguidas (+${bonus} puntos para ${s.p.house}, +2 rep).`);
      }
      return;
    }

    // Falta de asistencia y consecuencias persistentes escalonadas
    s.p.faltas = (s.p.faltas || 0) + 1;
    s.p.rep = (s.p.rep || 0) - 1;
    stats.faltas++;
    sc.missStreak++;
    sc.streak = 0;
    markResolved(sc, key, 'falta');
    recordSchoolEvent(sc, now.day, 'falta', c.subject, -1);
    note(s, `Faltaste a ${c.subject}.`);

    if (sc.missStreak >= 2) {
      const lost = Sys.awardHousePoints(s, -2, `Faltas reiteradas (${sc.missStreak})`);
      if (lost < 0) note(s, `Tu casa pierde ${Math.abs(lost)} puntos por inasistencia reiterada.`);
    }

    if (sc.missStreak % 3 === 0) {
      sc.warnings++;
      s.p.rep -= 2;
      recordSchoolEvent(sc, now.day, 'amonestacion', `Amonestación #${sc.warnings} por inasistencias`, -2);
      s.inbox.unshift({
        from: 'Dirección del Castillo',
        day: now.day,
        text: `Has acumulado ${sc.missStreak} faltas seguidas. Recibes una amonestación formal (#${sc.warnings}).`
      });
      note(s, `Recibiste una amonestación formal (#${sc.warnings}) por inasistencias.`);
    }

    if (sc.missStreak === 5 || (sc.missStreak % 3 === 0 && sc.warnings >= 2)) {
      sc.detentions++;
      const lost = Sys.awardHousePoints(s, -5, 'Castigo escolar por faltas');
      recordSchoolEvent(sc, now.day, 'castigo', `Castigo asignado (pendientes: ${sc.detentions})`, lost);
      s.inbox.unshift({
        from: 'Dirección del Castillo',
        day: now.day,
        text: `Debido a tus faltas reiteradas, se te asignó un castigo escolar. Pendientes: ${sc.detentions}.`
      });
      note(s, `Se te asignó un castigo escolar (pendientes: ${sc.detentions}).`);
    }
  }

  // ---------- Tiempo y mundo ----------
  Sys.setPaused = (s, paused) => {
    if (!s) return false;
    s.paused = Boolean(paused);
    return s.paused;
  };

  Sys.togglePause = s => Sys.setPaused(s, !(s && s.paused));

  Sys.setSpeed = (s, speed) => {
    if (!s) return 1;
    const valid = normalizeSpeed(speed);
    s.speed = valid;
    s.paused = false;
    return valid;
  };

  function newDay(s, i) {
    if (i.year > s.p.year) {
      s.p.year = i.year;
      note(s, `Comienza el año ${i.year}. Tu libertad aumenta.`);
    }
    if (i.wd === 0) weekly(s, i);
  }

  // Avanza el mundo un tramo (<= STEP_MAX min). Es el único punto donde ocurren eventos del tiempo.
  function step(s, mins, opts = {}) {
    const before = info(s.t);
    s.t += mins;
    const now = info(s.t);
    const sc = ensureSchool(s);

    if (now.day !== before.day) newDay(s, now, opts);

    const bm = before.hour * 60 + before.min;
    const nm = now.hour * 60 + now.min;

    if (before.day === now.day && bm < 8 * 60 && nm >= 8 * 60 && sc.lastInitDay !== now.day) {
      sc.lastInitDay = now.day;
      npcInitiative(s, now);
    }

    if (before.day === now.day) {
      for (const c of D.timetable) {
        if (!c.d.includes(now.wd)) continue;
        if (bm < c.to * 60 && nm >= c.to * 60) finishClass(s, c, now, opts);
      }
    }

    s.owls = s.owls.filter(o => {
      if (o.at > s.t) return true;
      deliverOwl(s, o);
      return false;
    });
  }

  function advance(s, mins, opts = {}) {
    if (!s || !Number.isFinite(mins) || mins <= 0) return 0;
    let remaining = Math.floor(mins);
    let total = 0;
    while (remaining > 0) {
      const chunk = Math.min(STEP_MAX, remaining);
      step(s, chunk, opts);
      remaining -= chunk;
      total += chunk;
    }
    return total;
  }
  Sys.advance = advance;

  Sys.tick = s => {
    if (!s || s.paused) return 0;
    return advance(s, STEP_MAX * normalizeSpeed(s.speed));
  };

  Sys.travel = (s, to) => {
    const pl = D.places[to], cur = D.places[s.p.location];
    if (!pl || !cur || !cur.links.includes(to)) return note(s, 'No hay camino directo hasta allí.');
    if (s.p.year < (pl.minYear || 1)) return note(s, `Aún no puedes ir: se permite desde el año ${pl.minYear}.`);
    advance(s, pl.travel);
    s.p.location = to;
    note(s, `Llegaste a ${pl.name}.`);
  };

  Sys.rest = (s, mins = 30) => {
    const dur = Number.isFinite(mins) && mins > 0 ? Math.round(mins) : 30;
    advance(s, dur);
    const ratePer30 = s.p.location === 'dormitorio' ? 15 : (s.p.location === 'sala_comun' ? 12 : 10);
    const recovered = restoreEnergy(s, Math.round((dur / 30) * ratePer30));
    note(s, `Descansaste ${dur} min (+${recovered}⚡).`);
    return recovered;
  };

  Sys.sleep = s => {
    const i = info(s.t), mod = i.hour * 60 + i.min;
    const toWake = mod < 7 * 60 ? 7 * 60 - mod : 1440 - mod + 7 * 60;
    s.p.location = 'dormitorio';
    advance(s, toWake);
    clampEnergy(s);
    s.p.energy = s.p.maxEnergy;
    note(s, 'Dormiste. Energía al máximo.');
    return toWake;
  };

  // Tiempo transcurrido sin jugar: 1 minuto de juego por cada minuto real, con tope e idempotencia.
  Sys.catchUp = (s, nowMs = Date.now()) => {
    if (!s) return 0;
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    if (s.paused) {
      s.savedAt = now;
      return 0;
    }
    const savedAt = Number.isFinite(s.savedAt) && s.savedAt > 0 ? s.savedAt : now;
    const realMin = Math.max(0, Math.floor((now - savedAt) / 60000));
    const capped = realMin > OFFLINE_CAP;
    const mins = Math.min(realMin, OFFLINE_CAP);
    s.savedAt = now;

    if (mins < 1) return 0;

    const stats = { skippedClasses: 0 };
    advance(s, mins, { offline: true, stats });
    const energyRecovered = restoreEnergy(s, Math.floor(mins / OFFLINE_MIN_PER_ENERGY));
    s.p.lastOffline = {
      at: now,
      mins,
      capped,
      skippedClasses: stats.skippedClasses,
      energyRecovered
    };
    if (capped) {
      note(s, 'El avance sin conexión alcanzó el tope máximo de 7 días.');
    }
    return mins;
  };
})(window);
