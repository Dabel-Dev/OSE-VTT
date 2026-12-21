// ============================================================
// TESOROS COMPLETO - Old-School Essentials (Fantasía clásica)
// Generado desde Fantasía Clásica Tesoros.txt
// ============================================================

const TESOROS = [
  // ============================================================
  // ARMADURAS Y ESCUDOS MÁGICOS
  // ============================================================
  {
    nombre: "Armadura +1",
    categoria: "armadura",
    tirada: "1-15",
    descripcion: [
      "Armadura mágica que otorga un bonificador de +1 a la Clase de Armadura.",
      "El tipo de armadura (cuero, cota de malla o cota de placas) se determina al azar o lo elige el Árbitro."
    ]
  },
  {
    nombre: "Armadura +1, Escudo +1",
    categoria: "armadura",
    tirada: "16-25",
    descripcion: [
      "Conjunto formado por una armadura +1 y un escudo +1.",
      "La armadura y el escudo se consideran objetos mágicos separados, pero aparecen juntos."
    ]
  },
  {
    nombre: "Armadura +1, Escudo +2",
    categoria: "armadura",
    tirada: "26-27",
    descripcion: [
      "Conjunto formado por una armadura +1 y un escudo +2."
    ]
  },
  {
    nombre: "Armadura +1, Escudo +3",
    categoria: "armadura",
    tirada: "28",
    descripcion: [
      "Conjunto formado por una armadura +1 y un escudo +3."
    ]
  },
  {
    nombre: "Armadura +2",
    categoria: "armadura",
    tirada: "29-33",
    descripcion: [
      "Armadura mágica que otorga un bonificador de +2 a la Clase de Armadura."
    ]
  },
  {
    nombre: "Armadura +2, Escudo +1",
    categoria: "armadura",
    tirada: "34-36",
    descripcion: [
      "Conjunto formado por una armadura +2 y un escudo +1."
    ]
  },
  {
    nombre: "Armadura +2, Escudo +2",
    categoria: "armadura",
    tirada: "37-41",
    descripcion: [
      "Conjunto formado por una armadura +2 y un escudo +2."
    ]
  },
  {
    nombre: "Armadura +2, Escudo +3",
    categoria: "armadura",
    tirada: "42",
    descripcion: [
      "Conjunto formado por una armadura +2 y un escudo +3."
    ]
  },
  {
    nombre: "Armadura +3",
    categoria: "armadura",
    tirada: "43-45",
    descripcion: [
      "Armadura mágica que otorga un bonificador de +3 a la Clase de Armadura."
    ]
  },
  {
    nombre: "Armadura +3, Escudo +1",
    categoria: "armadura",
    tirada: "46",
    descripcion: [
      "Conjunto formado por una armadura +3 y un escudo +1."
    ]
  },
  {
    nombre: "Armadura +3, Escudo +2",
    categoria: "armadura",
    tirada: "47",
    descripcion: [
      "Conjunto formado por una armadura +3 y un escudo +2."
    ]
  },
  {
    nombre: "Armadura +3, Escudo +3",
    categoria: "armadura",
    tirada: "48",
    descripcion: [
      "Conjunto formado por una armadura +3 y un escudo +3."
    ]
  },
  {
    nombre: "Armadura maldita -1",
    categoria: "armadura",
    tirada: "49-51",
    descripcion: [
      "Armadura maldita que resta 1 a la Clase de Armadura (empeora la CA).",
      "Solo puede eliminarse la maldición mediante magia (extirpar maldición) o una misión especial."
    ]
  },
  {
    nombre: "Armadura maldita -2",
    categoria: "armadura",
    tirada: "52-53",
    descripcion: [
      "Armadura maldita que resta 2 a la Clase de Armadura."
    ]
  },
  {
    nombre: "Armadura maldita -2, Escudo +1",
    categoria: "armadura",
    tirada: "54",
    descripcion: [
      "Conjunto formado por una armadura maldita -2 y un escudo +1."
    ]
  },
  {
    nombre: "Armadura maldita, CA 9 [10]",
    categoria: "armadura",
    tirada: "55-56",
    descripcion: [
      "Armadura maldita que fija la Clase de Armadura en 9 [10] (equivalente a no llevar armadura), independientemente de la armadura que se lleve puesta."
    ]
  },
  {
    nombre: "Escudo maldito -2",
    categoria: "escudo",
    tirada: "57-62",
    descripcion: [
      "Escudo maldito que resta 2 a la Clase de Armadura (empeora la CA)."
    ]
  },
  {
    nombre: "Escudo maldito, CA 9 [10]",
    categoria: "escudo",
    tirada: "63-65",
    descripcion: [
      "Escudo maldito que fija la Clase de Armadura en 9 [10]."
    ]
  },
  {
    nombre: "Escudo +1",
    categoria: "escudo",
    tirada: "66-85",
    descripcion: [
      "Escudo mágico que otorga un bonificador de +1 a la Clase de Armadura."
    ]
  },
  {
    nombre: "Escudo +2",
    categoria: "escudo",
    tirada: "86-95",
    descripcion: [
      "Escudo mágico que otorga un bonificador de +2 a la Clase de Armadura."
    ]
  },
  {
    nombre: "Escudo +3",
    categoria: "escudo",
    tirada: "96-00",
    descripcion: [
      "Escudo mágico que otorga un bonificador de +3 a la Clase de Armadura."
    ]
  },

  // ============================================================
  // OBJETOS MISCELÁNEOS MÁGICOS
  // ============================================================
  {
    nombre: "Amuleto de protección contra adivinación",
    categoria: "objeto_miscelaneo",
    tirada: "1-3",
    descripcion: [
      "Este amuleto impide ser objetivo de la adivinación mágica y de la lectura de mente.",
      "▶ Bolas de cristal: El personaje que lleva este amuleto no puede ser percibido a través de una bola de cristal.",
      "▶ Leer pensamientos: El portador es inmune al hechizo leer pensamientos."
    ]
  },
  {
    nombre: "Saco devorador",
    categoria: "objeto_miscelaneo",
    tirada: "4-5",
    descripcion: [
      "Pequeño saco aparentemente normal, pero que devora cualquier objeto que se guarde dentro.",
      "▶ Objetos: Cualquier objeto que se guarde dentro desaparece tras 1d6+6 turnos.",
      "▶ Seres vivos: Pueden ser devorados, pero solo si la criatura entra por completo en el saco."
    ]
  },
  {
    nombre: "Bolsa de contención",
    categoria: "objeto_miscelaneo",
    tirada: "6-11",
    descripcion: [
      "Bolsa aparentemente normal que puede contener objetos de gran tamaño y peso.",
      "▶ Tamaño: Pueden introducirse objetos de hasta 10’×5’×3’.",
      "▶ Peso: La bolsa puede albergar hasta 10 000 monedas de peso.",
      "▶ Cuando se llena: Pesa 600 monedas."
    ]
  },
  {
    nombre: "Botas de levitación",
    categoria: "objeto_miscelaneo",
    tirada: "12-16",
    descripcion: [
      "Su portador puede moverse con libertad por el aire.",
      "▶ Vertical: El portador se mueve verticalmente a 20’ por ronda.",
      "▶ Horizontal: El portador se puede empujar contra objetos sólidos para moverse horizontalmente.",
      "▶ Peso: Se puede llevar una cantidad normal de peso mientras se levita.",
      "▶ Uso: El encantamiento no tiene límite de usos o duración."
    ]
  },
  {
    nombre: "Botas de velocidad",
    categoria: "objeto_miscelaneo",
    tirada: "17-21",
    descripcion: [
      "El personaje se puede mover a 240’ (80’).",
      "▶ Duración: Esta velocidad se puede mantener durante 12 horas.",
      "▶ Descanso: El personaje debe descansar durante 1 día para recuperarse."
    ]
  },
  {
    nombre: "Botas de zancadas y brincos",
    categoria: "objeto_miscelaneo",
    tirada: "22-26",
    descripcion: [
      "El portador puede viajar sin cansarse y saltar grandes distancias.",
      "▶ Incansable: Puede ignorar la necesidad de descansar durante un viaje.",
      "▶ Salto: El portador puede saltar hasta 10’ de altura y 30’ horizontales."
    ]
  },
  {
    nombre: "Escoba voladora",
    categoria: "objeto_miscelaneo",
    tirada: "27-31",
    descripcion: [
      "Una escoba que puede transportar a su dueño por el aire.",
      "▶ Velocidad: La escoba vuela a 240’ (80’).",
      "▶ Pasajeros: Se puede llevar a un pasajero adicional. Cuando lleva a dos personas, el movimiento de la escoba es 180’ (60’)."
    ]
  },
  {
    nombre: "Bola de cristal",
    categoria: "objeto_miscelaneo",
    tirada: "32-35",
    descripcion: [
      "Permite a un hechicero arcano ver cualquier lugar u objeto que recuerde.",
      "▶ Duración: La visión dura un turno.",
      "▶ Claridad: La claridad de la visión depende de la familiaridad del personaje con el objetivo.",
      "▶ Frecuencia de uso: Una bola de cristal puede usarse como máximo 3 veces al día.",
      "▶ Lanzar hechizos: No se pueden lanzar hechizos a través de la bola de cristal."
    ]
  },
  {
    nombre: "Bola de cristal: clarividencia",
    categoria: "objeto_miscelaneo",
    tirada: "36-37",
    descripcion: [
      "El personaje puede tanto ver como oír la escena deseada."
    ]
  },
  {
    nombre: "Bola de cristal: leer pensamientos",
    categoria: "objeto_miscelaneo",
    tirada: "38",
    descripcion: [
      "El personaje puede espiar los pensamientos de las criaturas vistas en la bola de cristal.",
      "▶ Leer pensamientos: Puede leer los pensamientos de una única criatura a través de la bola de cristal.",
      "▶ Significado: El personaje entiende el significado de todos los pensamientos incluso si no conoce la lengua de la criatura.",
      "▶ Obstrucciones: La capacidad de percibir pensamientos se ve obstruida por una fina capa de plomo o por una roca de 2’ o más de espesor."
    ]
  },
  {
    nombre: "Capa de desplazamiento",
    categoria: "objeto_miscelaneo",
    tirada: "39-40",
    descripcion: [
      "Un manto que desvía la luz, haciendo que quien lo lleva parezca estar a 5’ de su verdadera ubicación.",
      "▶ Bonificación a la salvación: El portador gana +2 a todas las tiradas de salvación contra petrificación, hechizos, bastones, varas y varitas.",
      "▶ Ataques cuerpo a cuerpo: Cualquier ataque de este tipo sufre una penalización de -2 si se hace contra el portador."
    ]
  },
  {
    nombre: "Tambores del pánico",
    categoria: "objeto_miscelaneo",
    tirada: "41",
    descripcion: [
      "Grandes tambores de guerra que inducen al pánico a los que escuchan su ritmo.",
      "▶ Alcance: Criaturas de hasta 240’ de distancia se ven afectadas cuando se tocan los tambores. Aquellos a menos de 10’ de los tambores no se ven afectados.",
      "▶ Criaturas afectadas: Son afectadas por el miedo mágico que emiten los tambores. Deben hacer una tirada de salvación contra hechizos o hacer un chequeo de moral con -2.",
      "▶ Efectos: Las criaturas que fallen la salvación o el chequeo de moral huyen a toda velocidad del sonido de los tambores durante 30 rondas."
    ]
  },
  {
    nombre: "Botella de efreeti",
    categoria: "objeto_miscelaneo",
    tirada: "42",
    descripcion: [
      "Un jarrón de 3’ de alto con un tapón sellado. Romper el sello y quitar el tapón libera a un efreeti al servicio del personaje.",
      "▶ Frecuencia del servicio: El efreeti servirá al personaje que lo liberó (y solo a ese personaje) una vez al día.",
      "▶ Duración: Su servicio termina a los 101 días. La criatura regresa entonces a su hogar: la legendaria Ciudad de Bronce.",
      "▶ Si el efreeti muere: Su servicio termina."
    ]
  },
  {
    nombre: "Artilugio de invocación elemental: aire",
    categoria: "objeto_miscelaneo",
    tirada: "43",
    descripcion: [
      "Un incensario encantado con el poder de invocar a un elemental de aire de 12 DG.",
      "▶ Frecuencia: El poder de invocación solo se puede usar una vez al día.",
      "▶ Antes de su uso: Debe prepararse el artilugio. Esta acción lleva un turno.",
      "▶ Activación: Una vez preparado, se necesita una ronda para activar el artilugio.",
      "▶ Control sobre el elemental: Funciona de la misma manera que el hechizo conjurar elemental."
    ]
  },
  {
    nombre: "Artilugio de invocación elemental: tierra",
    categoria: "objeto_miscelaneo",
    tirada: "44",
    descripcion: [
      "Una piedra de 6” de diámetro encantada con el poder de invocar a un elemental de tierra de 12 DG."
    ]
  },
  {
    nombre: "Artilugio de invocación elemental: fuego",
    categoria: "objeto_miscelaneo",
    tirada: "45",
    descripcion: [
      "Un brasero encantado con el poder de invocar a un elemental de fuego de 12 DG."
    ]
  },
  {
    nombre: "Artilugio de invocación elemental: agua",
    categoria: "objeto_miscelaneo",
    tirada: "46",
    descripcion: [
      "Un cuenco de 3’ de diámetro encantado con el poder de invocar a un elemental de agua de 12 DG."
    ]
  },
  {
    nombre: "Botas y capa élficas",
    categoria: "objeto_miscelaneo",
    tirada: "47-56",
    descripcion: [
      "Conjunto de botas y capa encantadas de origen élfico.",
      "▶ Sigilo: Las botas permiten moverse sin hacer ningún ruido.",
      "▶ Casi invisible: El portador de la capa se vuelve casi invisible, solo hay una probabilidad de 1 entre 6 de que sea visto.",
      "▶ Atacar: El poder de invisibilidad de la capa se anula durante un turno si el portador ataca."
    ]
  },
  {
    nombre: "Alfombra voladora",
    categoria: "objeto_miscelaneo",
    tirada: "57",
    descripcion: [
      "Una alfombra encantada que puede volar, transportando hasta tres pasajeros (y su equipo).",
      "▶ 1 pasajero: 300’ (100’).",
      "▶ 2 pasajeros: 240’ (80’).",
      "▶ 3 pasajeros: 180’ (60’)."
    ]
  },
  {
    nombre: "Guanteletes de fuerza de ogro",
    categoria: "objeto_miscelaneo",
    tirada: "58-64",
    descripcion: [
      "El personaje que lleve estos guantes tiene Fuerza 18. Esto otorga todas las bonificaciones habituales, incluyendo:",
      "▶ Ataques cuerpo a cuerpo: +3 a todas las tiradas de ataque y de daño en combates cuerpo a cuerpo.",
      "▶ Ataques sin armas: Infligen 1d2+3 de daño.",
      "▶ Carga: Si se usa la regla opcional de carga.",
      "▶ Peso adicional: El personaje puede transportar un peso adicional de hasta 1 000 monedas."
    ]
  },
  {
    nombre: "Cinturón de fuerza de gigante",
    categoria: "objeto_miscelaneo",
    tirada: "65-66",
    descripcion: [
      "El personaje que porte este cinturón obtiene la fuerza de un gigante de las colinas.",
      "▶ Capacidades de combate: El personaje ataca como si fuera un monstruo con 8 Dados de Golpe. Si el personaje ya cuenta con mejores probabilidades de ataque, el cinturón no las altera.",
      "▶ Daño: El portador inflige 2d8 de daño en combate, o el doble de su daño normal si se usa la regla opcional de daño de arma variable."
    ]
  },
  {
    nombre: "Yelmo de cambio de alineamiento",
    categoria: "objeto_miscelaneo",
    tirada: "67-77",
    descripcion: [
      "Un yelmo de exquisito detalle, aunque maldito.",
      "▶ Ponerse el yelmo: Hace que el alineamiento del portador cambie instantáneamente. El nuevo alineamiento se determina al azar.",
      "▶ Quitar: La maldición impide que el personaje pueda quitarse el casco.",
      "▶ Disipar: La maldición solo puede ser eliminada mediante la magia (extirpar maldición) o, a decisión del Árbitro, realizando una misión especial."
    ]
  },
  {
    nombre: "Yelmo de comprensión",
    categoria: "objeto_miscelaneo",
    tirada: "78-82",
    descripcion: [
      "Otorga al portador la capacidad de leer todo tipo de escritura.",
      "▶ Texto normal: Se pueden comprender textos en cualquier idioma.",
      "▶ Texto mágico: Los textos de naturaleza mágica también resultan comprensibles, aunque esto no otorga la capacidad de lanzar hechizos.",
      "▶ Fragilidad: Cada vez que el portador es golpeado, hay una posibilidad de 1 entre 10 de que el yelmo sea destruido. Si el portador muere, el yelmo es destruido."
    ]
  },
  {
    nombre: "Yelmo de telepatía",
    categoria: "objeto_miscelaneo",
    tirada: "83",
    descripcion: [
      "Un yelmo de exquisito detalle que otorga habilidades telepáticas, como la posibilidad de leer mentes.",
      "▶ Alcance: Hasta 90’.",
      "▶ Concentración: El portador debe permanecer quieto y concentrarse para poder leer los pensamientos de una criatura.",
      "▶ Comprensión: Los pensamientos de la criatura se vuelven comprensibles al portador del yelmo.",
      "▶ Comunicación bidireccional: El portador puede iniciar una comunicación telepática bidireccional, aunque la criatura no está obligada a responder."
    ]
  },
  {
    nombre: "Yelmo de teletransportación",
    categoria: "objeto_miscelaneo",
    tirada: "84",
    descripcion: [
      "Un yelmo mágico que otorga a un hechicero arcano la habilidad de lanzar el hechizo teletransporte.",
      "▶ Sujeto: El portador puede teletransportarse a sí mismo, a otra criatura u objeto.",
      "▶ Resistir: El objetivo puede hacer una tirada de salvación contra hechizos si no desea ser teletransportado.",
      "▶ Cuando se encuentra: El poder del yelmo solo se puede usar una vez.",
      "▶ Recarga: Para poder ser usado de nuevo, debe lanzarse el hechizo teletransporte sobre el yelmo.",
      "▶ Una vez recargado: El portador puede usar el yelmo un número ilimitado de veces (máximo una vez por ronda). Si el yelmo se usa sobre un sujeto reticente, pierde su poder y debe ser recargado de nuevo."
    ]
  },
  {
    nombre: "Cuerno Detonante",
    categoria: "objeto_miscelaneo",
    tirada: "85",
    descripcion: [
      "Un cuerno que emite un estallido destructivo.",
      "▶ Criaturas: En un cono de 100’ de largo (y 20’ de ancho al final) sufren 2d6 de daño.",
      "▶ Sordera: Las criaturas afectadas son ensordecidas por un turno (tirada de salvación contra hechizos para evitarlo).",
      "▶ Edificios: A discreción del Árbitro, el cuerno puede dañar objetos y edificios.",
      "▶ Frecuencia: El cuerno puede usarse una vez por turno."
    ]
  },
  {
    nombre: "Medallón: leer pensamientos 30’",
    categoria: "objeto_miscelaneo",
    tirada: "86-90",
    descripcion: [
      "Un medallón encantado con el poder de leer los pensamientos.",
      "▶ Concentración: Tras concentrarse durante 1 ronda, el portador puede tomar como objetivo a una criatura a 30’.",
      "▶ Resistir: A discreción del Árbitro, el objetivo puede resistirse haciendo una tirada de salvación contra hechizos.",
      "▶ Concentración: El portador puede moverse mientras lee la mente, pero no puede lanzar hechizos o atacar.",
      "▶ Fallos: El medallón no es del todo fiable. En cada uso, hay la posibilidad de 1 entre 6 de que falle, enviando los pensamientos del portador a todas las criaturas a 30’."
    ]
  },
  {
    nombre: "Medallón: leer pensamientos 90’",
    categoria: "objeto_miscelaneo",
    tirada: "91-93",
    descripcion: [
      "Un medallón encantado con el poder de leer los pensamientos. Funciona de la misma manera que el hechizo leer pensamientos."
    ]
  },
  {
    nombre: "Espejo atrapavidas",
    categoria: "objeto_miscelaneo",
    tirada: "94",
    descripcion: [
      "Un espejo con la habilidad de atrapar a cualquier ser vivo que lo mire directamente.",
      "▶ Mirar al espejo: Cualquier criatura de tamaño humano o más pequeña que mire al espejo queda atrapada dentro de él, junto a todas sus pertenencias (tirada de salvación contra hechizos para evitarlo).",
      "▶ Capacidad: Hasta 20 criaturas pueden quedar atrapadas en el espejo. Es seguro mirarse en el espejo una vez se alcanza su límite.",
      "▶ Dentro del espejo: La criatura vive eternamente sin la necesidad de respirar o comer y no envejece con el paso del tiempo.",
      "▶ Comunicación: Las criaturas atrapadas pueden conversar con el mundo exterior, pero no tienen poder alguno.",
      "▶ Romper el espejo: Libera a las criaturas atrapadas."
    ]
  },
  {
    nombre: "Cuerda de escalada",
    categoria: "objeto_miscelaneo",
    tirada: "95-97",
    descripcion: [
      "Una cuerda resistente de 50’ de largo.",
      "▶ Órdenes: Su dueño puede ordenarle escalar en cualquier dirección.",
      "▶ Fijarse: La cuerda puede fijarse a cualquier superficie que le ordene su amo.",
      "▶ Carga: La cuerda puede aguantar 10 000 monedas de peso."
    ]
  },
  {
    nombre: "Escarabajo de protección",
    categoria: "objeto_miscelaneo",
    tirada: "98-00",
    descripcion: [
      "Amuleto con forma de escarabajo que protege al portador de magia maléfica.",
      "▶ Maldiciones: Todas se anulan sin importar el tipo.",
      "▶ Rayo de la muerte: No tiene efecto.",
      "▶ Cargas: El encantamiento del escarabajo funciona 2d6 veces."
    ]
  },

  // ============================================================
  // POCIONES MÁGICAS
  // ============================================================
  {
    nombre: "Poción de clariaudiencia",
    categoria: "pocion",
    tirada: "1-3",
    descripcion: [
      "Permite al personaje escuchar a través de los oídos de otra criatura.",
      "▶ Alcance: La otra criatura debe estar a 60’ o menos.",
      "▶ Obstrucciones: El plomo bloquea el efecto."
    ]
  },
  {
    nombre: "Poción de clarividencia",
    categoria: "pocion",
    tirada: "4-7",
    descripcion: [
      "Permite al personaje ver a través de los ojos de otra criatura.",
      "▶ Alcance: La otra criatura debe estar a 60’ o menos.",
      "▶ Obstrucciones: El plomo bloquea el efecto."
    ]
  },
  {
    nombre: "Poción de controlar animal",
    categoria: "pocion",
    tirada: "8-10",
    descripcion: [
      "Permite a quien la bebe controlar las acciones de las criaturas de cierto tipo.",
      "▶ Concentración: Ejercer el control requiere concentración.",
      "▶ Alcance visual: El personaje solo puede controlar criaturas que pueda ver.",
      "▶ Órdenes suicidas: Las criaturas controladas se resistirán a las órdenes que sean mortales para ellas mismas.",
      "▶ Objetivo: Un grupo de animales corrientes o gigantes (pero no mágicos) con un total de 3d6 Dados de Golpe.",
      "▶ Cuando el efecto de la poción termina: Los animales afectados se alejarán."
    ]
  },
  {
    nombre: "Poción de controlar dragón",
    categoria: "pocion",
    tirada: "11-13",
    descripcion: [
      "Permite controlar a 1-3 dragones de un tipo específico.",
      "▶ El Árbitro debe determinar a qué tipo de dragón afecta la poción.",
      "▶ Lanzar hechizos: No se puede ordenar a un dragón que lance un hechizo.",
      "▶ Cuando el efecto de la poción termina: Los dragones afectados tienen una reacción hostil."
    ]
  },
  {
    nombre: "Poción de controlar gigante",
    categoria: "pocion",
    tirada: "14-16",
    descripcion: [
      "Permite controlar a 1-4 gigantes de un tipo específico.",
      "▶ El Árbitro debe determinar a qué tipo de gigante afecta la poción."
    ]
  },
  {
    nombre: "Poción de controlar humano",
    categoria: "pocion",
    tirada: "17-19",
    descripcion: [
      "Permite hechizar a humanos.",
      "▶ Uso: Se puede hechizar a un humano a 60’ o menos. Se puede embrujar a un objetivo cada ronda.",
      "▶ Resistir: El objetivo puede realizar una tirada de salvación contra hechizos para resistirse.",
      "▶ Máximo de sujetos: Se puede embrujar a un grupo de humanos con un total de 6 Dados de Golpe. Los humanos comunes cuentan como 1/2 DG.",
      "▶ Individuos embrujados: Consideran al personaje como un amigo de confianza y acudirán en su defensa. Los sujetos obedecen cualquier orden del personaje, siempre y cuando no sean obviamente peligrosas y no contradigan su alineamiento."
    ]
  },
  {
    nombre: "Poción de controlar vegetal",
    categoria: "pocion",
    tirada: "20-22",
    descripcion: [
      "Permite controlar plantas.",
      "▶ Objetivo: Todas las plantas (incluyendo los monstruos vegetales) en un área de 30’ cuadrados hasta 60’ de distancia.",
      "▶ Órdenes: Se puede ordenar a las plantas afectadas que se muevan como desee el personaje, y se pueden utilizar para enredar a otras criaturas en la zona."
    ]
  },
  {
    nombre: "Poción de controlar no muerto",
    categoria: "pocion",
    tirada: "23-25",
    descripcion: [
      "Permite controlar no muertos.",
      "▶ Objetivo: Un grupo de no muertos con un total de 3d6 Dados de Golpe.",
      "▶ Cuando el efecto de la poción termina: Los no muertos afectados tienen una reacción hostil."
    ]
  },
  {
    nombre: "Poción de engaño",
    categoria: "pocion",
    tirada: "26-32",
    descripcion: [
      "Un personaje que bebe esta poción cree estar bajo los efectos de otro tipo de poción.",
      "▶ Tipo: El otro tipo de poción debe ser determinado por el Árbitro.",
      "▶ Descripción: El Árbitro debe tratar de engañar al jugador para que crea que el personaje está bajo los efectos de la otra poción, revelando la verdad en algún momento importante."
    ]
  },
  {
    nombre: "Poción de disminución",
    categoria: "pocion",
    tirada: "33-35",
    descripcion: [
      "El personaje se encoge hasta los 6” de altura.",
      "▶ Eficacia en el combate: Mientras está encogido, el personaje es incapaz de dañar a criaturas de más de 1’ de altura.",
      "▶ Espacios estrechos: El personaje puede colarse por espacios estrechos.",
      "▶ Permanecer inmóvil: El personaje solo tiene un 10% de posibilidades de ser visto."
    ]
  },
  {
    nombre: "Poción de leer pensamientos",
    categoria: "pocion",
    tirada: "36-39",
    descripcion: [
      "Otorga el poder de leer la mente. Funciona de la misma manera que el hechizo leer pensamientos."
    ]
  },
  {
    nombre: "Poción de resistencia al fuego",
    categoria: "pocion",
    tirada: "40-43",
    descripcion: [
      "Otorga protección contra el fuego.",
      "▶ Calor normal: Inmune al calor o fuego no mágico.",
      "▶ Bonificación a la salvación: Obtiene +2 a todas las tiradas de salvación contra hechizos o ataques de aliento de fuego.",
      "▶ Daño de fuego: Se reduce en 1 punto por cada dado lanzado. Cada dado causa un mínimo de 1 punto de daño."
    ]
  },
  {
    nombre: "Poción de vuelo",
    categoria: "pocion",
    tirada: "44-47",
    descripcion: [
      "Otorga la habilidad de volar.",
      "▶ Movimiento: Hasta 360’ (120’).",
      "▶ Movimiento libre: Puede moverse en cualquier dirección, así como levitar y mantenerse estático en el aire."
    ]
  },
  {
    nombre: "Poción de forma gaseosa",
    categoria: "pocion",
    tirada: "48-51",
    descripcion: [
      "El cuerpo del personaje se convierte en una nube de vapor.",
      "▶ Atacar: No es posible.",
      "▶ Equipo y ropa: Cae al suelo.",
      "▶ Invulnerabilidad: El personaje tiene CA -2 [21], y las armas que no sean mágicas no pueden dañarle.",
      "▶ Movimiento: El personaje se puede mover a través de pequeñas grietas en las paredes de piedra, objetos de madera, etc."
    ]
  },
  {
    nombre: "Poción de fuerza gigantesca",
    categoria: "pocion",
    tirada: "52-55",
    descripcion: [
      "Otorga la fuerza de un gigante de hielo.",
      "▶ Ataques con armas: Infligen el doble de daño.",
      "▶ Lanzar rocas: El personaje puede lanzar rocas que causan 3d6 de daño, con alcance de 200’.",
      "▶ No acumulativo: Los efectos de esta poción no son acumulativos con objetos mágicos que aumentan la fuerza."
    ]
  },
  {
    nombre: "Poción de crecimiento",
    categoria: "pocion",
    tirada: "56-59",
    descripcion: [
      "El personaje duplica su tamaño.",
      "▶ Ataques cuerpo a cuerpo: El aumento de la fuerza del personaje hace que sus ataques causen el doble de daño."
    ]
  },
  {
    nombre: "Poción de sanación",
    categoria: "pocion",
    tirada: "60-63",
    descripcion: [
      "Tiene uno de estos dos efectos sobre el personaje que la bebe:",
      "1. Curar a un sujeto vivo: Recupera 1d6+1 puntos de golpe. No puede superarse el máximo de puntos de golpe del sujeto.",
      "2. Curar parálisis: Niega cualquier efecto paralizante."
    ]
  },
  {
    nombre: "Poción de heroísmo",
    categoria: "pocion",
    tirada: "64-68",
    descripcion: [
      "Los humanos comunes y personajes no mágicos orientados al combate (como el enano, el guerrero o el mediano) que beben esta poción obtienen temporalmente niveles adicionales.",
      "▶ Humano común: Gana las habilidades de un guerrero de nivel 4.",
      "▶ Niveles 1-3: Ganan 3 niveles.",
      "▶ Niveles 4-7: Ganan 2 niveles.",
      "▶ Niveles 8-10: Ganan 1 nivel.",
      "▶ Nivel 11+: No tiene efecto.",
      "Efectos: Se ganan todas las habilidades de los niveles adicionales, incluyendo los puntos de golpe extra.",
      "Daño: El daño sufrido bajo los efectos de esta poción se deduce primero de los puntos de golpe adicionales."
    ]
  },
  {
    nombre: "Poción de invisibilidad",
    categoria: "pocion",
    tirada: "69-72",
    descripcion: [
      "Al beber esta poción, el personaje se vuelve invisible. Funciona de la misma manera que el hechizo invisibilidad.",
      "▶ Pequeñas dosis: Si el Árbitro lo desea, la poción de invisibilidad puede consumirse en seis dosis más pequeñas, cada una con duración reducida."
    ]
  },
  {
    nombre: "Poción de invulnerabilidad",
    categoria: "pocion",
    tirada: "73-76",
    descripcion: [
      "El personaje queda protegido mágicamente de cualquier daño.",
      "▶ Clase de Armadura: +2 a su CA.",
      "▶ Tiradas de salvación: +2 a todas las salvaciones.",
      "▶ Frecuencia de uso: Si el personaje consume más de una poción de invulnerabilidad en menos de una semana, sus efectos se invierten (-2 a CA y salvaciones)."
    ]
  },
  {
    nombre: "Poción de levitación",
    categoria: "pocion",
    tirada: "77-80",
    descripcion: [
      "El personaje gana la habilidad de moverse con libertad por el aire.",
      "▶ Vertical: El personaje se mueve verticalmente a 60’ por ronda.",
      "▶ Horizontal: El personaje se puede empujar contra objetos sólidos para moverse horizontalmente.",
      "▶ Peso: Se puede llevar una cantidad normal de peso mientras se levita."
    ]
  },
  {
    nombre: "Poción de longevidad",
    categoria: "pocion",
    tirada: "81-84",
    descripcion: [
      "Instantánea y permanentemente hace que el personaje se vuelva 10 años más joven."
    ]
  },
  {
    nombre: "Poción de veneno",
    categoria: "pocion",
    tirada: "85-86",
    descripcion: [
      "A simple vista parece cualquier otra poción.",
      "▶ Efecto: Causa la muerte (tirada de salvación contra veneno).",
      "▶ Sorbo: Incluso un sorbo tiene el efecto completo."
    ]
  },
  {
    nombre: "Poción de polimorfizarse a sí mismo",
    categoria: "pocion",
    tirada: "87-89",
    descripcion: [
      "Al beber esta poción, el personaje se transforma en otro ser (de su elección). Funciona de la misma manera que el hechizo polimorfizarse a sí mismo."
    ]
  },
  {
    nombre: "Poción de velocidad",
    categoria: "pocion",
    tirada: "90-97",
    descripcion: [
      "Los movimientos y acciones del personaje se aceleran mágicamente.",
      "▶ Movimiento: El movimiento se duplica.",
      "▶ Ataques: El número de ataques por ronda que puede hacer el personaje se duplica.",
      "▶ Otras acciones: Se pueden realizar al doble de velocidad."
    ]
  },
  {
    nombre: "Poción del tesoro",
    categoria: "pocion",
    tirada: "98-00",
    descripcion: [
      "Otorga la habilidad de sentir tesoros cercanos.",
      "▶ Alcance: Puede detectarse cualquier tesoro a 360’.",
      "▶ Dirección y distancia: El personaje adquiere conciencia de la dirección y distancia del tesoro.",
      "▶ Concentración: El personaje debe concentrarse para poder sentir esta información.",
      "▶ Múltiples botines: Solo se detecta el tesoro más grande dentro del alcance.",
      "▶ Obstrucciones: El plomo bloquea el efecto."
    ]
  },

  // ============================================================
  // ANILLOS MÁGICOS
  // ============================================================
  {
    nombre: "Anillo de control animal",
    categoria: "anillo",
    tirada: "1-5",
    descripcion: [
      "Otorga el poder de controlar las acciones de los animales.",
      "▶ Objetivo: 1d6 animales corrientes o 1 animal gigante (no funciona con animales mágicos o inteligentes).",
      "▶ Resistir: No se permite ninguna tirada de salvación.",
      "▶ Alcance visual: El personaje solo puede controlar animales que pueda ver.",
      "▶ Concentración: El control se rompe si el personaje se mueve o ataca.",
      "▶ Cuando la concentración termina: El Árbitro debe hacer una tirada de reacción con -1 para determinar el comportamiento de los animales.",
      "▶ Frecuencia de uso: Una vez por turno."
    ]
  },
  {
    nombre: "Anillo de control humano",
    categoria: "anillo",
    tirada: "6-10",
    descripcion: [
      "Otorga el poder de embrujar a humanos.",
      "▶ Uso: Se puede embrujar a un humano a 60’ o menos. Se puede embrujar a un objetivo cada ronda.",
      "▶ Resistir: El objetivo puede realizar una tirada de salvación contra hechizos con -2 para resistirse.",
      "▶ Máximo de sujetos: Se puede embrujar a un grupo de humanos con un total de 6 Dados de Golpe. Los humanos comunes cuentan como 1/2 DG.",
      "▶ Individuos embrujados: Consideran al personaje como un amigo de confianza y acudirán en su defensa. Los sujetos obedecen cualquier orden del personaje, siempre y cuando no sean obviamente peligrosas y no contradigan su alineamiento.",
      "▶ Duración: El embrujo dura hasta que se disipa, el portador se quita el anillo o lo cancela."
    ]
  },
  {
    nombre: "Anillo de control vegetal",
    categoria: "anillo",
    tirada: "11-16",
    descripcion: [
      "Otorga el poder de controlar plantas.",
      "▶ Objetivo: Todas las plantas (incluyendo los monstruos vegetales) en un área de 10’ cuadrados.",
      "▶ Alcance: Hasta 60’.",
      "▶ Órdenes: Se puede ordenar a las plantas afectadas que se muevan como desee el personaje.",
      "▶ Concentración: El efecto dura mientras el portador del anillo se concentre."
    ]
  },
  {
    nombre: "Anillo de engaño",
    categoria: "anillo",
    tirada: "17-26",
    descripcion: [
      "El portador cree estar bajo los efectos de otro tipo de anillo mágico.",
      "▶ Tipo: El Árbitro debe determinar el otro tipo de anillo (como un anillo de protección o un anillo de reflejo mágico).",
      "▶ Descripción: El Árbitro debe tratar de engañar al jugador para que crea que el personaje está bajo los efectos del otro anillo, revelando la verdad en algún momento importante."
    ]
  },
  {
    nombre: "Anillo de invocación djinni",
    categoria: "anillo",
    tirada: "27-29",
    descripcion: [
      "Este anillo otorga el poder de invocar a un djinni.",
      "▶ Duración del servicio: El djinni servirá al personaje que lo ha invocado durante 24 horas.",
      "▶ Órdenes: El djinni solo servirá al personaje que lo haya invocado; otro personaje que tome el anillo no tiene poder alguno sobre el djinni.",
      "▶ Frecuencia de uso: El anillo puede usarse una vez al día."
    ]
  },
  {
    nombre: "Anillo de resistencia al fuego",
    categoria: "anillo",
    tirada: "30-39",
    descripcion: [
      "Otorga protección contra el fuego.",
      "▶ Fuego normal: Inmune al fuego no mágico.",
      "▶ Bonificación a la salvación: Obtiene +2 a todas las tiradas de salvación contra hechizos o ataques de aliento de fuego.",
      "▶ Daño de fuego: Se reduce en 1 punto por cada dado lanzado. Cada dado causa un mínimo de 1 punto de daño."
    ]
  },
  {
    nombre: "Anillo de invisibilidad",
    categoria: "anillo",
    tirada: "40-50",
    descripcion: [
      "El portador se vuelve invisible.",
      "▶ Atacar: Si el sujeto ataca o lanza un hechizo, la invisibilidad se rompe.",
      "▶ Frecuencia de uso: Una vez por turno."
    ]
  },
  {
    nombre: "Anillo de protección +1, radio de 5’",
    categoria: "anillo",
    tirada: "51-55",
    descripcion: [
      "Los aliados a 5’ o menos del portador se benefician del poder protector del anillo.",
      "▶ Clase de Armadura: +1 a CA.",
      "▶ Tiradas de salvación: +1 a todas las salvaciones."
    ]
  },
  {
    nombre: "Anillo de protección +1",
    categoria: "anillo",
    tirada: "56-70",
    descripcion: [
      "Otorga protección contra el daño.",
      "▶ Clase de Armadura: +1 a CA.",
      "▶ Tiradas de salvación: +1 a todas las salvaciones."
    ]
  },
  {
    nombre: "Anillo de regeneración",
    categoria: "anillo",
    tirada: "71-72",
    descripcion: [
      "El portador se cura a un ritmo acelerado.",
      "▶ Ritmo: El portador recupera 1 punto de golpe cada ronda.",
      "▶ Extremidades cercenadas: Vuelven a crecer. La velocidad depende del tamaño de la extremidad.",
      "▶ Daños por fuego o ácido: No pueden regenerarse.",
      "▶ Muerte: El anillo no funciona si el portador se ve reducido a 0 o menos puntos de golpe."
    ]
  },
  {
    nombre: "Anillo de almacenamiento de hechizos",
    categoria: "anillo",
    tirada: "73-74",
    descripcion: [
      "Almacena una cantidad de hechizos mágicos que el portador puede liberar cuando desee.",
      "▶ Capacidad: El anillo guarda 1d6 hechizos. Estos hechizos se pueden activar y recargar, pero no cambiar.",
      "▶ Tipo de magia: Hay un 20% de posibilidades de hechizos divinos, de lo contrario son hechizos arcanos.",
      "▶ Conocimiento: El portador del anillo sabe qué hechizos contiene.",
      "▶ Activar: El portador puede activar los hechizos del anillo a voluntad (hasta un hechizo por ronda).",
      "▶ Nivel del lanzador: Para los hechizos cuyos efectos varían según el nivel del lanzador, el portador del anillo es tratado como un conjurador del nivel más bajo requerido.",
      "▶ Recarga: Una vez se haya lanzado un hechizo, no se puede usar hasta que se recargue. El hechizo agotado debe lanzarse directamente al anillo."
    ]
  },
  {
    nombre: "Anillo de reflejo mágico",
    categoria: "anillo",
    tirada: "75-80",
    descripcion: [
      "Los hechizos lanzados al portador de este anillo se reflejan a su origen.",
      "▶ Cargas: El anillo pierde sus poderes tras haber reflejado 2d6 hechizos."
    ]
  },
  {
    nombre: "Anillo de telequinesis",
    categoria: "anillo",
    tirada: "81-82",
    descripcion: [
      "Otorga el poder de mover objetos o criaturas en un radio de 120’ mediante la concentración.",
      "▶ Peso: Se pueden mover pesos de hasta 2 000 monedas.",
      "▶ Movimiento: El objetivo puede ser movido hasta 20’ por ronda en la dirección que desee el portador (incluso verticalmente).",
      "▶ Resistir: Si el objetivo es una criatura, puede hacer una tirada de salvación contra hechizos para resistirse.",
      "▶ Concentración: Si se interrumpe la concentración del portador, el objetivo caerá."
    ]
  },
  {
    nombre: "Anillo de caminar sobre el agua",
    categoria: "anillo",
    tirada: "83-88",
    descripcion: [
      "Otorga el poder de caminar sobre la superficie del agua sin hundirse."
    ]
  },
  {
    nombre: "Anillo de debilidad",
    categoria: "anillo",
    tirada: "89-94",
    descripcion: [
      "Un anillo maldito que debilita a su portador.",
      "▶ Efecto: A las 6 rondas de ponerse el anillo, la FUE del portador se reduce a 3.",
      "▶ Quitar: El anillo no se puede quitar.",
      "▶ Disipar: La maldición solo puede eliminarse mediante la magia (extirpar maldición) o, a decisión del Árbitro, realizando una misión especial."
    ]
  },
  {
    nombre: "Anillo de deseos (1-2)",
    categoria: "anillo",
    tirada: "95-96",
    descripcion: [
      "Concede deseos a su portador.",
      "▶ Cargas: La cantidad de deseos concedidos es 1-2. La magia del anillo se gasta una vez se hayan concedido todos."
    ]
  },
  {
    nombre: "Anillo de deseos (1-3)",
    categoria: "anillo",
    tirada: "97",
    descripcion: [
      "Concede 1-3 deseos."
    ]
  },
  {
    nombre: "Anillo de deseos (2-4)",
    categoria: "anillo",
    tirada: "98",
    descripcion: [
      "Concede 2-4 deseos."
    ]
  },
  {
    nombre: "Anillo de visión de rayos X",
    categoria: "anillo",
    tirada: "99-00",
    descripcion: [
      "Otorga el poder de ver a través de objetos sólidos.",
      "▶ A través de materiales densos: Es posible hasta 60’ a través de materiales menos densos (tela, agua, madera).",
      "▶ A través de la piedra: Se puede ver hasta 30’.",
      "▶ Obstrucciones: El oro y el plomo bloquean los efectos del anillo.",
      "▶ Buscar: Cuando se usa con el propósito de buscar, garantiza que el portador se dará cuenta de cualquier puerta secreta o trampas en el área de 10’ que se está examinando.",
      "▶ Concentración: Usar este anillo requiere concentración (el portador no puede moverse).",
      "▶ Frecuencia de uso: Una vez por turno."
    ]
  },

  // ============================================================
  // BASTONES, VARAS Y VARITAS MÁGICAS
  // ============================================================
  {
    nombre: "Vara de cancelación",
    categoria: "vara",
    tirada: "1-8",
    descripcion: [
      "Drena el encantamiento de un objeto mágico al tocarlo.",
      "▶ En combate: Su uso requiere una tirada de ataque contra CA 9 [10] (el Árbitro puede cambiar este valor si el objeto que se intenta drenar está siendo usado).",
      "▶ Efecto: El objeto tocado pierde todas sus propiedades mágicas.",
      "▶ Uso único: Solo tiene una carga: este objeto solo puede usarse una vez."
    ]
  },
  {
    nombre: "Bastón de mando",
    categoria: "baston",
    tirada: "9-11",
    descripcion: [
      "Otorga el poder de controlar animales, humanos y plantas.",
      "Controlar animales: ▶ Objetivo: 1d6 animales corrientes o 1 animal gigante. ▶ Resistir: No se permite salvación. ▶ Alcance visual. ▶ Concentración. ▶ Cuando la concentración termina: reacción -1. ▶ Frecuencia: una vez por turno.",
      "Controlar humanos: ▶ Uso: humano a 60’, un objetivo por ronda. ▶ Resistir: salvación contra hechizos con -2. ▶ Máximo: 6 DG de humanos. ▶ Individuos embrujados: consideran al personaje amigo. ▶ Duración: indefinida hasta que se disipe o cancele.",
      "Controlar plantas: ▶ Objetivo: plantas en un área de 10’ cuadrados a 60’. ▶ Órdenes: mover o enredar. ▶ Concentración."
    ]
  },
  {
    nombre: "Bastón de sanación",
    categoria: "baston",
    tirada: "12-21",
    descripcion: [
      "Tiene el poder de curar a quien toque.",
      "▶ Magia divina: Solo los hechiceros divinos pueden usarlo.",
      "▶ Efecto: Cada uso recupera 1d6+1 puntos de golpe.",
      "▶ Límite: Puede usarse sobre cualquier individuo una vez al día.",
      "▶ Cargas: No consume cargas; puede usarse un número ilimitado de veces."
    ]
  },
  {
    nombre: "Bastón de poder",
    categoria: "baston",
    tirada: "22-23",
    descripcion: [
      "Este objeto de gran poder mágico puede usarse como arma en el combate y puede evocar cinco efectos mágicos diferentes.",
      "▶ Magia arcana: Solo los hechiceros arcanos pueden usarlo.",
      "▶ Cuerpo a cuerpo: Al gastar una carga, y con un impacto exitoso, inflige 2d6 de daño.",
      "▶ Cono de frío: Conjura un cono de energía congelante de 60’ de largo y 30’ de ancho en su extremo. Las criaturas atrapadas sufren 8d6 de daño (salvación contra hechizos para reducir a la mitad).",
      "▶ Hechizos: Puede lanzar: bola de fuego (8d6), luz continua, relámpago (8d6), telequinesis (hasta 2 400 monedas).",
      "▶ Torbellino: Invoca un torbellino de 70’ de alto, 20’ de ancho en la parte superior y 10’ en la base. Dura 3 rondas y se mueve a 120’ (40’). Todas las criaturas en su camino sufren 2d6 de daño. Las criaturas de menos de 2 DG son empujadas (salvación contra muerte).",
      "▶ Sacrificio: El portador puede sacrificar el bastón partiéndolo en dos. Al hacerlo, se desata una bola de fuego de 30’ de radio que inflige 8 puntos de daño por cada carga restante. El portador también sufre este daño."
    ]
  },
  {
    nombre: "Bastón de serpientes",
    categoria: "baston",
    tirada: "24-28",
    descripcion: [
      "Un bastón mágico con el poder de convertirse en una serpiente.",
      "▶ Magia divina: Solo los hechiceros divinos pueden usarlo.",
      "▶ Cuerpo a cuerpo: Se considera un bastón con una bonificación de +1 a sus ataques y daño.",
      "▶ Con un golpe exitoso: En una criatura de tamaño humano o más pequeña: el portador puede pronunciar las palabras mágicas, convirtiendo el bastón en una serpiente que se enrolla alrededor de la víctima.",
      "▶ Víctima: Debe realizar una tirada de salvación contra hechizos o quedará inmovilizada. La víctima está completamente indefensa mientras la serpiente la retiene (1d4 turnos o hasta que el portador lo ordene).",
      "▶ Serpiente: CA 5 [14], DG 3 (20 PG), MV 60’ (20’).",
      "▶ Cuando la víctima es liberada: La serpiente vuelve a su dueño y se transforma en el bastón (se cura de cualquier daño que haya sufrido).",
      "▶ Si la serpiente muere: No se transforma en bastón y pierde su naturaleza mágica.",
      "▶ Cargas: No consume cargas; puede usarse un número ilimitado de veces."
    ]
  },
  {
    nombre: "Bastón de golpe",
    categoria: "baston",
    tirada: "29-31",
    descripcion: [
      "Se usa como un arma mágica de combate cuerpo a cuerpo.",
      "▶ Gastar una carga: Inflige 2d6 de daño con un golpe exitoso.",
      "▶ Frecuencia de uso: Solo puede usarse una carga por golpe."
    ]
  },
  {
    nombre: "Bastón de marchitamiento",
    categoria: "baston",
    tirada: "32-34",
    descripcion: [
      "Las criaturas golpeadas por el bastón envejecen mágicamente.",
      "▶ Magia divina: Solo los hechiceros divinos pueden usarlo.",
      "▶ Efecto: El objetivo envejece 10 años. Las criaturas mueren al alcanzar su esperanza de vida.",
      "▶ Especies longevas: Ignoran los efectos de la vejez hasta cierto punto (por ejemplo, los elfos pueden ignorar hasta 200 años de vejez, los enanos 50, etc.).",
      "▶ Criaturas no muertas: Son inmunes al bastón."
    ]
  },
  {
    nombre: "Bastón de hechicería",
    categoria: "baston",
    tirada: "35",
    descripcion: [
      "Este objeto de gran poder mágico puede usarse como arma en el combate y puede evocar una gran variedad de efectos mágicos diferentes.",
      "▶ Magia arcana: Solo los hechiceros arcanos pueden usarlo.",
      "▶ Cuerpo a cuerpo: Se considera un bastón con una bonificación de +1 a sus tiradas de ataque y daño.",
      "▶ Golpear: Al gastar una carga, y con un impacto exitoso, inflige 2d6 de daño.",
      "▶ Cono de frío: Conjura un cono de energía congelante de 60’ de largo y 30’ de ancho en su extremo. Las criaturas atrapadas sufren 8d6 de daño (salvación contra hechizos para reducir a la mitad).",
      "▶ Parálisis: Conjura un cono de energía mágica de 60’ de largo y 30’ de ancho. Las criaturas atrapadas quedan paralizadas durante 6 turnos (salvación contra hechizos para evitarlo).",
      "▶ Hechizos: Puede lanzar: atravesar pared, bola de fuego (8d6), conjurar elemental (8 DG), invisibilidad, luz continua, relámpago (8d6), telaraña, telequinesis (hasta 2 400 monedas).",
      "▶ Torbellino: Invoca un torbellino de 70’ de alto, 20’ de ancho en la parte superior y 10’ en la base. Dura 3 rondas y se mueve a 120’ (40’). Todas las criaturas en su camino sufren 2d6 de daño. Las criaturas de menos de 2 DG son empujadas (salvación contra muerte).",
      "▶ Sacrificio: El portador puede sacrificar el bastón partiéndolo en dos. Al hacerlo, se desata una bola de fuego de 30’ de radio que inflige 8 puntos de daño por cada carga restante. El portador también sufre este daño."
    ]
  },
  {
    nombre: "Varita de frío",
    categoria: "varita",
    tirada: "36-40",
    descripcion: [
      "Conjura un cono de energía congelante.",
      "▶ Área: 60’ de largo y 30’ de ancho en su extremo.",
      "▶ Criaturas afectadas por el cono: Sufren 6d6 de daño (tirada de salvación contra varitas para reducir el daño a la mitad)."
    ]
  },
  {
    nombre: "Varita de detección de enemigos",
    categoria: "varita",
    tirada: "41-45",
    descripcion: [
      "Otorga el poder de detectar enemigos cercanos.",
      "▶ Gastar una carga: Hace que los enemigos a 60’ brillen con un aura que los rodea.",
      "▶ Enemigos ocultos: Incluso los enemigos ocultos o invisibles se ven afectados."
    ]
  },
  {
    nombre: "Varita de miedo",
    categoria: "varita",
    tirada: "46-50",
    descripcion: [
      "Conjura un cono de energía mágica que horroriza a aquellos que alcanza.",
      "▶ Área: 60’ de largo y 30’ de ancho en su extremo.",
      "▶ Criaturas afectadas: Quedan aterrorizadas y huyen del portador de la varita durante 30 rondas. Pueden hacer una tirada de salvación contra varitas para negar el efecto."
    ]
  },
  {
    nombre: "Varita de bolas de fuego",
    categoria: "varita",
    tirada: "51-55",
    descripcion: [
      "Invoca bolas de fuego.",
      "▶ Alcance: Un torrente de llamas surgen de la varita hacia un área de hasta 240’ de distancia.",
      "▶ Área: La llama detona en una esfera de 40’ de diámetro.",
      "▶ Criaturas afectadas: Sufren 6d6 de daño (tirada de salvación contra varitas para reducir el daño a la mitad)."
    ]
  },
  {
    nombre: "Varita de ilusión",
    categoria: "varita",
    tirada: "56-60",
    descripcion: [
      "Al gastar una carga, el portador puede manifestar una ilusión. Funciona de la misma manera que el hechizo fuerza fantasmal, excepto:",
      "▶ Concentración: Es necesaria para mantener la ilusión. El portador puede moverse hasta la mitad de su movimiento normal mientras se concentra. La concentración se interrumpe si el portador ataca, lanza un hechizo o es atacado."
    ]
  },
  {
    nombre: "Varita de relámpagos",
    categoria: "varita",
    tirada: "61-65",
    descripcion: [
      "Invoca poderosos rayos eléctricos.",
      "▶ Origen: El rayo puede originarse en cualquier punto a 180’.",
      "▶ Área: El rayo mide 60’ de largo y 5’ de ancho.",
      "▶ Criaturas afectadas: Sufren 6d6 de daño (tirada de salvación contra varitas para reducir a la mitad).",
      "▶ Rebote: Si el rayo impacta sobre una barrera sólida antes de alcanzar toda su extensión, el rayo rebota y viaja cualquier distancia restante en dirección al lanzador."
    ]
  },
  {
    nombre: "Varita de detección mágica",
    categoria: "varita",
    tirada: "66-70",
    descripcion: [
      "Otorga el poder de detectar magia cercana.",
      "▶ Gastar una carga: Hace que todos los objetos mágicos a 20’ brillen.",
      "▶ Objetos ocultos: También brillan, aunque la luz podría no ser visible."
    ]
  },
  {
    nombre: "Varita de detección de metales",
    categoria: "varita",
    tirada: "71-75",
    descripcion: [
      "Otorga el poder de detectar metales de cualquier tipo.",
      "▶ Gastar una carga: Hace que la varita apunte hacia el metal más cercano a 20’.",
      "▶ Tipo: Revela qué tipo de metal es.",
      "▶ Masa mínima: Solo se detectan masas de metal de al menos 1 000 monedas de peso."
    ]
  },
  {
    nombre: "Varita de negación",
    categoria: "varita",
    tirada: "76-80",
    descripcion: [
      "Tiene el poder de negar los efectos de otras varitas o bastones.",
      "▶ Declarar intención: Antes de la tirada de iniciativa, el portador de la varita debe declarar su intención de usarla.",
      "▶ Objetivo: Otra varita o bastón.",
      "▶ Efecto: Los efectos del objetivo se anulan durante una ronda."
    ]
  },
  {
    nombre: "Varita de parálisis",
    categoria: "varita",
    tirada: "81-85",
    descripcion: [
      "Conjura un cono de energía paralizante.",
      "▶ Área: 60’ de largo y 30’ de ancho en su extremo.",
      "▶ Criaturas afectadas: Quedan paralizados durante 6 turnos (tirada de salvación contra varitas para negar el efecto)."
    ]
  },
  {
    nombre: "Varita de polimorfia",
    categoria: "varita",
    tirada: "86-90",
    descripcion: [
      "Al gastar una carga, el portador u otra criatura a 60’ se convierte en otro tipo de criatura a elección del portador. Funciona de la misma manera que los hechizos polimorfizarse a sí mismo y polimorfizar a otro.",
      "▶ Resistir: Un sujeto reticente puede realizar una tirada de salvación contra varitas para negar el efecto."
    ]
  },
  {
    nombre: "Varita de detección de puertas secretas",
    categoria: "varita",
    tirada: "91-95",
    descripcion: [
      "Revela la ubicación de cualquier puerta secreta a 20’."
    ]
  },
  {
    nombre: "Varita de detección de trampas",
    categoria: "varita",
    tirada: "96-00",
    descripcion: [
      "Revela la ubicación de cualquier trampa a 20’."
    ]
  },

  // ============================================================
  // PERGAMINOS Y MAPAS MÁGICOS
  // ============================================================
  {
    nombre: "Pergamino de 1 hechizo",
    categoria: "pergamino",
    tirada: "1-15",
    descripcion: [
      "Pergamino que contiene un hechizo arcano o divino de nivel 1 (o superior, según la tirada).",
      "Puede ser usado por un lanzador de conjuros de la clase adecuada."
    ]
  },
  {
    nombre: "Pergamino de 2 hechizos",
    categoria: "pergamino",
    tirada: "16-25",
    descripcion: [
      "Pergamino con dos hechizos."
    ]
  },
  {
    nombre: "Pergamino de 3 hechizos",
    categoria: "pergamino",
    tirada: "26-31",
    descripcion: [
      "Pergamino con tres hechizos."
    ]
  },
  {
    nombre: "Pergamino de 5 hechizos",
    categoria: "pergamino",
    tirada: "32-34",
    descripcion: [
      "Pergamino con cinco hechizos."
    ]
  },
  {
    nombre: "Pergamino de 7 hechizos",
    categoria: "pergamino",
    tirada: "35",
    descripcion: [
      "Pergamino con siete hechizos."
    ]
  },
  {
    nombre: "Pergamino maldito",
    categoria: "pergamino",
    tirada: "36-40",
    descripcion: [
      "Pergamino que parece normal pero contiene una maldición al ser leído."
    ]
  },
  {
    nombre: "Pergamino de protección contra elementales",
    categoria: "pergamino",
    tirada: "41-50",
    descripcion: [
      "Cuando se usa, conjura un círculo de protección de 10’ de radio alrededor del lector.",
      "▶ Efecto: Ningún elemental puede entrar en el círculo.",
      "▶ Movimiento: Si el lector se mueve, el círculo de protección lo sigue.",
      "▶ Ataques a distancia: El círculo no impide que los elementales usen magia o ataques a distancia contra los que están dentro.",
      "▶ Romper: El círculo se rompe si alguien de dentro ataca cuerpo a cuerpo a un elemental.",
      "▶ Duración: 2 turnos, a menos que se rompa."
    ]
  },
  {
    nombre: "Pergamino de protección contra licántropos",
    categoria: "pergamino",
    tirada: "51-60",
    descripcion: [
      "Cuando se usa, conjura un círculo de protección de 10’ de radio alrededor del lector.",
      "▶ Efecto: Varios licántropos son expulsados y no pueden entrar en el círculo. Número según DG: 1-3 DG: 1d10, 4-5 DG: 1d8, 6+ DG: 1d4.",
      "▶ Movimiento: Si el lector se mueve, el círculo lo sigue.",
      "▶ Ataques a distancia: El círculo no impide que los licántropos usen magia o ataques a distancia.",
      "▶ Romper: Se rompe si alguien de dentro ataca cuerpo a cuerpo a un licántropo.",
      "▶ Duración: 6 turnos, a menos que se rompa."
    ]
  },
  {
    nombre: "Pergamino de protección contra magia",
    categoria: "pergamino",
    tirada: "61-65",
    descripcion: [
      "Invoca una barrera que impide el paso de hechizos y efectos mágicos.",
      "▶ Efecto: La barrera impide que la magia entre en el círculo, pero también que lo abandone.",
      "▶ Duración: 1d4 turnos.",
      "▶ Disipar: Solo un deseo puede disipar la barrera."
    ]
  },
  {
    nombre: "Pergamino de protección contra no muertos",
    categoria: "pergamino",
    tirada: "66-75",
    descripcion: [
      "Cuando se usa, conjura un círculo de protección de 10’ de radio alrededor del lector.",
      "▶ Efecto: Varios no muertos son expulsados y no pueden entrar en el círculo. Número según DG: 1-3 DG: 2d12, 4-5 DG: 2d6, 6+ DG: 1d6.",
      "▶ Movimiento: Si el lector se mueve, el círculo lo sigue.",
      "▶ Ataques a distancia: El círculo no impide que los no muertos usen magia o ataques a distancia.",
      "▶ Romper: Se rompe si alguien de dentro ataca cuerpo a cuerpo a un no muerto.",
      "▶ Duración: 6 turnos, a menos que se rompa."
    ]
  },
  {
    nombre: "Mapa del tesoro I",
    categoria: "mapa",
    tirada: "76-78",
    descripcion: [
      "Mapa que lleva a un tesoro que contiene 1 objeto mágico."
    ]
  },
  {
    nombre: "Mapa del tesoro II",
    categoria: "mapa",
    tirada: "79-80",
    descripcion: [
      "Mapa que lleva a un tesoro que contiene 1d6 × 10 gemas y 2d10 joyas."
    ]
  },
  {
    nombre: "Mapa del tesoro III",
    categoria: "mapa",
    tirada: "81-82",
    descripcion: [
      "Mapa que lleva a un tesoro que contiene 2 objetos mágicos."
    ]
  },
  {
    nombre: "Mapa del tesoro IV",
    categoria: "mapa",
    tirada: "83",
    descripcion: [
      "Mapa que lleva a un tesoro que contiene 3 objetos mágicos (no espadas)."
    ]
  },
  {
    nombre: "Mapa del tesoro V",
    categoria: "mapa",
    tirada: "84",
    descripcion: [
      "Mapa que lleva a un tesoro que contiene 3 objetos mágicos + 1 poción."
    ]
  },
  {
    nombre: "Mapa del tesoro VI",
    categoria: "mapa",
    tirada: "85",
    descripcion: [
      "Mapa que lleva a un tesoro que contiene 3 objetos mágicos, 1 pergamino y 1 poción."
    ]
  },
  {
    nombre: "Mapa del tesoro VII",
    categoria: "mapa",
    tirada: "86",
    descripcion: [
      "Mapa que lleva a un tesoro que contiene 5d6 gemas y 2 objetos mágicos."
    ]
  },
  {
    nombre: "Mapa del tesoro VIII",
    categoria: "mapa",
    tirada: "87-90",
    descripcion: [
      "Mapa que lleva a un tesoro por valor de 1d4 × 1 000 mo."
    ]
  },
  {
    nombre: "Mapa del tesoro IX",
    categoria: "mapa",
    tirada: "91-93",
    descripcion: [
      "Mapa que lleva a un tesoro por valor de 5d6 × 1 000 mo."
    ]
  },
  {
    nombre: "Mapa del tesoro X",
    categoria: "mapa",
    tirada: "94",
    descripcion: [
      "Mapa que lleva a un tesoro por valor de 5d6 × 1 000 mo y un objeto mágico."
    ]
  },
  {
    nombre: "Mapa del tesoro XI",
    categoria: "mapa",
    tirada: "95-96",
    descripcion: [
      "Mapa que lleva a un tesoro por valor de 5d6 × 1 000 mo y 5d6 gemas."
    ]
  },
  {
    nombre: "Mapa del tesoro XII",
    categoria: "mapa",
    tirada: "97-98",
    descripcion: [
      "Mapa que lleva a un tesoro por valor de 6d6 × 1 000 mo."
    ]
  },

  // ============================================================
  // ESPADAS MÁGICAS
  // ============================================================
  {
    nombre: "Espada -1, maldita",
    categoria: "espada",
    tirada: "1-2",
    descripcion: [
      "Espada maldita que otorga -1 a las tiradas de ataque y daño.",
      "No se puede desechar fácilmente; requiere extirpar maldición."
    ]
  },
  {
    nombre: "Espada -2, maldita",
    categoria: "espada",
    tirada: "3-4",
    descripcion: [
      "Espada maldita que otorga -2 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Espada +1",
    categoria: "espada",
    tirada: "5-44",
    descripcion: [
      "Espada mágica que otorga +1 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Espada +1, +2 vs licántropos",
    categoria: "espada",
    tirada: "45-50",
    descripcion: [
      "Espada +1 que otorga un +2 adicional contra licántropos."
    ]
  },
  {
    nombre: "Espada +1, +2 vs hechiceros",
    categoria: "espada",
    tirada: "51-56",
    descripcion: [
      "Espada +1 que otorga un +2 adicional contra hechiceros arcanos."
    ]
  },
  {
    nombre: "Espada +1, +3 vs dragones",
    categoria: "espada",
    tirada: "57-61",
    descripcion: [
      "Espada +1 que otorga un +3 adicional contra dragones."
    ]
  },
  {
    nombre: "Espada +1, +3 vs criaturas encantadas",
    categoria: "espada",
    tirada: "62-66",
    descripcion: [
      "Espada +1 que otorga un +3 adicional contra criaturas encantadas (como dríades, ninfas, etc.)."
    ]
  },
  {
    nombre: "Espada +1, +3 vs criaturas que se regeneran",
    categoria: "espada",
    tirada: "67-71",
    descripcion: [
      "Espada +1 que otorga un +3 adicional contra criaturas que se regeneran (como trolls)."
    ]
  },
  {
    nombre: "Espada +1, +3 vs no muertos",
    categoria: "espada",
    tirada: "72-76",
    descripcion: [
      "Espada +1 que otorga un +3 adicional contra no muertos."
    ]
  },
  {
    nombre: "Espada +1, drenaje de energía",
    categoria: "espada",
    tirada: "77",
    descripcion: [
      "Drena la energía vital de sus víctimas.",
      "▶ Con un golpe exitoso: El portador puede ordenar a la espada que drene la energía vital de su víctima.",
      "▶ Drenar energía: Además del daño, el objetivo pierde permanentemente un nivel de experiencia (o Dado de Golpe).",
      "▶ Cargas: La espada puede drenar un total de 1d4+4 niveles. Una vez agotadas, se convierte en una espada mágica +1."
    ]
  },
  {
    nombre: "Espada +1, flamígera",
    categoria: "espada",
    tirada: "78-81",
    descripcion: [
      "Estalla en llamas cuando el portador lo desea.",
      "▶ Iluminan: En un radio de 30’.",
      "▶ Puede incendiar objetos: Se considera una antorcha.",
      "▶ Inflige daño de fuego.",
      "▶ Bonificación al ataque: +2 contra trolls, +2 contra criaturas aladas, +2 contra treants, +3 contra no muertos.",
      "▶ Duración: La espada arde hasta que se le ordena apagarse."
    ]
  },
  {
    nombre: "Espada +1, luz",
    categoria: "espada",
    tirada: "82-89",
    descripcion: [
      "El portador puede ordenar a la espada que emita luz en un radio de 30’."
    ]
  },
  {
    nombre: "Espada +1, encontrar objetos",
    categoria: "espada",
    tirada: "90-92",
    descripcion: [
      "Otorga al portador la habilidad de detectar la presencia de objetos a 120’.",
      "▶ Efecto: Funciona como el hechizo encontrar objeto.",
      "▶ Frecuencia: Puede usarse una vez al día."
    ]
  },
  {
    nombre: "Espada +1, deseos",
    categoria: "espada",
    tirada: "93",
    descripcion: [
      "Concede deseos a su portador.",
      "▶ Cargas: La espada puede conceder un total de 1d4 deseos.",
      "▶ Deseos: El portador debe pronunciar el deseo en voz alta."
    ]
  },
  {
    nombre: "Espada +2",
    categoria: "espada",
    tirada: "94-96",
    descripcion: [
      "Espada mágica que otorga +2 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Espada +2, embrujar persona",
    categoria: "espada",
    tirada: "97-98",
    descripcion: [
      "Otorga al portador el poder de hechizar a otras personas.",
      "▶ Efecto: Funciona como el hechizo encantar persona.",
      "▶ Frecuencia: Puede usarse hasta tres veces a la semana."
    ]
  },
  {
    nombre: "Espada +3",
    categoria: "espada",
    tirada: "99-00",
    descripcion: [
      "Espada mágica que otorga +3 a las tiradas de ataque y daño."
    ]
  },

  // ============================================================
  // ARMAS MÁGICAS (excepto espadas)
  // ============================================================
  {
    nombre: "Flecha +1 (3d10 flechas)",
    categoria: "arma",
    tirada: "1-2",
    descripcion: [
      "3d10 flechas mágicas que otorgan +1 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Flecha +1 (10 / 2d6 flechas)",
    categoria: "arma",
    tirada: "3-12",
    descripcion: [
      "Para personajes básicos: 10 flechas +1. Para personajes expertos: 2d6 flechas +1."
    ]
  },
  {
    nombre: "Flechas +2 (1d6 flechas)",
    categoria: "arma",
    tirada: "13-18",
    descripcion: [
      "1d6 flechas mágicas que otorgan +2 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Hacha +1",
    categoria: "arma",
    tirada: "19-27",
    descripcion: [
      "Hacha mágica que otorga +1 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Hacha +2",
    categoria: "arma",
    tirada: "28-30",
    descripcion: [
      "Hacha mágica que otorga +2 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Arco +1",
    categoria: "arma",
    tirada: "31-33",
    descripcion: [
      "Arco mágico que otorga +1 a las tiradas de ataque y daño con sus flechas."
    ]
  },
  {
    nombre: "Saeta +1 (2d6 saetas)",
    categoria: "arma",
    tirada: "34-43",
    descripcion: [
      "2d6 saetas mágicas que otorgan +1 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Saeta +1 (3d10 saetas)",
    categoria: "arma",
    tirada: "44-45",
    descripcion: [
      "3d10 saetas mágicas que otorgan +1 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Saeta +2 (1d6 saetas)",
    categoria: "arma",
    tirada: "46-52",
    descripcion: [
      "1d6 saetas mágicas que otorgan +2 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Daga +1",
    categoria: "arma",
    tirada: "53-55",
    descripcion: [
      "Daga mágica que otorga +1 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Daga +2, +3 contra orcos, goblins y kobolds",
    categoria: "arma",
    tirada: "56",
    descripcion: [
      "Daga +2 que otorga un +3 adicional contra orcos, goblins y kobolds."
    ]
  },
  {
    nombre: "Maza +1",
    categoria: "arma",
    tirada: "57-64",
    descripcion: [
      "Maza mágica que otorga +1 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Maza +2",
    categoria: "arma",
    tirada: "65-67",
    descripcion: [
      "Maza mágica que otorga +2 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Maza +3",
    categoria: "arma",
    tirada: "68",
    descripcion: [
      "Maza mágica que otorga +3 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Honda +1",
    categoria: "arma",
    tirada: "69-74",
    descripcion: [
      "Honda mágica que otorga +1 a las tiradas de ataque y daño con sus proyectiles."
    ]
  },
  {
    nombre: "Lanza +1",
    categoria: "arma",
    tirada: "75-82",
    descripcion: [
      "Lanza mágica que otorga +1 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Lanza +2",
    categoria: "arma",
    tirada: "83-86",
    descripcion: [
      "Lanza mágica que otorga +2 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Lanza +3",
    categoria: "arma",
    tirada: "87",
    descripcion: [
      "Lanza mágica que otorga +3 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Martillo de guerra +1",
    categoria: "arma",
    tirada: "88-94",
    descripcion: [
      "Martillo de guerra mágico que otorga +1 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Martillo de guerra +2",
    categoria: "arma",
    tirada: "95-99",
    descripcion: [
      "Martillo de guerra mágico que otorga +2 a las tiradas de ataque y daño."
    ]
  },
  {
    nombre: "Martillo de guerra enano +3",
    categoria: "arma",
    tirada: "00",
    descripcion: [
      "Martillo de guerra +3 que, en manos de un enano, puede usarse como arma arrojadiza (alcance 60’) y vuelve a la mano del portador."
    ]
  },

  // ============================================================
  // REGLAS PARA ESPADAS INTELIGENTES (no son objetos individuales)
  // ============================================================
  {
    nombre: "Espada inteligente (reglas)",
    categoria: "regla",
    tirada: "",
    descripcion: [
      "Algunas espadas mágicas tienen inteligencia y personalidad propias.",
      "Probabilidad: 30% de que una espada mágica sea inteligente.",
      "Propósito especial: 1 entre 20.",
      "Características: INT 1d6+6 (12 si propósito especial), comunicación según INT (empatía o habla), alineamiento aleatorio, poderes sensoriales y extraordinarios.",
      "Ego: 1d12 (12 si propósito especial).",
      "Chequeos de control: cuando el portador toca la espada, se reduce a la mitad de PG, encuentra otra arma mágica, tiene distinto alineamiento, o se da una situación de propósito especial.",
      "Si la espada toma el control, el Árbitro decide su comportamiento.",
      "Poderes sensoriales: detectar bien/mal, gemas, magia, metales, arquitectura cambiante, pendientes, trampas, puertas secretas, objetos invisibles.",
      "Poderes extraordinarios: clariaudiencia, clarividencia, leer pensamientos, daño adicional (x4), vuelo, sanación, ilusión, levitación, telequinesis, telepatía, teletransporte, visión de rayos X.",
      "Propósito especial: matar a un tipo específico de criatura o personaje. Otorga poder de alineamiento adicional (parálisis, +1 salvación, o petrificación según alineamiento)."
    ]
  }
];

// ============================================================
// EXPORTACIÓN PARA NAVEGADOR Y NODE.JS
// ============================================================

if (typeof window !== 'undefined') {
  window.TESOROS_DB = { todos: TESOROS };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TESOROS };
}