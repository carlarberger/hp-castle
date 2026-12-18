/* core.js — dinero, libro mayor, reloj, estado versionado y guardado. Sin dependencias. */
(function (w) {
  const C = (w.Castillo = w.Castillo || {});
  const KS = 29, SG = 17, KG = KS * SG; // 1 Galleon = 17 Sickles = 493 Knuts
  const SCHEMA_VERSION = 2;
  const KEY = 'el-castillo-v1';
  const BACKUP_KEY = 'el-castillo-backup-v1';

  C.SCHEMA_VERSION = SCHEMA_VERSION;

  const isPlainObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const isValidAccount = a => typeof a === 'string' && a.trim().length > 0;
  const isPositiveKnuts = a => typeof a === 'number' && Number.isSafeInteger(a) && a > 0;

  // ---------- Motor monetario interno en Knuts ----------
  C.Money = {
    KG, KS, SG,
    isValidAmount: isPositiveKnuts,
    toKnuts(galleons = 0, sickles = 0, knuts = 0) {
      let g = galleons, s = sickles, k = knuts;
      if (isPlainObj(galleons)) {
        g = galleons.galleons ?? galleons.g ?? 0;
        s = galleons.sickles ?? galleons.s ?? 0;
        k = galleons.knuts ?? galleons.k ?? 0;
      }
      if (!Number.isFinite(g) || !Number.isFinite(s) || !Number.isFinite(k)) return NaN;
      return Math.round(g * KG + s * KS + k);
    },
    fromKnuts(k) {
      const total = Number.isFinite(k) ? Math.round(k) : 0;
      const sign = total < 0 ? -1 : 1;
      const abs = Math.abs(total);
      const galleons = Math.floor(abs / KG);
      const rem = abs % KG;
      return {
        galleons,
        sickles: Math.floor(rem / KS),
        knuts: rem % KS,
        total,
        sign
      };
    },
    fmt(k, opts = {}) {
      const raw = Number.isFinite(k) ? Math.round(k) : 0;
      const val = opts.allowNegative ? raw : Math.max(0, raw);
      const { galleons, sickles, knuts, sign } = this.fromKnuts(val);
      const prefix = opts.allowNegative && sign < 0 ? '-' : '';
      if (opts.long || opts.style === 'long') {
        const parts = [
          [galleons, 'Galleon', 'Galleons'],
          [sickles, 'Sickle', 'Sickles'],
          [knuts, 'Knut', 'Knuts']
        ]
          .filter(([n]) => !opts.compact || n > 0)
          .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
        return prefix + (parts.length ? parts.join(', ') : '0 Knuts');
      }
      if (opts.compact) {
        const parts = [];
        if (galleons > 0) parts.push(`${galleons} G`);
        if (sickles > 0) parts.push(`${sickles} S`);
        if (knuts > 0) parts.push(`${knuts} K`);
        return prefix + (parts.length ? parts.join(' · ') : '0 K');
      }
      return `${prefix}${galleons} G · ${sickles} S · ${knuts} K`;
    },
    fmtLong(k, opts = {}) {
      return this.fmt(k, Object.assign({}, opts, { long: true }));
    }
  };

  // ---------- Tipos de transacción y libro mayor ----------
  const TX_TYPES = Object.freeze([
    'ingreso', 'gasto', 'compra', 'venta',
    'deuda', 'préstamo', 'herencia', 'transferencia'
  ]);
  const TX_TYPE_SET = new Set(TX_TYPES);
  const TX_ALIASES = Object.freeze({
    hallazgo: 'ingreso',
    asignación: 'ingreso',
    asignacion: 'ingreso',
    'compra de propiedad': 'compra',
    'pago de deuda': 'deuda',
    prestamo: 'préstamo'
  });
  const INCOME_TYPES = new Set(['ingreso', 'venta', 'herencia']);
  const EXPENSE_TYPES = new Set(['gasto', 'compra', 'deuda']);

  function normalizeTxType(type) {
    if (typeof type !== 'string') return { type: null, subtype: null };
    const raw = type.trim();
    if (!raw) return { type: null, subtype: null };
    if (TX_TYPE_SET.has(raw)) return { type: raw, subtype: null };
    const lower = raw.toLowerCase();
    if (TX_TYPE_SET.has(lower)) return { type: lower, subtype: null };
    if (TX_ALIASES[lower]) return { type: TX_ALIASES[lower], subtype: raw };
    return { type: null, subtype: null };
  }

  function inferLegacyTxType(entry) {
    const raw = typeof entry.type === 'string' ? entry.type.trim() : '';
    const norm = normalizeTxType(raw);
    if (norm.type) return norm;
    if (entry.from && entry.to) return { type: 'transferencia', subtype: raw || null };
    if (entry.from && !entry.to) return { type: 'gasto', subtype: raw || null };
    return { type: 'ingreso', subtype: raw || null };
  }

  C.TX_TYPES = TX_TYPES;

  // Libro mayor: ninguna cuenta queda en negativo arbitrario y cada movimiento es tipado.
  class Ledger {
    constructor(d = {}) {
      const src = isPlainObj(d) ? d : {};
      this.accounts = { personal: 0 };
      if (isPlainObj(src.accounts)) {
        for (const [acc, val] of Object.entries(src.accounts)) {
          if (!isValidAccount(acc)) continue;
          const n = Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
          this.accounts[acc.trim()] = n;
        }
      }

      let maxId = 0;
      this.debts = [];
      if (Array.isArray(src.debts)) {
        for (const item of src.debts) {
          if (!isPlainObj(item)) continue;
          const remaining = Number.isFinite(item.remaining) ? Math.max(0, Math.round(item.remaining)) : 0;
          if (remaining <= 0) continue;
          const id = Number.isSafeInteger(item.id) && item.id > 0 ? item.id : ++maxId;
          if (id > maxId) maxId = id;
          this.debts.push({
            id,
            creditor: typeof item.creditor === 'string' && item.creditor.trim() ? item.creditor : 'Acreedor',
            remaining,
            desc: typeof item.desc === 'string' ? item.desc : '',
            day: Number.isFinite(item.day) ? item.day : 1
          });
        }
      }

      this.tx = [];
      if (Array.isArray(src.tx)) {
        for (const item of src.tx.slice(-300)) {
          if (!isPlainObj(item)) continue;
          const amount = Number.isFinite(item.amount) ? Math.max(0, Math.round(item.amount)) : 0;
          if (amount <= 0) continue;
          const id = Number.isSafeInteger(item.id) && item.id > 0 ? item.id : ++maxId;
          if (id > maxId) maxId = id;
          const norm = inferLegacyTxType(item);
          const row = {
            id,
            type: norm.type,
            amount,
            from: typeof item.from === 'string' ? item.from : null,
            to: typeof item.to === 'string' ? item.to : null,
            desc: typeof item.desc === 'string' ? item.desc : '',
            day: Number.isFinite(item.day) ? item.day : 1
          };
          const subtype = typeof item.subtype === 'string' && item.subtype.trim() ? item.subtype : norm.subtype;
          if (subtype) row.subtype = subtype;
          this.tx.push(row);
        }
      }

      const rawSeq = Number.isSafeInteger(src.seq) && src.seq > 0 ? src.seq : 1;
      this.seq = Math.max(rawSeq, maxId + 1);
    }

    bal(a) {
      return isValidAccount(a) ? (this.accounts[a.trim()] || 0) : 0;
    }

    _log(type, amount, from, to, desc, day, subtype) {
      const row = {
        id: this.seq++,
        type,
        amount,
        from: from || null,
        to: to || null,
        desc: typeof desc === 'string' ? desc : '',
        day: Number.isFinite(day) ? day : 1
      };
      if (subtype) row.subtype = subtype;
      this.tx.push(row);
      while (this.tx.length > 300) this.tx.shift();
      return row;
    }

    income(acc, amt, desc, day, type = 'ingreso') {
      if (!isValidAccount(acc) || !isPositiveKnuts(amt)) return false;
      const norm = normalizeTxType(type);
      if (!norm.type || !INCOME_TYPES.has(norm.type)) return false;
      const key = acc.trim();
      this.accounts[key] = this.bal(key) + amt;
      this._log(norm.type, amt, null, key, desc, day, norm.subtype);
      return true;
    }

    inherit(acc, amt, source, desc, day) {
      if (!isValidAccount(acc) || !isPositiveKnuts(amt)) return false;
      const key = acc.trim();
      this.accounts[key] = this.bal(key) + amt;
      this._log('herencia', amt, source || 'Herencia familiar', key, desc || 'Herencia recibida', day);
      return true;
    }

    expense(acc, amt, desc, day, type = 'gasto') {
      if (!isValidAccount(acc) || !isPositiveKnuts(amt)) return false;
      const key = acc.trim();
      if (this.bal(key) < amt) return false;
      const norm = normalizeTxType(type);
      if (!norm.type || !EXPENSE_TYPES.has(norm.type)) return false;
      this.accounts[key] = this.bal(key) - amt;
      this._log(norm.type, amt, key, null, desc, day, norm.subtype);
      return true;
    }

    transfer(from, to, amt, desc, day) {
      if (!isValidAccount(from) || !isValidAccount(to) || !isPositiveKnuts(amt)) return false;
      const src = from.trim(), dst = to.trim();
      if (src === dst || this.bal(src) < amt) return false;
      this.accounts[src] = this.bal(src) - amt;
      this.accounts[dst] = this.bal(dst) + amt;
      this._log('transferencia', amt, src, dst, desc || `Transferencia ${src} → ${dst}`, day);
      return true;
    }

    borrow(acc, amt, creditor, desc, day) {
      if (!isValidAccount(acc) || !isPositiveKnuts(amt)) return false;
      const key = acc.trim();
      const who = typeof creditor === 'string' && creditor.trim() ? creditor.trim() : 'Acreedor';
      const label = typeof desc === 'string' && desc.trim() ? desc : 'Préstamo';
      this.accounts[key] = this.bal(key) + amt;
      this.debts.push({ id: this.seq++, creditor: who, remaining: amt, desc: label, day: Number.isFinite(day) ? day : 1 });
      this._log('préstamo', amt, who, key, label, day);
      return true;
    }

    addDebt(creditor, amt, desc, day) {
      if (!isPositiveKnuts(amt)) return false;
      const who = typeof creditor === 'string' && creditor.trim() ? creditor.trim() : 'Acreedor';
      const label = typeof desc === 'string' && desc.trim() ? desc : 'Deuda registrada';
      this.debts.push({ id: this.seq++, creditor: who, remaining: amt, desc: label, day: Number.isFinite(day) ? day : 1 });
      this._log('deuda', amt, null, who, label, day, 'registro de deuda');
      return true;
    }

    payDebt(acc, id, amt, day) {
      if (!isValidAccount(acc) || typeof amt !== 'number' || !Number.isFinite(amt) || amt <= 0) return false;
      const key = acc.trim();
      const d = this.debts.find(x => x.id === id);
      const pay = d ? Math.floor(Math.min(amt, d.remaining, this.bal(key))) : 0;
      if (pay <= 0) return false;
      this.accounts[key] = this.bal(key) - pay;
      d.remaining -= pay;
      if (d.remaining === 0) this.debts = this.debts.filter(x => x !== d);
      this._log('deuda', pay, key, d.creditor, d.desc, day, 'pago de deuda');
      return true;
    }

    record(entry) {
      if (!isPlainObj(entry)) return false;
      const norm = normalizeTxType(entry.type);
      if (!norm.type) return false;
      const amt = entry.amount;
      const desc = entry.desc;
      const day = entry.day;
      switch (norm.type) {
        case 'ingreso':
        case 'venta':
          return this.income(entry.account || entry.to, amt, desc, day, norm.type);
        case 'herencia':
          return this.inherit(entry.account || entry.to, amt, entry.source || entry.from, desc, day);
        case 'gasto':
        case 'compra':
          return this.expense(entry.account || entry.from, amt, desc, day, norm.type);
        case 'transferencia':
          return this.transfer(entry.from, entry.to, amt, desc, day);
        case 'préstamo':
          return this.borrow(entry.account || entry.to, amt, entry.creditor || entry.from, desc, day);
        case 'deuda':
          if (entry.debtId != null) return this.payDebt(entry.account || entry.from, entry.debtId, amt, day);
          return this.addDebt(entry.creditor || entry.to, amt, desc, day);
        default:
          return false;
      }
    }

    totalDebt() {
      return this.debts.reduce((s, d) => s + d.remaining, 0);
    }

    toJSON() {
      return {
        accounts: Object.assign({}, this.accounts),
        debts: this.debts.map(d => Object.assign({}, d)),
        tx: this.tx.map(t => Object.assign({}, t)),
        seq: this.seq
      };
    }
  }
  Ledger.TX_TYPES = TX_TYPES;
  Ledger.normalizeType = normalizeTxType;
  C.Ledger = Ledger;

  // ---------- Reloj ----------
  // t = minutos desde el día 1 (lunes) a las 00:00. Año escolar = 360 días.
  const MESES = ['Septiembre','Octubre','Noviembre','Diciembre','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto'];
  const ESTACIONES = ['Otoño','Otoño','Otoño','Invierno','Invierno','Invierno','Primavera','Primavera','Primavera','Verano','Verano','Verano'];
  const DIAS = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
  const p2 = n => String(n).padStart(2, '0');
  C.Clock = {
    info(t) {
      const day = Math.floor(t / 1440) + 1, mod = t % 1440;
      const hour = Math.floor(mod / 60), min = mod % 60;
      const wd = (day - 1) % 7, mi = Math.floor((day - 1) / 30) % 12, dom = ((day - 1) % 30) + 1;
      return {
        day, hour, min, wd, weekend: wd >= 5,
        year: Math.floor((day - 1) / 360) + 1,
        mes: MESES[mi], estacion: ESTACIONES[mi],
        label: `${DIAS[wd]} ${dom} de ${MESES[mi]} · ${p2(hour)}:${p2(min)}`
      };
    }
  };

  C.note = function (s, text) {
    if (!s || !Array.isArray(s.log)) return;
    s.log.unshift({ t: s.t, text });
    if (s.log.length > 120) s.log.pop();
  };

  // ---------- Plantilla base y sincronización de UIDs ----------
  function getVaultDefaults() {
    const tpl = C.DATA && isPlainObj(C.DATA.vaultTemplate) ? C.DATA.vaultTemplate : null;
    return {
      id: (tpl && tpl.id) || 'boveda_familiar',
      account: (tpl && tpl.account) || 'boveda_familiar',
      name: (tpl && tpl.name) || 'Bóveda familiar (plantilla)',
      number: (tpl && tpl.number) || 'TMP-000',
      canonical: false,
      initialPersonalKnuts: tpl && Number.isSafeInteger(tpl.initialPersonalKnuts) && tpl.initialPersonalKnuts >= 0 ? tpl.initialPersonalKnuts : 20 * KG,
      initialVaultKnuts: tpl && Number.isSafeInteger(tpl.initialVaultKnuts) && tpl.initialVaultKnuts >= 0 ? tpl.initialVaultKnuts : 50 * KG,
      initialItems: tpl && Array.isArray(tpl.initialItems)
        ? tpl.initialItems.map(x => Object.assign({}, x))
        : [{ item: 'medallon', origin: 'Herencia familiar', location: 'inv' }],
      vaultItems: tpl && Array.isArray(tpl.vaultItems) ? tpl.vaultItems.map(x => Object.assign({}, x)) : [],
      notes: (tpl && tpl.notes) || 'Plantilla inicial no canónica.'
    };
  }

  function syncUidsFallback(s) {
    const itemsDef = C.DATA && isPlainObj(C.DATA.items) ? C.DATA.items : {};
    const seenUids = new Set();
    const seenUnique = new Set();
    let maxUid = 0;

    const cleanList = list => {
      if (!Array.isArray(list)) return [];
      const out = [];
      for (const entry of list) {
        if (!isPlainObj(entry) || typeof entry.item !== 'string' || !entry.item) continue;
        const isUnique = Boolean(itemsDef[entry.item] && itemsDef[entry.item].unique);
        if (isUnique && seenUnique.has(entry.item)) continue;
        if (isUnique) seenUnique.add(entry.item);
        const copy = Object.assign({}, entry);
        if (Number.isSafeInteger(copy.uid) && copy.uid > 0 && !seenUids.has(copy.uid)) {
          seenUids.add(copy.uid);
          if (copy.uid > maxUid) maxUid = copy.uid;
        } else {
          copy.uid = null;
        }
        out.push(copy);
      }
      return out;
    };

    s.inv = cleanList(s.inv);
    if (s.vault) s.vault.items = cleanList(s.vault.items);

    let cursor = Math.max(1, Number.isSafeInteger(s.nextUid) ? s.nextUid : 1, maxUid + 1);
    const assign = list => {
      for (const entry of list) {
        if (entry.uid == null) {
          while (seenUids.has(cursor)) cursor++;
          entry.uid = cursor;
          seenUids.add(cursor);
          if (cursor > maxUid) maxUid = cursor;
          cursor++;
        }
      }
    };
    assign(s.inv);
    if (s.vault) assign(s.vault.items);
    s.nextUid = Math.max(cursor, maxUid + 1);
    return s;
  }

  function syncUids(s) {
    if (C.Uid && typeof C.Uid.sync === 'function') {
      C.Uid.sync(s);
      return s;
    }
    return syncUidsFallback(s);
  }

  C.newGame = function (name, house) {
    const cleanName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 24) : 'Estudiante';
    const validHouses = ['Gryffindor', 'Slytherin', 'Ravenclaw', 'Hufflepuff'];
    const cleanHouse = validHouses.includes(house) ? house : 'Gryffindor';
    const vd = getVaultDefaults();

    const accounts = { personal: vd.initialPersonalKnuts };
    accounts[vd.account] = vd.initialVaultKnuts;

    const s = {
      schemaVersion: SCHEMA_VERSION,
      v: SCHEMA_VERSION,
      savedAt: Date.now(),
      t: 7 * 60 + 40,
      speed: 1,
      paused: false,
      p: {
        name: cleanName, house: cleanHouse, year: 1, energy: 100, maxEnergy: 100, xp: 0, rep: 0,
        asist: 0, faltas: 0, location: 'vestibulo',
        spells: { Lumos: 0, Alohomora: 0, Revelio: 0 }, secrets: []
      },
      houses: { Gryffindor: 0, Slytherin: 0, Ravenclaw: 0, Hufflepuff: 0 },
      ledger: new Ledger({ accounts }),
      vault: {
        id: vd.id,
        account: vd.account,
        name: vd.name,
        number: vd.number,
        canonical: false,
        items: [],
        notes: vd.notes
      },
      inv: [],
      props: [], owls: [], inbox: [], rel: {}, log: [], nextUid: 1
    };

    const seed = vd.initialItems.concat(vd.vaultItems.map(x => Object.assign({}, x, { location: 'vault' })));
    for (const entry of seed) {
      if (!entry || !entry.item) continue;
      const target = entry.location === 'vault' ? s.vault.items : s.inv;
      target.push({ uid: s.nextUid++, item: entry.item, origin: entry.origin || 'Herencia familiar' });
    }
    return syncUids(s);
  };

  // ---------- Migración segura de esquema ----------
  const MIGRATIONS = {
    // v1 -> v2: añade schemaVersion, bóveda familiar (plantilla no canónica) y libro mayor tipado.
    1(src) {
      const vd = getVaultDefaults();
      const ledger = isPlainObj(src.ledger) ? src.ledger : {};
      const accounts = isPlainObj(ledger.accounts) ? ledger.accounts : {};
      if (!Object.prototype.hasOwnProperty.call(accounts, 'personal')) accounts.personal = 0;
      if (!Object.prototype.hasOwnProperty.call(accounts, vd.account)) accounts[vd.account] = vd.initialVaultKnuts;
      ledger.accounts = accounts;
      src.ledger = ledger;
      if (!isPlainObj(src.vault)) {
        src.vault = {
          id: vd.id,
          account: vd.account,
          name: vd.name,
          number: vd.number,
          canonical: false,
          items: [],
          notes: vd.notes
        };
      }
      src.schemaVersion = 2;
      src.v = 2;
      return src;
    }
  };

  C.migrateState = function (raw) {
    if (!isPlainObj(raw)) return null;
    let cur;
    try {
      cur = JSON.parse(JSON.stringify(raw));
    } catch (e) {
      console.warn('No se pudo clonar el estado para migrar.', e);
      return null;
    }

    const from = Number.isInteger(cur.schemaVersion)
      ? cur.schemaVersion
      : (Number.isInteger(cur.v) ? cur.v : 1);

    if (from < 1 || from > SCHEMA_VERSION) {
      console.warn(`Versión de esquema no soportada: ${from} (actual: ${SCHEMA_VERSION}).`);
      return null;
    }

    let ver = from;
    while (ver < SCHEMA_VERSION) {
      const step = MIGRATIONS[ver];
      if (typeof step !== 'function') {
        console.warn(`Falta migración para el esquema v${ver}.`);
        return null;
      }
      cur = step(cur);
      if (!isPlainObj(cur)) return null;
      ver++;
    }

    const rawP = isPlainObj(cur.p) ? cur.p : {};
    const base = C.newGame(rawP.name, rawP.house);
    const vd = getVaultDefaults();

    const state = {
      schemaVersion: SCHEMA_VERSION,
      v: SCHEMA_VERSION,
      savedAt: Number.isFinite(cur.savedAt) && cur.savedAt > 0 ? cur.savedAt : Date.now(),
      t: Number.isFinite(cur.t) && cur.t >= 0 ? cur.t : base.t,
      speed: [1, 2, 4].includes(cur.speed) ? cur.speed : 1,
      paused: Boolean(cur.paused),
      p: Object.assign({}, base.p, rawP, {
        name: base.p.name,
        house: base.p.house,
        year: Number.isSafeInteger(rawP.year) && rawP.year >= 1 ? rawP.year : base.p.year,
        maxEnergy: Number.isFinite(rawP.maxEnergy) && rawP.maxEnergy > 0 ? rawP.maxEnergy : base.p.maxEnergy,
        energy: Number.isFinite(rawP.energy) ? Math.max(0, rawP.energy) : base.p.energy,
        xp: Number.isFinite(rawP.xp) ? rawP.xp : 0,
        rep: Number.isFinite(rawP.rep) ? rawP.rep : 0,
        asist: Number.isSafeInteger(rawP.asist) && rawP.asist >= 0 ? rawP.asist : 0,
        faltas: Number.isSafeInteger(rawP.faltas) && rawP.faltas >= 0 ? rawP.faltas : 0,
        location: typeof rawP.location === 'string' && rawP.location ? rawP.location : base.p.location,
        spells: Object.assign({}, base.p.spells, isPlainObj(rawP.spells) ? rawP.spells : {}),
        secrets: Array.isArray(rawP.secrets) ? rawP.secrets.filter(x => typeof x === 'string') : []
      }),
      houses: Object.assign({}, base.houses, isPlainObj(cur.houses) ? cur.houses : {}),
      ledger: new Ledger(cur.ledger),
      vault: Object.assign({}, base.vault, isPlainObj(cur.vault) ? cur.vault : {}, {
        account: isPlainObj(cur.vault) && isValidAccount(cur.vault.account) ? cur.vault.account.trim() : vd.account,
        canonical: false,
        items: isPlainObj(cur.vault) && Array.isArray(cur.vault.items) ? cur.vault.items : []
      }),
      inv: Array.isArray(cur.inv) ? cur.inv : [],
      props: Array.isArray(cur.props) ? cur.props : [],
      owls: Array.isArray(cur.owls) ? cur.owls : [],
      inbox: Array.isArray(cur.inbox) ? cur.inbox : [],
      rel: isPlainObj(cur.rel) ? cur.rel : {},
      log: Array.isArray(cur.log) ? cur.log : [],
      nextUid: Number.isSafeInteger(cur.nextUid) && cur.nextUid >= 1 ? cur.nextUid : 1
    };

    if (!Object.prototype.hasOwnProperty.call(state.ledger.accounts, state.vault.account)) {
      state.ledger.accounts[state.vault.account] = vd.initialVaultKnuts;
    }

    if (from !== SCHEMA_VERSION) {
      state.meta = Object.assign({}, isPlainObj(cur.meta) ? cur.meta : {}, {
        migratedFrom: from,
        migratedAt: Date.now()
      });
    } else if (isPlainObj(cur.meta)) {
      state.meta = cur.meta;
    }

    return syncUids(state);
  };

  C.Store = {
    KEY,
    BACKUP_KEY,
    save(s) {
      if (!isPlainObj(s)) return false;
      s.schemaVersion = SCHEMA_VERSION;
      s.v = SCHEMA_VERSION;
      s.savedAt = Date.now();
      try {
        localStorage.setItem(KEY, JSON.stringify(s));
        return true;
      } catch (e) {
        console.warn('No se pudo guardar la partida.', e);
        return false;
      }
    },
    load() {
      let raw;
      try {
        raw = localStorage.getItem(KEY);
      } catch (e) {
        console.warn('No se pudo leer localStorage.', e);
        return null;
      }
      if (!raw) return null;

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        console.warn('La partida guardada está corrupta y no se pudo leer.', e);
        return null;
      }

      const from = isPlainObj(parsed)
        ? (Number.isInteger(parsed.schemaVersion) ? parsed.schemaVersion : (Number.isInteger(parsed.v) ? parsed.v : 1))
        : 0;
      if (from >= 1 && from < SCHEMA_VERSION) {
        try {
          if (!localStorage.getItem(BACKUP_KEY)) localStorage.setItem(BACKUP_KEY, raw);
        } catch (_) {
          // Ignorar errores de cuota al crear respaldo previo a la migración.
        }
      }

      return C.migrateState(parsed);
    },
    clear() {
      try {
        localStorage.removeItem(KEY);
        localStorage.removeItem(BACKUP_KEY);
      } catch (e) {
        console.warn('No se pudo borrar la partida guardada.', e);
      }
    }
  };
})(window);
