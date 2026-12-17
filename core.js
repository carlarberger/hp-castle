/* core.js — dinero, libro mayor, reloj, estado y guardado. Sin dependencias. */
(function (w) {
  const C = (w.Castillo = w.Castillo || {});
  const KS = 29, SG = 17, KG = KS * SG; // 1 Galeón = 17 Sickles = 493 Knuts

  C.Money = {
    KG, KS,
    fmt(k) {
      k = Math.max(0, Math.round(k));
      const g = Math.floor(k / KG), r = k % KG;
      return `${g} G · ${Math.floor(r / KS)} S · ${r % KS} K`;
    }
  };

  // Libro mayor: ninguna cuenta queda en negativo y cada movimiento se registra.
  class Ledger {
    constructor(d = {}) {
      this.accounts = d.accounts || { personal: 0 };
      this.debts = d.debts || [];
      this.tx = d.tx || [];
      this.seq = d.seq || 1;
    }
    bal(a) { return this.accounts[a] || 0; }
    _log(type, amount, from, to, desc, day) {
      this.tx.push({ id: this.seq++, type, amount, from, to, desc, day });
      if (this.tx.length > 300) this.tx.shift();
    }
    income(acc, amt, desc, day, type = 'ingreso') {
      if (amt <= 0) return false;
      this.accounts[acc] = this.bal(acc) + amt;
      this._log(type, amt, null, acc, desc, day);
      return true;
    }
    expense(acc, amt, desc, day, type = 'gasto') {
      if (amt <= 0 || this.bal(acc) < amt) return false;
      this.accounts[acc] -= amt;
      this._log(type, amt, acc, null, desc, day);
      return true;
    }
    transfer(from, to, amt, desc, day) {
      if (amt <= 0 || this.bal(from) < amt) return false;
      this.accounts[from] -= amt;
      this.accounts[to] = this.bal(to) + amt;
      this._log('transferencia', amt, from, to, desc, day);
      return true;
    }
    borrow(acc, amt, creditor, desc, day) {
      if (amt <= 0) return false;
      this.accounts[acc] = this.bal(acc) + amt;
      this.debts.push({ id: this.seq++, creditor, remaining: amt, desc, day });
      this._log('préstamo', amt, creditor, acc, desc, day);
      return true;
    }
    payDebt(acc, id, amt, day) {
      const d = this.debts.find(x => x.id === id);
      const pay = d ? Math.min(amt, d.remaining, this.bal(acc)) : 0;
      if (pay <= 0) return false;
      this.accounts[acc] -= pay;
      d.remaining -= pay;
      if (d.remaining === 0) this.debts = this.debts.filter(x => x !== d);
      this._log('pago de deuda', pay, acc, d.creditor, d.desc, day);
      return true;
    }
    totalDebt() { return this.debts.reduce((s, d) => s + d.remaining, 0); }
  }
  C.Ledger = Ledger;

  // Reloj: t = minutos desde el día 1 (lunes) a las 00:00. Año escolar = 360 días.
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
    s.log.unshift({ t: s.t, text });
    if (s.log.length > 120) s.log.pop();
  };

  C.newGame = function (name, house) {
    return {
      v: 1, savedAt: Date.now(), t: 7 * 60 + 40, speed: 1, paused: false,
      p: {
        name, house, year: 1, energy: 100, maxEnergy: 100, xp: 0, rep: 0,
        asist: 0, faltas: 0, location: 'vestibulo',
        spells: { Lumos: 0, Alohomora: 0, Revelio: 0 }, secrets: []
      },
      houses: { Gryffindor: 0, Slytherin: 0, Ravenclaw: 0, Hufflepuff: 0 },
      ledger: new Ledger({ accounts: { personal: 20 * KG } }),
      inv: [{ uid: 1, item: 'medallon', origin: 'Herencia familiar' }],
      props: [], owls: [], inbox: [], rel: {}, log: [], nextUid: 2
    };
  };

  const KEY = 'el-castillo-v1';
  C.Store = {
    save(s) { s.savedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(s)); },
    load() {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      s.ledger = new Ledger(s.ledger);
      return s;
    },
    clear() { localStorage.removeItem(KEY); }
  };
})(window);
