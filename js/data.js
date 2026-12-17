/* data.js — contenido del mundo y base inicial de economía/objetos. Son plantillas editables. */
(function (w) {
  const C = w.Castillo, KS = C.Money.KS, SG = C.Money.SG, KG = C.Money.KG;

  const isPlainObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

  const itemCategories = {
    heredados: {
      id: 'heredados',
      name: 'Objetos heredados',
      stackable: false,
      tradeable: false,
      giftable: false,
      uniqueDefault: true,
      desc: 'Piezas familiares o irrepetibles vinculadas a la historia del personaje.'
    },
    ingredientes: {
      id: 'ingredientes',
      name: 'Ingredientes',
      stackable: true,
      tradeable: true,
      giftable: true,
      uniqueDefault: false,
      desc: 'Consumibles, dulces y componentes para pociones.'
    },
    materiales: {
      id: 'materiales',
      name: 'Materiales',
      stackable: true,
      tradeable: true,
      giftable: true,
      uniqueDefault: false,
      desc: 'Suministros básicos para estudio, escritura o elaboración.'
    },
    libros: {
      id: 'libros',
      name: 'Libros',
      stackable: false,
      tradeable: true,
      giftable: true,
      uniqueDefault: false,
      desc: 'Textos, tomos de estudio y cuadernos de hechizos.'
    },
    accesorios: {
      id: 'accesorios',
      name: 'Accesorios',
      stackable: false,
      tradeable: true,
      giftable: true,
      uniqueDefault: false,
      desc: 'Complementos de vuelo, estudio o uso diario.'
    },
    ropa: {
      id: 'ropa',
      name: 'Ropa',
      stackable: false,
      tradeable: true,
      giftable: true,
      uniqueDefault: false,
      desc: 'Indumentaria mágica y prendas de abrigo.'
    }
  };

  C.DATA = {
    schemaVersion: C.SCHEMA_VERSION,

    currencies: {
      base: 'knut',
      units: [
        { id: 'galleon', name: 'Galeón', plural: 'Galeones', label: 'Galleons', symbol: 'G', knuts: KG, perNext: null },
        { id: 'sickle', name: 'Sickle', plural: 'Sickles', label: 'Sickles', symbol: 'S', knuts: KS, perNext: SG },
        { id: 'knut', name: 'Knut', plural: 'Knuts', label: 'Knuts', symbol: 'K', knuts: 1, perNext: KS }
      ],
      rates: {
        knutsPerSickle: KS,
        sicklesPerGalleon: SG,
        knutsPerGalleon: KG
      }
    },

    transactionTypes: {
      ingreso: { id: 'ingreso', label: 'Ingreso', flow: 'in' },
      gasto: { id: 'gasto', label: 'Gasto', flow: 'out' },
      compra: { id: 'compra', label: 'Compra', flow: 'out' },
      venta: { id: 'venta', label: 'Venta', flow: 'in' },
      deuda: { id: 'deuda', label: 'Deuda', flow: 'debt' },
      'préstamo': { id: 'préstamo', label: 'Préstamo', flow: 'debt' },
      herencia: { id: 'herencia', label: 'Herencia', flow: 'in' },
      transferencia: { id: 'transferencia', label: 'Transferencia', flow: 'transfer' }
    },

    // Plantilla no canónica: editable y pensada como punto de partida libre.
    vaultTemplate: {
      id: 'boveda_familiar',
      account: 'boveda_familiar',
      name: 'Bóveda familiar (plantilla)',
      number: 'TMP-000',
      canonical: false,
      editable: true,
      initialPersonalKnuts: 20 * KG,
      initialVaultKnuts: 50 * KG,
      initialItems: [
        { item: 'medallon', origin: 'Herencia familiar', location: 'inv' }
      ],
      vaultItems: [],
      notes: 'Plantilla inicial no canónica para patrimonio y herencias. Ajustable libremente.'
    },

    itemCategories,

    items: {
      medallon: { name: 'Medallón familiar', price: 0, catId: 'heredados', cat: itemCategories.heredados.name, unique: true, desc: 'Herencia de tu familia. Es único.' },
      chocolate: { name: 'Rana de chocolate', price: 7, catId: 'ingredientes', cat: itemCategories.ingredientes.name, desc: 'Dulce. A casi todos les gusta.' },
      pluma: { name: 'Pluma de lechuza', price: 4, catId: 'materiales', cat: itemCategories.materiales.name, desc: 'Para correspondencia o pociones.' },
      libro: { name: 'Libro de hechizos', price: 45, catId: 'libros', cat: itemCategories.libros.name, desc: 'Notas y conjuros básicos.' },
      ingrediente_raro: { name: 'Ingrediente raro', price: 120, catId: 'ingredientes', cat: itemCategories.ingredientes.name, desc: 'Difícil de conseguir.' },
      escoba_acc: { name: 'Accesorio de escoba', price: 290, catId: 'accesorios', cat: itemCategories.accesorios.name, desc: 'Para el equipo de Quidditch.' },
      capa_bordada: { name: 'Capa bordada', price: 500, catId: 'ropa', cat: itemCategories.ropa.name, desc: 'Elegante y abrigada.' }
    },

    places: {
      vestibulo: { name: 'Vestíbulo', travel: 5, desc: 'Un reloj de pared que nunca marca la hora correcta.',
        links: ['gran_comedor','biblioteca','patio','aula_pociones','aula_encantamientos','sala_comun','dormitorio','hogsmeade','diagon'],
        secrets: [{ id: 'tapiz', name: 'Pasadizo tras un tapiz', reward: { knuts: 3 * KS } }] },
      gran_comedor: { name: 'Gran Comedor', travel: 5, desc: 'Mesas largas, velas flotantes y el murmullo de todas las casas.', links: ['vestibulo'], secrets: [] },
      biblioteca: { name: 'Biblioteca', travel: 5, desc: 'Estanterías hasta el techo. Silencio obligatorio.', links: ['vestibulo'],
        secrets: [{ id: 'restringida', name: 'Libro escondido en la sección restringida', reward: { item: 'libro' } }] },
      aula_pociones: { name: 'Aula de Pociones', travel: 5, desc: 'Calderos humeantes y olor a hierbas.', links: ['vestibulo'], secrets: [] },
      aula_encantamientos: { name: 'Aula de Encantamientos', travel: 5, desc: 'Plumas que flotan y muñecos a medio transformar.', links: ['vestibulo'], secrets: [] },
      sala_comun: { name: 'Sala común', travel: 5, desc: 'Sillones junto al fuego. Aquí circulan los rumores.', links: ['vestibulo','dormitorio'], secrets: [] },
      dormitorio: { name: 'Dormitorio', travel: 3, desc: 'Tu habitación privada. Baúl, cortinas y una lechuza junto a la ventana.', links: ['sala_comun','vestibulo'], secrets: [] },
      patio: { name: 'Patio', travel: 5, desc: 'Piedra gastada, jardines y un banco al sol.', links: ['vestibulo','lago'], secrets: [] },
      lago: { name: 'Lago', travel: 10, desc: 'Agua quieta y niebla. Los peces se acercan a la orilla.', links: ['patio','bosque'],
        secrets: [{ id: 'concha', name: 'Concha con una perla de tinta', reward: { knuts: 17 * KS } }] },
      bosque: { name: 'Bosque Prohibido', travel: 15, minYear: 2, desc: 'Árboles antiguos y sonidos que no reconoces.', links: ['lago'],
        secrets: [{ id: 'herbario', name: 'Herbario olvidado', reward: { item: 'ingrediente_raro' } }] },
      hogsmeade: { name: 'Hogsmeade', travel: 25, minYear: 3, desc: 'Calles nevadas y escaparates llenos de dulces.', links: ['vestibulo'],
        shop: ['chocolate','pluma','libro','ingrediente_raro'],
        secrets: [{ id: 'carta_bram', name: 'Carta escondida bajo el mostrador', reward: { knuts: 5 * KS } }] },
      diagon: { name: 'Callejón Diagon', travel: 30, desc: 'Tiendas de magia, lechuzas y tráfico de calderos.', links: ['vestibulo'],
        shop: ['libro','escoba_acc','capa_bordada','pluma'], secrets: [] }
    },

    // Horarios: d = días de semana (0 = lunes), from/to = horas. Estar en 'at' al terminar cuenta como asistencia.
    timetable: [
      { d: [0,2,4], from: 9, to: 10, subject: 'Pociones', at: 'aula_pociones' },
      { d: [1,3], from: 9, to: 10, subject: 'Encantamientos', at: 'aula_encantamientos' },
      { d: [0,1,2,3,4], from: 13, to: 14, subject: 'Historia de la magia', at: 'biblioteca' },
      { d: [1,3], from: 14, to: 15, subject: 'Vuelo', at: 'patio' }
    ],

    // Personajes: horario por día ('school' | 'weekend' | 'all'); fuera de horario están en 'home'.
    npcs: {
      iris: { name: 'Profesora Iris Vane', role: 'Pociones', topic: 'las pociones de la semana', home: 'biblioteca',
        likes: ['libro','ingrediente_raro'],
        schedule: [{ d:'school', from:9, to:17, at:'aula_pociones' }, { d:'school', from:17, to:21, at:'biblioteca' }, { d:'weekend', from:10, to:18, at:'diagon' }],
        replies: ['Tu caligrafía mejora. Sigue así.', 'Gracias por escribir. Nos vemos en clase.'],
        initiative: ['Encontré un libro que te puede interesar. Pásate por la biblioteca.'] },
      thaddeus: { name: 'Profesor Thaddeus Mirr', role: 'Encantamientos', topic: 'los movimientos de la varita', home: 'aula_encantamientos',
        likes: ['chocolate','libro'],
        schedule: [{ d:'school', from:10, to:16, at:'aula_encantamientos' }, { d:'school', from:16, to:20, at:'patio' }, { d:'weekend', from:9, to:22, at:'lago' }],
        replies: ['Practica el movimiento con calma.', 'Recibí tu carta. Buen trabajo con el último hechizo.'],
        initiative: ['Tengo un ejercicio para ti. Ven cuando puedas.'] },
      lira: { name: 'Lira Quen', role: 'Compañera de curso', topic: 'un examen de Herbología', home: 'sala_comun',
        likes: ['chocolate','pluma'],
        schedule: [{ d:'school', from:12, to:13, at:'gran_comedor' }, { d:'school', from:13, to:20, at:'biblioteca' }, { d:'all', from:20, to:24, at:'sala_comun' }],
        replies: ['¡Qué bueno saber de ti! Te debo un favor.', 'Cuéntame más cuando nos veamos.'],
        initiative: ['¿Vas a la biblioteca después de cenar? Te guardo un sitio.'] },
      cassius: { name: 'Cassius Ferrow', role: 'Capitán de Quidditch', topic: 'los entrenamientos', home: 'patio',
        likes: ['escoba_acc','chocolate'],
        schedule: [{ d:'school', from:7, to:10, at:'patio' }, { d:'school', from:16, to:19, at:'patio' }, { d:'weekend', from:10, to:14, at:'patio' }],
        replies: ['Si entrenas esta semana, te anoto en la lista.', 'Buena carta. Necesitamos más gente en el equipo.'],
        initiative: ['Hay prueba de selección el jueves. ¿Te apuntas?'] },
      bram: { name: 'Bram Oakley', role: 'Tendero de Hogsmeade', topic: 'los precios del mes', home: 'hogsmeade',
        likes: ['pluma','libro'],
        schedule: [{ d:'all', from:9, to:20, at:'hogsmeade' }],
        replies: ['Tengo novedades en la tienda. Ven a verlas.', 'Gracias por la carta, guardo tu pedido.'],
        initiative: ['Llegó un lote nuevo de plumas. ¿Quieres una?'] },
      sable: { name: 'Sable Nightwood', role: 'Guardabosques', topic: 'las criaturas del bosque', home: 'lago',
        likes: ['ingrediente_raro','chocolate'],
        schedule: [{ d:'all', from:6, to:12, at:'bosque' }, { d:'all', from:12, to:22, at:'lago' }],
        replies: ['El bosque está tranquilo esta semana.', 'Respondo cuando vuelvo del sendero.'],
        initiative: ['Encontré algo raro cerca del lago. Te lo guardo si vienes.'] }
    },

    spells: {
      Lumos: { cat: 'Utilidad', year: 1, cost: 5, desc: 'Ilumina la punta de la varita.' },
      Alohomora: { cat: 'Utilidad', year: 1, cost: 8, desc: 'Abre cerraduras sencillas.' },
      Revelio: { cat: 'Descubrimiento', year: 1, cost: 10, desc: 'Revela secretos ocultos en el lugar donde estás.' },
      'Wingardium Leviosa': { cat: 'Transformación', year: 2, cost: 10, desc: 'Levita objetos ligeros.' },
      Expelliarmus: { cat: 'Duelo', year: 2, cost: 12, desc: 'Desarma al oponente.' },
      Protego: { cat: 'Defensa', year: 3, cost: 14, desc: 'Escudo básico.' }
    },

    properties: {
      tienda: { name: 'Tienda pequeña en Hogsmeade', price: 30 * KG, upkeep: 10 * KS, income: 14 * KS, minYear: 3 }
    }
  };

  // ---------- Generador de UID para objetos únicos sin duplicación ----------
  // Usa enteros positivos crecientes para mantener compatibilidad con Number(uid) en ui.js y s.nextUid++ en systems.js.
  let detachedSeq = 1;

  function itemContainers(state) {
    if (!isPlainObj(state)) return [];
    const lists = [];
    if (Array.isArray(state.inv)) lists.push(state.inv);
    if (isPlainObj(state.vault) && Array.isArray(state.vault.items)) lists.push(state.vault.items);
    return lists;
  }

  function collectUsedUids(state, extra) {
    const used = new Set();
    for (const list of itemContainers(state)) {
      for (const entry of list) {
        if (isPlainObj(entry) && Number.isSafeInteger(entry.uid) && entry.uid > 0) {
          used.add(entry.uid);
        }
      }
    }
    if (extra) {
      for (const id of extra) {
        if (Number.isSafeInteger(id) && id > 0) used.add(id);
      }
    }
    return used;
  }

  const Uid = {
    next(state, extraUsed) {
      const used = collectUsedUids(state, extraUsed);
      let candidate = isPlainObj(state)
        ? Math.max(1, Number.isSafeInteger(state.nextUid) ? state.nextUid : 1)
        : detachedSeq;
      while (used.has(candidate)) candidate++;
      if (isPlainObj(state)) {
        state.nextUid = candidate + 1;
      } else {
        detachedSeq = candidate + 1;
      }
      return candidate;
    },

    isUnique(itemId) {
      const def = C.DATA.items[itemId];
      return Boolean(def && def.unique);
    },

    hasUnique(state, itemId) {
      if (!this.isUnique(itemId)) return false;
      for (const list of itemContainers(state)) {
        if (list.some(entry => isPlainObj(entry) && entry.item === itemId)) return true;
      }
      return false;
    },

    createItem(state, itemId, opts = {}) {
      if (!C.DATA.items[itemId]) return null;
      if (this.hasUnique(state, itemId)) return null;
      const uid = this.next(state);
      return {
        uid,
        item: itemId,
        origin: typeof opts.origin === 'string' && opts.origin.trim() ? opts.origin.trim() : 'Desconocido'
      };
    },

    sync(state) {
      if (!isPlainObj(state)) return { nextUid: detachedSeq, fixedUids: 0, removedDuplicates: 0 };
      const seenUids = new Set();
      const seenUnique = new Set();
      let maxUid = 0;
      let fixedUids = 0;
      let removedDuplicates = 0;

      const cleanList = list => {
        if (!Array.isArray(list)) return [];
        const out = [];
        for (const entry of list) {
          if (!isPlainObj(entry) || typeof entry.item !== 'string' || !entry.item) continue;
          if (this.isUnique(entry.item)) {
            if (seenUnique.has(entry.item)) {
              removedDuplicates++;
              continue;
            }
            seenUnique.add(entry.item);
          }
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

      state.inv = cleanList(state.inv);
      if (isPlainObj(state.vault)) state.vault.items = cleanList(state.vault.items);

      let cursor = Math.max(1, Number.isSafeInteger(state.nextUid) ? state.nextUid : 1, maxUid + 1);
      const assign = list => {
        for (const entry of list) {
          if (entry.uid == null) {
            while (seenUids.has(cursor)) cursor++;
            entry.uid = cursor;
            seenUids.add(cursor);
            if (cursor > maxUid) maxUid = cursor;
            cursor++;
            fixedUids++;
          }
        }
      };
      assign(state.inv);
      if (isPlainObj(state.vault)) assign(state.vault.items);
      state.nextUid = Math.max(cursor, maxUid + 1);
      return { nextUid: state.nextUid, fixedUids, removedDuplicates };
    }
  };

  C.Uid = Uid;
  C.DATA.uid = Uid;
})(window);
