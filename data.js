/* data.js — contenido del mundo. Son plantillas editables: personajes, lugares y precios. */
(function (w) {
  const C = w.Castillo, KS = C.Money.KS, KG = C.Money.KG;

  C.DATA = {
    items: {
      medallon: { name: 'Medallón familiar', price: 0, cat: 'Objetos heredados', unique: true, desc: 'Herencia de tu familia. Es único.' },
      chocolate: { name: 'Rana de chocolate', price: 7, cat: 'Ingredientes', desc: 'Dulce. A casi todos les gusta.' },
      pluma: { name: 'Pluma de lechuza', price: 4, cat: 'Materiales', desc: 'Para correspondencia o pociones.' },
      libro: { name: 'Libro de hechizos', price: 45, cat: 'Libros', desc: 'Notas y conjuros básicos.' },
      ingrediente_raro: { name: 'Ingrediente raro', price: 120, cat: 'Ingredientes', desc: 'Difícil de conseguir.' },
      escoba_acc: { name: 'Accesorio de escoba', price: 290, cat: 'Accesorios', desc: 'Para el equipo de Quidditch.' },
      capa_bordada: { name: 'Capa bordada', price: 500, cat: 'Ropa', desc: 'Elegante y abrigada.' }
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
})(window);
