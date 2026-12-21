// ============================================================
// BESTIARIO COMPLETO - Old-School Essentials (Fantasía clásica)
// Generado desde Bestiario.txt
// ============================================================

const BESTIARIO = [
  // ============================================================
  // PARTE 1 - Abeja asesina hasta Cocodrilo
  // ============================================================
  {
    nombre: "Abeja asesina",
    ca: "7 [12]",
    dg: "½* (2 PG)",
    ataque: "1 × aguijón (1d3 + veneno + aguijón)",
    gac0: "19 [0]",
    mv: "150’ (50’) volando",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "9",
    al: "Neutral",
    px: "6 (guardia: 13, reina: 25)",
    na: "1d6 (5d6)",
    tt: "Miel",
    notas: [
      "Agresiva: Suele atacar a cualquier objetivo cercano. Ataca a cualquier intruso a 30’ de su colmena.",
      "Muere tras atacar: Si consigue impactar con su aguijón, la abeja asesina muere.",
      "Veneno: Causa la muerte (tirada de salvación contra veneno).",
      "Aguijón: Inflige 1 punto de daño por ronda, ya que el aguijón se queda clavado en la piel. Es necesario gastar una ronda para quitarlo.",
      "Reina: Una reina abeja de 2DG vive en cada colmena. La reina no muere cuando impacta con su aguijón.",
      "Guardias: Al menos 10 abejas (4 o más las cuales tienen 1DG) permanecen cerca de la colmena para proteger a la reina.",
      "Miel: Se puede encontrar miel mágica (alrededor de dos pintas) en la colmena. Cura 1d4 puntos de golpe si se consume (en su totalidad)."
    ]
  },
  {
    nombre: "Acechador invisible",
    ca: "3 [16]",
    dg: "8* (36 PG)",
    ataque: "1 × golpe (4d4)",
    gac0: "12 [+7]",
    mv: "120’ (40’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "12",
    al: "Neutral",
    px: "1.200",
    na: "1 (1)",
    tt: "",
    notas: [
      "Rastrear: Sin fallo.",
      "Sorpresa: Con un resultado de 1 a 5, a menos que el objetivo pueda detectar criaturas invisibles.",
      "Si muere: Vuelve a su plano de origen."
    ]
  },
  {
    nombre: "Acólito",
    ca: "2 [17]",
    dg: "1 (4 PG)",
    ataque: "1 × maza (1d6)",
    gac0: "19 [0]",
    mv: "60’ (20’)",
    ts: "M11 V12 P14 A16 H15 (C1)",
    ml: "7",
    al: "Cualquiera",
    px: "10",
    na: "1d8 (1d20)",
    tt: "U",
    notas: [
      "Líder: Los grupos de 4+ acólitos están liderados por un clérigo de mayor nivel (1d10: 1-4: Nv.2, 5-7: Nv.3, 8-9: Nv.4, 10: Nv.5). Elige o tira al azar los hechizos del líder."
    ]
  },
  {
    nombre: "Animal de manada grande",
    ca: "7 [12]",
    dg: "4 (18 PG)",
    ataque: "1 × embestida (1d8)",
    gac0: "16 [+3]",
    mv: "240’ (80’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "5",
    al: "Neutral",
    px: "75",
    na: "0 (3d10)",
    tt: "",
    notas: [
      "Estampida: Ver entrada principal."
    ]
  },
  {
    nombre: "Animal de manada mediano",
    ca: "7 [12]",
    dg: "3 (13 PG)",
    ataque: "1 × embestida (1d6)",
    gac0: "17 [+2]",
    mv: "240’ (80’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "5",
    al: "Neutral",
    px: "35",
    na: "0 (3d10)",
    tt: "",
    notas: [
      "Estampida: Ver entrada principal."
    ]
  },
  {
    nombre: "Animal de manada pequeño",
    ca: "7 [12]",
    dg: "1 o 2 (4/9 PG)",
    ataque: "1 × embestida (1d4)",
    gac0: "19 [0]/18 [+1]",
    mv: "240’ (80’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "5",
    al: "Neutral",
    px: "10/20",
    na: "0 (3d10)",
    tt: "",
    notas: [
      "Estampida: Ver entrada principal."
    ]
  },
  {
    nombre: "Araña cangrejo",
    ca: "7 [12]",
    dg: "2* (9 PG)",
    ataque: "1 × mordisco (1d8 + veneno)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "25",
    na: "1d4 (1d4)",
    tt: "U",
    notas: [
      "Emboscada: Ataca a sus víctimas dejándose caer desde arriba.",
      "Sorpresa: Con 1-4 gracias a su camuflaje.",
      "Reptar: Puede moverse por muros y techos.",
      "Veneno: Causa la muerte en 1d4 turnos (tirada de salvación contra veneno con +2)."
    ]
  },
  {
    nombre: "Tarantela",
    ca: "5 [14]",
    dg: "4* (18 PG)",
    ataque: "1 × mordisco (1d8 + veneno)",
    gac0: "16 [+3]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "125",
    na: "1d3 (1d3)",
    tt: "U",
    notas: [
      "Veneno: La víctima debe hacer una tirada de salvación contra veneno o se pondrá a bailar durante 2d6 turnos. El veneno causa espasmos dolorosos que se asemejan a una danza macabra.",
      "Contagioso: Cualquiera que vea bailar a la víctima debe hacer una tirada de salvación contra hechizos o comenzará a bailar de la misma forma, imitando a la víctima envenenada.",
      "Baile: Aquellos afectados por la danza sufren una penalización de -4 a sus tiradas de ataque y CA. Tras 5 turnos bailando caen al suelo agotados e indefensos."
    ]
  },
  {
    nombre: "Viuda negra",
    ca: "6 [13]",
    dg: "3* (13 PG)",
    ataque: "1 × mordisco (2d6 + veneno)",
    gac0: "17 [+2]",
    mv: "60’ (20’) / 120’ (40’) en su telaraña",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "50",
    na: "1d3 (1d3)",
    tt: "U",
    notas: [
      "Veneno: Causa la muerte en 1 turno (tirada de salvación contra veneno).",
      "Telarañas: Las criaturas atrapadas en las telarañas se enredan y no pueden moverse. Dependen de su Fuerza para liberarse: 2d4 turnos en el caso de la fuerza de un humano común; 4 rondas si la fuerza es mayor de 18; 2 rondas en el caso de criaturas con fuerza gigantesca. Las telarañas pueden ser destruidas con fuego en dos rondas. Todas las criaturas atrapadas en la telaraña sufren 1d6 puntos de daño por las llamas."
    ]
  },
  {
    nombre: "Cachalote",
    ca: "6 [13]",
    dg: "36 (162 PG)",
    ataque: "1 × mordisco (3d20) o 1 × embestida (6d6 puntos de daño al casco)",
    gac0: "5 [+14]",
    mv: "180’ (60’)",
    ts: "M4 V5 P6 A5 H8 (15)",
    ml: "7",
    al: "Neutral",
    px: "6.250",
    na: "0 (1d3)",
    tt: "V",
    notas: [
      "Engullir: Si se supera por 4 o más el resultado necesario para golpear al objetivo en una tirada de ataque, el cachalote se traga una criatura de tamaño humano (o más pequeña). Dentro del vientre del cachalote: sufre 3d6 de daño por ronda (hasta que el cachalote muere); puede atacar con un arma afilada con -4 a impactar; cuerpo digerido en 6 turnos tras su muerte.",
      "Embestir barcos: 10% de probabilidades de atacar a barcos cercanos."
    ]
  },
  {
    nombre: "Narval",
    ca: "7 [12]",
    dg: "12 (54 PG)",
    ataque: "1 × mordisco (1d8), 1 × cuerno (2d6)",
    gac0: "10 [+9]",
    mv: "180’ (60’)",
    ts: "M6 V7 P8 A8 H10 (12)",
    ml: "8",
    al: "Legal",
    px: "1.100",
    na: "0 (1d4)",
    tt: "Cuerno",
    notas: [
      "Cuerno: Tiene un valor de 1d6 × 1.000 mo. Los rumores dicen que el cuerno de un narval vibra cuando el mal acecha."
    ]
  },
  {
    nombre: "Orca",
    ca: "6 [13]",
    dg: "6 (27 PG)",
    ataque: "1 × mordisco (1d20)",
    gac0: "14 [+5]",
    mv: "240’ (80’)",
    ts: "M12 V13 P18 A15 H16 (3)",
    ml: "10",
    al: "Neutral",
    px: "275",
    na: "0 (1d6)",
    tt: "V",
    notas: [
      "Engullir: Una tirada de ataque de 20 indica que la orca se traga a una víctima del tamaño de un mediano o similar. Dentro del vientre de la ballena: sufre 1d6 de daño por ronda (hasta que la ballena muere); puede atacar con un arma afilada con -4 a impactar; se ahoga tras 10 rondas; cuerpo digerido en 6 turnos tras su muerte."
    ]
  },
  {
    nombre: "Bandido",
    ca: "6 [13]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M13 V14 P13 A16 H15 (L1)",
    ml: "8",
    al: "Neutral o Caótico",
    px: "10",
    na: "1d8 (3d10)",
    tt: "U (A)",
    notas: [
      "Engaño: Usa un disfraz o el engaño para sorprender a sus víctimas.",
      "Líder: Puede tener un líder de nivel 2 o más (cualquier clase humana).",
      "Botín: Solo tienen TT A cuando se encuentran en su guarida."
    ]
  },
  {
    nombre: "Bandolero",
    ca: "6 [13], 4 [15], o 3 [16]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Caótico",
    px: "10",
    na: "0 (1d4 × 10)",
    tt: "A",
    notas: [
      "Infantería: La mitad del grupo tiene: armadura de cuero, escudo, espada, arco corto.",
      "Caballería: La otra mitad va montada en caballos de monta y tiene: cota de malla, escudo, espada.",
      "Líderes y comandantes: Por cada 20 bandoleros, hay un líder (guerrero de nivel 2). Por cada 40 bandoleros, hay un comandante (guerrero de nivel 4). Los líderes van montados en caballos de guerra (con armadura) y tienen: cota de placas, espada, alabarda.",
      "Campamentos fortificados: Las bandas suelen combinarse y vivir en campamentos con 5d6 × 10 bandoleros.",
      "Líderes del campamento: Varios campamentos están liderados por un guerrero de nivel 9, además de un guerrero de nivel 5 por cada 50 bandoleros. Existe una probabilidad del 50% de que sea un mago (nivel 1d3 + 8); y 30% de que sea un clérigo (nivel 8)."
    ]
  },
  {
    nombre: "Basilisco",
    ca: "4 [15]",
    dg: "6+1** (28 PG)",
    ataque: "1 × mordisco (1d10 + petrificación), 1 × mirada (petrificación)",
    gac0: "13 [+6]",
    mv: "60’ (20’)",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "9",
    al: "Neutral",
    px: "950",
    na: "1d6 (1d6)",
    tt: "F",
    notas: [
      "Sorpresa: Los personajes sorprendidos por un basilisco son víctimas de su mirada.",
      "Toque petrificante: Cualquiera tocado por un basilisco se convierte en piedra (tirada de salvación contra petrificación).",
      "Mirada petrificante: Cualquiera que cruce su mirada con la de un basilisco se convierte en piedra (tirada de salvación contra petrificación). A menos que se evite su mirada o se use un espejo, los personajes que estén cuerpo a cuerpo son afectados cada ronda.",
      "Evitar la mirada: -4 a impactar; el basilisco gana +2 a su ataque.",
      "Espejo: El reflejo de un basilisco es inofensivo. Luchar mirando a un espejo tiene una penalización de -1 al ataque. Si un basilisco ve su propio reflejo (probabilidad de 2 entre 6), debe tener éxito en la tirada de salvación o queda petrificado."
    ]
  },
  {
    nombre: "Berserker",
    ca: "7 [12]",
    dg: "1+1* (5 PG)",
    ataque: "1 × arma (1d8 o arma)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "12",
    al: "Neutral",
    px: "19",
    na: "1d6 (3d10)",
    tt: "P (B)",
    notas: [
      "Ira de batalla: +2 a impactar a humanos y humanoides (como orcos y goblins). Esta ira a veces les hace atacar a sus aliados.",
      "Botín: Solo tienen TT B cuando se encuentran en tierras salvajes."
    ]
  },
  {
    nombre: "Bestia distorsionadora",
    ca: "4 [15]",
    dg: "6* (27 PG)",
    ataque: "2 × tentáculo (2d4)",
    gac0: "14 [+5]",
    mv: "150’ (50’)",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "8",
    al: "Neutral",
    px: "500",
    na: "1d4 (1d4)",
    tt: "D",
    notas: [
      "Distorsión: Aparece a 3’ de su ubicación real, los atacantes tienen -2 a impactar.",
      "Bonificación a la salvación: +2 a todas las salvaciones.",
      "Odia a los perros intermitentes: Siempre los ataca, y a sus acompañantes."
    ]
  },
  {
    nombre: "Bucanero",
    ca: "7 [12], o 5 [14]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "6",
    al: "Neutral",
    px: "10",
    na: "0 (ver notas)",
    tt: "A",
    notas: [
      "Barcos y tripulación: Depende de dónde se encuentren. Ríos o lagos: 1d8 barcos fluviales (con 1d2 × 10 bucaneros cada uno); aguas costeras: 1d6 galeras pequeñas (con 1d3+1 × 10 bucaneros cada una); cualquiera: 1d4 drakkars (con 1d3+2 × 10 bucaneros cada uno); océano: 1d3 barcos de guerra pequeños (con 1d5+3 × 10 bucaneros cada uno). (Ver Fantasía clásica: reglas de género para todos los detalles sobre los barcos).",
      "Equipo: El 60% lleva armadura de cuero, espada; el 30%, armadura de cuero, espada, ballesta; el 10%, cota de malla, espada, ballesta.",
      "Líderes y capitanes: Por cada 30 bucaneros hay un guerrero de nivel 4. Cada barco tiene un capitán (guerrero de nivel 7).",
      "Comandante de la flota: Guerrero de nivel 9. Existe una probabilidad del 30% de que sea un mago (nivel 1d2 + 9); y un 25% de que sea un clérigo (nivel 8).",
      "Tesoro: Dividido entre las embarcaciones. También pueden haberlo enterrado y marcado en un mapa.",
      "Refugios: Ciudades costeras fortificadas y sin ley que pueden servir de refugio para bucaneros y piratas."
    ]
  },
  {
    nombre: "Caballo de guerra",
    ca: "7 [12]",
    dg: "3 (13 PG)",
    ataque: "2 × pezuña (1d6)",
    gac0: "17 [+2]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "9",
    al: "Neutral",
    px: "35",
    na: "0 (0)",
    tt: "",
    notas: [
      "Carga: Cuando no está cuerpo a cuerpo. Requiere un movimiento sin obstáculos de al menos 20 yardas. La lanza de su jinete causa el doble de daño. El caballo no puede atacar mientras carga.",
      "Cuerpo a cuerpo: Cuando está cuerpo a cuerpo, tanto el jinete como el caballo pueden atacar.",
      "Doméstico: No se encuentra en la naturaleza.",
      "Bestia de carga: Transporta hasta 4.000 monedas sin carga; y hasta 8.000 con movimiento reducido a la mitad."
    ]
  },
  {
    nombre: "Caballo de monta",
    ca: "7 [12]",
    dg: "2 (9 PG)",
    ataque: "2 × pezuña (1d4)",
    gac0: "18 [+1]",
    mv: "240’ (80’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "20",
    na: "0 (0)",
    tt: "",
    notas: [
      "Doméstico: No se encuentra en la naturaleza.",
      "Bestia de carga: Transporta hasta 3.000 monedas sin carga; y hasta 6.000 con movimiento reducido a la mitad."
    ]
  },
  {
    nombre: "Caballo de tiro",
    ca: "7 [12]",
    dg: "3 (13 PG)",
    ataque: "",
    gac0: "17 [+2]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "6",
    al: "Neutral",
    px: "35",
    na: "0 (0)",
    tt: "",
    notas: [
      "No combatiente: Huye al ser atacado.",
      "Doméstico: No se encuentra en la naturaleza.",
      "Bestia de carga: Transporta hasta 4.500 monedas sin carga; y hasta 9.000 con movimiento reducido a la mitad."
    ]
  },
  {
    nombre: "Caballo salvaje",
    ca: "7 [12]",
    dg: "2 (9 PG)",
    ataque: "2 × pezuña (1d4)",
    gac0: "18 [+1]",
    mv: "240’ (80’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "20",
    na: "0 (1d10 × 10)",
    tt: "",
    notas: [
      "Estampida: Las manadas de 20 o más animales pueden pisotear a los que se encuentren en su camino. Probabilidad de éxito de 3 entre 4 cada ronda. +4 a impactar contra criaturas de tamaño humano o más pequeñas. 1d20 de daño.",
      "Domar: Pueden ser domados como monturas (caballo de montar)."
    ]
  },
  {
    nombre: "Caecilia",
    ca: "6 [13]",
    dg: "6* (27 PG)",
    ataque: "1 × mordisco (1d8)",
    gac0: "14 [+5]",
    mv: "60’ (20’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "9",
    al: "Neutral",
    px: "500",
    na: "1d3 (1d3)",
    tt: "B",
    notas: [
      "Engullir: Con una tirada de ataque de 19 o más. Dentro del vientre del monstruo, la víctima sufre 1d8 de daño por ronda (hasta que la caecilia muere); puede atacar con una daga con -4 a impactar; cuerpo digerido en 6 turnos tras su muerte."
    ]
  },
  {
    nombre: "Calamar gigante",
    ca: "7 [12]",
    dg: "6 (27 PG)",
    ataque: "8 × tentáculo pequeño (1d4 + estrangulamiento), 2 × tentáculo grande (1d4 + estrangulamiento o 1d10 puntos de daño al casco), 1 × pico (1d10 o 2 puntos de daño al casco)",
    gac0: "14 [+5]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "7",
    al: "Neutral",
    px: "275",
    na: "0 (1d4)",
    tt: "V",
    notas: [
      "Aplastar barcos: 25% de probabilidades de usar sus 2 tentáculos grandes para envolver un barco, causando 1d10 de puntos de daño al casco. Cuando los tentáculos grandes están agarrando un barco, su pico inflige 2 puntos de daño al casco automáticamente en las rondas siguientes.",
      "Agarrar a la tripulación: 75% de probabilidades de agarrar a la tripulación en la cubierta y arrastrarlos al agua para ser comidos.",
      "Estrangulamiento: Los tentáculos agarran y estrangulan si logran impactar. 1d4 de puntos de daño automáticos por ronda.",
      "Cortar tentáculos: Requiere un impacto que cause 6 puntos de daño o más (8 tentáculos pequeños) o 10 puntos de daño o más (2 tentáculos grandes).",
      "Nube de tinta: Al escapar, emite una nube de tinta negra (60’ de diámetro) mientras sale disparado al triple de su velocidad normal. Máximo dos veces al día.",
      "Especímenes gigantescos: Se pueden encontrar calamares dos o tres veces más grandes."
    ]
  },
  {
    nombre: "Camello",
    ca: "7 [12]",
    dg: "2 (9 PG)",
    ataque: "1 × mordisco (1), 1 × pezuña (1d4)",
    gac0: "18 [+1]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "20",
    na: "0 (2d4)",
    tt: "",
    notas: [
      "Malhumorado: Muerde o patea a las criaturas en su camino, incluso a su dueño.",
      "Agua: Puede sobrevivir 2 semanas sin agua si ha bebido lo suficiente.",
      "Viaje por el desierto: Se mueve a toda velocidad por yermos y desiertos.",
      "Bestia de carga: Transporta hasta 3.000 monedas sin carga; y hasta 6.000 con movimiento reducido a la mitad.",
      "Ataques en carga: No son posibles a lomos de un camello."
    ]
  },
  {
    nombre: "Cangrejo gigante",
    ca: "2 [17]",
    dg: "3 (13 PG)",
    ataque: "2 × tenaza (2d6)",
    gac0: "17 [+2]",
    mv: "60’ (20’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "7",
    al: "Neutral",
    px: "35",
    na: "1d2 (1d6)",
    tt: "",
    notas: [
      "Hambriento: Ataca a cualquier criatura que se mueva."
    ]
  },
  {
    nombre: "Centauro",
    ca: "5 [14]",
    dg: "4 (18 PG)",
    ataque: "2 × pezuña (1d6), 1 × arma (1d6 o arma)",
    gac0: "16 [+3]",
    mv: "180’ (60’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "8",
    al: "Neutral",
    px: "75",
    na: "0 (2d10)",
    tt: "A",
    notas: [
      "Armas: Arcos, garrotes, alabardas.",
      "Guarida: Escondida en densos bosques, al final de un largo y protegido camino.",
      "Hembras y crías: Suelen quedarse en la guarida y huyen al ser atacados. Las crías tienen 2DG y hacen dos ataques de pezuña (1d2) y 1 ataque de arma (1d4 o arma)."
    ]
  },
  {
    nombre: "Chillón",
    ca: "7 [12]",
    dg: "3 (13 PG)",
    ataque: "",
    gac0: "17 [+2]",
    mv: "9’ (3’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "12",
    al: "Neutral",
    px: "35",
    na: "1d8 (0)",
    tt: "",
    notas: [
      "Chillido: Provocado por la luz (hasta 60’ de distancia) o el movimiento (hasta 30’). El chillido dura 1d3 rondas. Durante cada ronda que dure el chillido, hay un 50% de probabilidades de que un monstruo errante se vea atraído (llega en 2d6 rondas)."
    ]
  },
  {
    nombre: "Cíclope",
    ca: "5 [14]",
    dg: "13* (58 PG)",
    ataque: "1 × garrote (3d10) o 1 × roca (3d6)",
    gac0: "10 [+9]",
    mv: "90’ (30’)",
    ts: "M4 V5 P6 A5 H8 (13)",
    ml: "9",
    al: "Caótico",
    px: "2.300",
    na: "1 (1d4)",
    tt: "E + 5.000 mo",
    notas: [
      "Penalización al ataque: -2 a todas sus tiradas de ataque, debido a la limitada percepción de profundidad.",
      "Lanzar roca: Hasta 200’.",
      "Idiota: Se le puede engañar con facilidad.",
      "Maldición: 1 de cada 20 pueden maldecir a un personaje una vez a la semana. El personaje debe hacer una tirada de salvación contra hechizos o sufrirá una maldición a elección del Árbitro (ejemplos: -2 a tiradas de salvación, -4 a tiradas de impactar, reducir una característica en un 50%)."
    ]
  },
  {
    nombre: "Ciempiés gigante",
    ca: "9 [10]",
    dg: "½* (2 PG)",
    ataque: "1 × mordisco (veneno)",
    gac0: "19 [0]",
    mv: "60’ (20’)",
    ts: "M14 V15 P16 A17 H18 (HC)",
    ml: "7",
    al: "Neutral",
    px: "6",
    na: "2d4 (1d8)",
    tt: "",
    notas: [
      "Veneno: Hace que su víctima enferme horriblemente durante diez días (tirada de salvación contra veneno); no puede realizar ninguna actividad física excepto moverse (a mitad de su movimiento)."
    ]
  },
  {
    nombre: "Cieno gris",
    ca: "8 [11]",
    dg: "3* (13 PG)",
    ataque: "1 × toque (2d8)",
    gac0: "17 [+2]",
    mv: "10’ (3’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "12",
    al: "Neutral",
    px: "50",
    na: "1 (1)",
    tt: "",
    notas: [
      "Camuflarse con la piedra: Difícil de distinguir de una piedra húmeda.",
      "Ácido: Tras un ataque exitoso, se pega a su víctima y echa ácido. El ácido destruye inmediatamente cualquier armadura normal e inflige 2d8 de daño cada ronda. La armadura mágica se disuelve en un turno.",
      "Inmune a la energía: Inmune al fuego y al frío."
    ]
  },
  {
    nombre: "Cieno negro",
    ca: "6 [13]",
    dg: "10* (45 PG)",
    ataque: "1 × toque (3d8)",
    gac0: "11 [+8]",
    mv: "60’ (20’)",
    ts: "M10 V11 P12 A13 H14 (5)",
    ml: "12",
    al: "Neutral",
    px: "1.600",
    na: "1 (0)",
    tt: "",
    notas: [
      "Inmunidad: Solo los ataques de fuego pueden dañarle.",
      "División: Cualquier ataque que no sea de fuego (incluso hechizos) hace que la masa se divida. Cada impacto crea un cieno de 2DG que hace 1d8 de daño.",
      "Erosiona la madera y el metal: Puede disolver madera o metal en un turno.",
      "Pegajoso: Puede moverse por muros y techos.",
      "Viscoso: Puede pasar a través de pequeños agujeros y grietas."
    ]
  },
  {
    nombre: "Clarividente",
    ca: "9 [10]",
    dg: "1** (4 PG)",
    ataque: "1 × daga (1d4) o 1 × hechizo",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M13 V14 P13 A16 H15 (H1)",
    ml: "7",
    al: "Cualquiera",
    px: "16",
    na: "1d4 (1d12)",
    tt: "V",
    notas: [
      "Hechizos: Cada individuo conoce un hechizo arcano de nivel 1. El Árbitro lo puede elegir o determinarlo al azar.",
      "Maestro: El 50% de los grupos están liderados por un mago de nivel 3. El maestro conoce dos hechizos de nivel 1 y un hechizo de nivel 2. El Árbitro lo puede elegir o determinarlo al azar."
    ]
  },
  {
    nombre: "Cocatriz",
    ca: "6 [13]",
    dg: "5** (22 PG)",
    ataque: "1 × pico (1d6 + petrificación)",
    gac0: "15 [+4]",
    mv: "90’ (30’)",
    ts: "M10 V11 P12 A13 H14 (5)",
    ml: "7",
    al: "Neutral",
    px: "425",
    na: "1d4 (1d8)",
    tt: "D",
    notas: [
      "Petrificación: Cualquiera tocado se convierte en piedra (tirada de salvación contra petrificación)."
    ]
  },
  {
    nombre: "Cocodrilo común",
    ca: "5 [14]",
    dg: "2 (9 PG)",
    ataque: "1 × mordisco (1d8)",
    gac0: "18 [+1]",
    mv: "90’ (30’) / 90’ (30’) nadando",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "20",
    na: "0 (1d8)",
    tt: "",
    notas: [
      "Frenesí: Atraídos por el olor de la sangre o movimientos bruscos en el agua."
    ]
  },
  {
    nombre: "Cocodrilo gigante",
    ca: "1 [18]",
    dg: "15 (67 PG)",
    ataque: "1 × mordisco (3d8)",
    gac0: "9 [+10]",
    mv: "90’ (30’) / 90’ (30’) nadando",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "9",
    al: "Neutral",
    px: "1.350",
    na: "0 (1d3)",
    tt: "",
    notas: [
      "Frenesí: Atraídos por el olor de la sangre o movimientos bruscos en el agua."
    ]
  },
  {
    nombre: "Gran cocodrilo",
    ca: "3 [16]",
    dg: "6 (27 PG)",
    ataque: "1 × mordisco (2d8)",
    gac0: "14 [+5]",
    mv: "90’ (30’) / 90’ (30’) nadando",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "7",
    al: "Neutral",
    px: "275",
    na: "0 (1d4)",
    tt: "",
    notas: [
      "Frenesí: Atraídos por el olor de la sangre o movimientos bruscos en el agua."
    ]
  },

  // ============================================================
  // PARTE 2 - Comadreja gigante hasta Gigante de las tormentas
  // ============================================================
  {
    nombre: "Comadreja gigante",
    ca: "7 [12]",
    dg: "4+4 (22 PG)",
    ataque: "1 × mordisco (2d4 + chupar sangre)",
    gac0: "15 [+4]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "8",
    al: "Neutral",
    px: "125",
    na: "1d4 (1d6)",
    tt: "V",
    notas: [
      "Infravisión: 30’.",
      "Chupar sangre: Con un ataque exitoso, se adhiere a la víctima y le chupa la sangre: 2d4 de puntos de daño automáticos por ronda.",
      "Quitársela de encima: Si la comadreja o la víctima muere.",
      "Rastrear: Por el olfato, prefiriendo siempre una presa herida.",
      "Tesoro: En su guarida en los cadáveres de sus víctimas."
    ]
  },
  {
    nombre: "Comerciante",
    ca: "6 [13]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Cualquiera",
    px: "10",
    na: "1d8 (3d6)",
    tt: "U + V",
    notas: [
      "Equipo: Suelen llevar: hacha de mano, espada, escudo, pieles (equivalente a una armadura de cuero).",
      "Mulas: En tierras salvajes, tienen 1d4 mulas cargadas con mercancías (artículos de madera tallada, pieles, especias, etc.)."
    ]
  },
  {
    nombre: "Cubo gelatinoso",
    ca: "8 [11]",
    dg: "4* (18 PG)",
    ataque: "1 × toque (2d4 + parálisis)",
    gac0: "16 [+3]",
    mv: "60’ (20’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "12",
    al: "Neutral",
    px: "125",
    na: "1 (0)",
    tt: "V",
    notas: [
      "Sorpresa: Con un resultado de 1-4, debido que es casi invisible.",
      "Parálisis: Durante 2d4 rondas (tirada de salvación contra parálisis).",
      "Inmunidad: Inmune al frío y al rayo.",
      "Objetos incrustados: Los objetos que no se pueden digerir (como gemas y monedas) se mantienen dentro del cubo."
    ]
  },
  {
    nombre: "Djinni (menor)",
    ca: "5 [14]",
    dg: "7+1* (32 PG)",
    ataque: "1 × puños (2d8), magia",
    gac0: "12 [+7]",
    mv: "90’ (30’) / 240’ (80’) volando",
    ts: "M4 V5 P6 A5 H8 (14)",
    ml: "12",
    al: "Neutral",
    px: "850",
    na: "1 (1)",
    tt: "",
    notas: [
      "Inmune a daño normal: Solo puede ser dañado por ataques mágicos.",
      "Poderes mágicos: Cada uno puede usarse tres veces al día:",
      "a. Forma de torbellino: 5 rondas para transformarse (o revertir el cambio). 70’ de alto, 20’ de ancho en la parte superior y 10’ en la base. Se mueve a 120’ (40’). Causa 2d6 de daño a todo lo que se cruce en su camino. Las criaturas de menos de 2DG son empujadas por los vientos (tirada de salvación contra muerte).",
      "b. Forma gaseosa.",
      "c. Invisibilidad.",
      "d. Ilusión: Visual y auditiva. No requiere concentración. Permanece hasta que se toca o se disipa.",
      "e. Conjurar comida y agua: Para 12 humanos y monturas para un día.",
      "f. Conjurar objetos metálicos: Hasta 1.000 monedas de peso. Temporal: su dureza determina la duración (oro: 1 día; hierro: 1 ronda).",
      "g. Conjurar bienes blandos / objetos de madera: Hasta 1.000 monedas de peso. Permanente.",
      "Capacidad de carga: Hasta 6.000 monedas sin fatigarse. Hasta 12.000 monedas por 3 turnos caminando o 1 turno volando. Después debe descansar 1 turno.",
      "Si muere: Vuelve al plano del aire."
    ]
  },
  {
    nombre: "Doppelgänger",
    ca: "5 [14]",
    dg: "4* (18 PG)",
    ataque: "1 × mordisco (1d12)",
    gac0: "16 [+3]",
    mv: "90’ (30’)",
    ts: "M6 V7 P8 A8 H10 (10)",
    ml: "10",
    al: "Caótico",
    px: "125",
    na: "1d6 (1d6)",
    tt: "E",
    notas: [
      "Cambio de forma: Puede adoptar la forma de cualquier criatura parecida a un humano (de hasta 7’ de altura) observada. Luego procede a atacar a la persona imitada.",
      "Engaño: Intentará matar a un PJ, asumir su papel, y luego atacar al grupo por sorpresa (por ejemplo, durante una batalla).",
      "Reversión: Si muere, vuelve a su forma original.",
      "Inmunidad: Los hechizos dormir y encantar no le afectan."
    ]
  },
  {
    nombre: "Dragón azul",
    ca: "0 [19]",
    dg: "9** (40 PG)",
    ataque: "2 × garra (1d6 + 1), 1 × mordisco (3d10) o aliento",
    gac0: "12 [+7]",
    mv: "90’ (30’) / 240’ (80’) volando",
    ts: "M8 V9 P10 A10 H12 (9)",
    ml: "9",
    al: "Neutral",
    px: "2.300",
    na: "1d4 (1d4)",
    tt: "MG",
    notas: [
      "Aliento: Línea de rayos de 100’ de largo.",
      "Idiomas y hechizos: 40%; 4 hechizos de nivel 1, 4 hechizos de nivel 2.",
      "Dormir: 20%.",
      "Comportamiento: Los dragones caóticos intentarán comerse a los humanos, pero muchas veces simplemente los capturan. Los dragones neutrales pueden atacar a los humanos o ignorarlos. Los dragones legales pueden ayudar a los grupos de aventureros dignos de ese honor.",
      "Orgullo: Los dragones son criaturas increíblemente orgullosas y siempre prestarán atención a los halagos.",
      "Patrón de ataque: Un dragón siempre ataca primero con su arma de aliento, para luego volver a usar su aliento de nuevo o atacar cuerpo a cuerpo (igual probabilidad de ambas).",
      "Aliento: Puede usarlo hasta tres veces al día. Todos los que se ven afectados dentro del área del aliento sufren un daño igual a los puntos de golpe actuales del dragón (tirada de salvación contra ataque de aliento para reducirlo a la mitad).",
      "Inmunidad: No reciben daño por su propia arma de aliento o versiones menores de la misma. Salvan con éxito automáticamente contra formas de ataque similares.",
      "Idiomas y hechizos: Algunos dragones son capaces de hablar (su propia lengua más la común). La probabilidad depende de su subespecie. Un dragón que puede hablar también puede lanzar hechizos de mago.",
      "Dormir: Cada subespecie tiene una probabilidad de estar durmiendo cuando es encontrado por los aventureros. Un dragón dormido puede ser atacado durante una ronda con +2 a impactar. ¡Un dragón puede fingir estar dormido!",
      "Someterse: Un dragón admitirá su derrota y se rendirá si se ve reducido a 0 PG por ataques no letales. El daño de sumisión no reduce el daño realizado por el arma de aliento. Un dragón sometido intentará escapar o atacar a sus captores, pero solo si se presenta la oportunidad o si se le da una orden suicida. Un dragón capturado puede ser vendido por hasta 1.000 mo por cada punto de golpe.",
      "Edad: Las siguientes estadísticas describen dragones de tamaño normal. Un dragón más joven puede tener hasta 3 DG menos y ¼ o ½ del tesoro. Los dragones más ancianos pueden tener hasta 3 DG más y el doble de tesoro.",
      "Guarida: Un dragón siempre guarda su tesoro en su guarida, que rara vez está desprotegida."
    ]
  },
  {
    nombre: "Dragón blanco",
    ca: "3 [16]",
    dg: "6** (27 PG)",
    ataque: "2 × garra (1d4), 1 × mordisco (2d8) o aliento",
    gac0: "14 [+5]",
    mv: "90’ (30’) / 240’ (80’) volando",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "8",
    al: "Neutral",
    px: "725",
    na: "1d4 (1d4)",
    tt: "MG",
    notas: [
      "Aliento: Cono de frío de 80’ de largo.",
      "Idiomas y hechizos: 10%; 3 hechizos de nivel 1.",
      "Dormir: 50%."
    ]
  },
  {
    nombre: "Dragón dorado",
    ca: "-2 [21]",
    dg: "11** (49 PG)",
    ataque: "2 × garra (2d4), 1 × mordisco (6d6) o aliento",
    gac0: "11 [+8]",
    mv: "90’ (30’) / 240’ (80’) volando",
    ts: "M6 V7 P8 A8 H10 (11)",
    ml: "10",
    al: "Legal",
    px: "2.700",
    na: "1d4 (1d4)",
    tt: "MG",
    notas: [
      "Aliento: Cono de fuego de 90’ de largo o nube de vapores de cloro.",
      "Idiomas y hechizos: 100%; 4 hechizos de nivel 1, 4 hechizos de nivel 2, 4 hechizos de nivel 3.",
      "Dormir: 5%.",
      "Cambiaformas: Puede tomar la apariencia de una persona o un animal."
    ]
  },
  {
    nombre: "Dragón negro",
    ca: "2 [17]",
    dg: "7** (31 PG)",
    ataque: "2 × garra (1d4 + 1), 1 × mordisco (2d10) o aliento",
    gac0: "13 [+6]",
    mv: "90’ (30’) / 240’ (80’) volando",
    ts: "M8 V9 P10 A10 H12 (7)",
    ml: "8",
    al: "Caótico",
    px: "1.250",
    na: "1d4 (1d4)",
    tt: "MG",
    notas: [
      "Aliento: Línea de ácido de 60’ de largo.",
      "Idiomas y hechizos: 20%; 4 hechizos de nivel 1.",
      "Dormir: 40%."
    ]
  },
  {
    nombre: "Dragón marino",
    ca: "1 [18]",
    dg: "8** (36 PG)",
    ataque: "1 × mordisco (3d8) o aliento",
    gac0: "12 [+7]",
    mv: "180’ (60’) nadando / 180’ (60’) planeando",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "9",
    al: "Neutral",
    px: "1.750",
    na: "0 (1d4)",
    tt: "MG",
    notas: [
      "Aliento: Escupitajo venenoso, 100’ de alcance, 20’ de diámetro. Tirada de salvación contra veneno o muere. El veneno es inofensivo tras 1 ronda.",
      "Idiomas y hechizos: 20%; 3 hechizos de nivel 1, 3 hechizos de nivel 2.",
      "Dormir: 30%.",
      "Planear: Salta fuera del agua y puede planear hasta 6 rondas."
    ]
  },
  {
    nombre: "Dragón rojo",
    ca: "-1 [20]",
    dg: "10** (45 PG)",
    ataque: "2 × garra (1d8), 1 × mordisco (4d8) o aliento",
    gac0: "11 [+8]",
    mv: "90’ (30’) / 240’ (80’) volando",
    ts: "M6 V7 P8 A8 H10 (10)",
    ml: "10",
    al: "Caótico",
    px: "2.300",
    na: "1d4 (1d4)",
    tt: "MG",
    notas: [
      "Aliento: Cono de fuego de 90’ de largo.",
      "Idiomas y hechizos: 50%; 3 hechizos de nivel 1, 3 hechizos de nivel 2, 3 hechizos de nivel 3.",
      "Dormir: 10%."
    ]
  },
  {
    nombre: "Dragón verde",
    ca: "1 [18]",
    dg: "8** (36 PG)",
    ataque: "2 × garra (1d6), 1 × mordisco (3d8) o aliento",
    gac0: "12 [+7]",
    mv: "90’ (30’) / 240’ (80’) volando",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "9",
    al: "Caótico",
    px: "1.750",
    na: "1d4 (1d4)",
    tt: "MG",
    notas: [
      "Aliento: Nube de vapores de cloro.",
      "Idiomas y hechizos: 30%; 3 hechizos de nivel 1, 3 hechizos de nivel 2.",
      "Dormir: 30%."
    ]
  },
  {
    nombre: "Dríade",
    ca: "5 [14]",
    dg: "2* (9 PG)",
    ataque: "1 × magia (encantamiento)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "6",
    al: "Neutral",
    px: "25",
    na: "0 (1d6)",
    tt: "D",
    notas: [
      "Ligado a un árbol: Cada dríade está conectada espiritualmente con su árbol. La dríade muere si el árbol muere o si se aleja más de 240’.",
      "Unirse al árbol: Puede desaparecer al unirse con su árbol.",
      "Defensiva: Desconfía de los extraños. Intentará encantar a cualquiera que se le acerque o siga.",
      "Encantamiento: La víctima se ve obligada a acercarse al árbol, para desvanecerse dentro de él (salvación contra hechizos con -2). Si no es rescatada inmediatamente, la víctima se pierde para siempre.",
      "Tesoro: Oculto en las raíces del árbol."
    ]
  },
  {
    nombre: "Efreeti (menor)",
    ca: "3 [16]",
    dg: "10* (45 PG)",
    ataque: "1 × puños (2d8), magia",
    gac0: "11 [+8]",
    mv: "90’ (30’) / 240’ (80’) volando",
    ts: "M4 V5 P6 A5 H8 (15)",
    ml: "12",
    al: "Caótico",
    px: "1.600",
    na: "1 (1)",
    tt: "",
    notas: [
      "Inmune al daño normal: Solo puede ser dañado por ataques mágicos.",
      "Poderes mágicos: Cada uno puede usarse tres veces al día:",
      "a. Pilar de llamas: Se transforma en una columna de fuego hasta 3 rondas. Los objetos inflamables a 5’ comienzan a arder. Los ataques causan un daño adicional de 1d8 (3d8 en total).",
      "b. Invisibilidad.",
      "c. Ilusión: Visual y auditiva. No requiere concentración. Permanece hasta que se toca o se disipa.",
      "d. Invocar muro de fuego.",
      "e. Conjurar comida y agua: Para 12 humanos y monturas para un día.",
      "f. Conjurar objetos metálicos: Hasta 1.000 monedas de peso. Temporal: Su dureza determina la duración (oro: 1 día; hierro: 1 ronda).",
      "g. Conjurar bienes blandos / objetos de madera: Hasta 1.000 monedas de peso. Permanente.",
      "Capacidad de carga: Hasta 10.000 mo (volando).",
      "Odio hacia los djinni: Atacará a cualquier djinn que vea.",
      "Siervo: Los hechiceros de mayor nivel pueden investigar la manera de invocar un efreet bajo su mando. El efreet está obligado a seguirlo durante 101 días. Los efreet son traicioneros y seguirán cualquier orden mientras intentan retorcerla."
    ]
  },
  {
    nombre: "Elefante",
    ca: "5 [14]",
    dg: "9 (40 PG)",
    ataque: "2 × colmillo (2d4) o arrollar (4d8)",
    gac0: "12 [+7]",
    mv: "120’ (40’)",
    ts: "M10 V11 P12 A13 H14 (5)",
    ml: "8",
    al: "Neutral",
    px: "900",
    na: "0 (1d20)",
    tt: "Colmillos",
    notas: [
      "Carga: Durante la primera ronda del combate, si no está cuerpo a cuerpo. Requiere un movimiento sin obstáculos de al menos 20 yardas. Los colmillos infligen el doble de daño.",
      "Arrollar: Con una probabilidad de éxito de 3 entre 4 cada ronda. +4 a impactar contra criaturas de tamaño humano o más pequeñas.",
      "Marfil: Cada colmillo tiene un valor de 1d6 × 100 mo."
    ]
  },
  {
    nombre: "Elemental de agua (menor)",
    ca: "2 [17]",
    dg: "8* (36 PG)",
    ataque: "1 × golpe (1d8)",
    gac0: "12 [+7]",
    mv: "60’ (20’) / 180’ (60’) nadando",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "10",
    al: "Neutral",
    px: "1.200",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 4’ de alto, 16’ de ancho.",
      "Vinculado al agua: Debe permanecer a 60’ del agua en todo momento.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas en el agua: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de agua (intermedio)",
    ca: "0 [19]",
    dg: "12* (54 PG)",
    ataque: "1 × golpe (2d8)",
    gac0: "10 [+9]",
    mv: "60’ (20’) / 180’ (60’) nadando",
    ts: "M6 V7 P8 A8 H10 (12)",
    ml: "10",
    al: "Neutral",
    px: "1.900",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 6’ de alto, 24’ de ancho.",
      "Vinculado al agua: Debe permanecer a 60’ del agua en todo momento.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas en el agua: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de agua (mayor)",
    ca: "-2 [21]",
    dg: "16* (72 PG)",
    ataque: "1 × golpe (3d8)",
    gac0: "8 [+11]",
    mv: "60’ (20’) / 180’ (60’) nadando",
    ts: "M2 V3 P4 A3 H6 (16)",
    ml: "10",
    al: "Neutral",
    px: "2.300",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 8’ de alto, 32’ de ancho.",
      "Vinculado al agua: Debe permanecer a 60’ del agua en todo momento.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas en el agua: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de aire (menor)",
    ca: "2 [17]",
    dg: "8* (36 PG)",
    ataque: "1 × golpe (1d8)",
    gac0: "12 [+7]",
    mv: "360’ (120’) volando",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "10",
    al: "Neutral",
    px: "1.200",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 16’ de alto, 4’ de ancho.",
      "Torbellino: Las criaturas de menos de 2 DG son expulsadas por los vientos (salvación contra muerte).",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas voladoras: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de aire (intermedio)",
    ca: "0 [19]",
    dg: "12* (54 PG)",
    ataque: "1 × golpe (2d8)",
    gac0: "10 [+9]",
    mv: "360’ (120’) volando",
    ts: "M6 V7 P8 A8 H10 (12)",
    ml: "10",
    al: "Neutral",
    px: "1.900",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 24’ de alto, 6’ de ancho.",
      "Torbellino: Las criaturas de menos de 2 DG son expulsadas por los vientos (salvación contra muerte).",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas voladoras: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de aire (mayor)",
    ca: "-2 [21]",
    dg: "16* (72 PG)",
    ataque: "1 × golpe (3d8)",
    gac0: "8 [+11]",
    mv: "360’ (120’) volando",
    ts: "M2 V3 P4 A3 H6 (16)",
    ml: "10",
    al: "Neutral",
    px: "2.300",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 32’ de alto, 8’ de ancho.",
      "Torbellino: Las criaturas de menos de 2 DG son expulsadas por los vientos (salvación contra muerte).",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas voladoras: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de fuego (menor)",
    ca: "2 [17]",
    dg: "8* (36 PG)",
    ataque: "1 × golpe (1d8)",
    gac0: "12 [+7]",
    mv: "120’ (40’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "10",
    al: "Neutral",
    px: "1.200",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 8’ de alto, 8’ de ancho.",
      "Bloqueado por el agua: No puede cruzar un canal más amplio que su propio diámetro.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas de frío: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de fuego (intermedio)",
    ca: "0 [19]",
    dg: "12* (54 PG)",
    ataque: "1 × golpe (2d8)",
    gac0: "10 [+9]",
    mv: "120’ (40’)",
    ts: "M6 V7 P8 A8 H10 (12)",
    ml: "10",
    al: "Neutral",
    px: "1.900",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 12’ de alto, 12’ de ancho.",
      "Bloqueado por el agua: No puede cruzar un canal más amplio que su propio diámetro.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas de frío: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de fuego (mayor)",
    ca: "-2 [21]",
    dg: "16* (72 PG)",
    ataque: "1 × golpe (3d8)",
    gac0: "8 [+11]",
    mv: "120’ (40’)",
    ts: "M2 V3 P4 A3 H6 (16)",
    ml: "10",
    al: "Neutral",
    px: "2.300",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 16’ de alto, 16’ de ancho.",
      "Bloqueado por el agua: No puede cruzar un canal más amplio que su propio diámetro.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas de frío: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de tierra (menor)",
    ca: "2 [17]",
    dg: "8* (36 PG)",
    ataque: "1 × golpe (1d8)",
    gac0: "12 [+7]",
    mv: "60’ (20’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "10",
    al: "Neutral",
    px: "1.200",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 8’ de alto.",
      "Bloqueado por el agua: No puede cruzar un canal más amplio que su propia altura.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas terrestres: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de tierra (intermedio)",
    ca: "0 [19]",
    dg: "12* (54 PG)",
    ataque: "1 × golpe (2d8)",
    gac0: "10 [+9]",
    mv: "60’ (20’)",
    ts: "M6 V7 P8 A8 H10 (12)",
    ml: "10",
    al: "Neutral",
    px: "1.900",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 12’ de alto.",
      "Bloqueado por el agua: No puede cruzar un canal más amplio que su propia altura.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas terrestres: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elemental de tierra (mayor)",
    ca: "-2 [21]",
    dg: "16* (72 PG)",
    ataque: "1 × golpe (3d8)",
    gac0: "8 [+11]",
    mv: "60’ (20’)",
    ts: "M2 V3 P4 A3 H6 (16)",
    ml: "10",
    al: "Neutral",
    px: "2.300",
    na: "1 (1)",
    tt: "",
    notas: [
      "Tamaño: 16’ de alto.",
      "Bloqueado por el agua: No puede cruzar un canal más amplio que su propia altura.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarlo.",
      "Daño contra criaturas terrestres: Inflige 1d8 de daño adicional."
    ]
  },
  {
    nombre: "Elfo",
    ca: "5 [14]",
    dg: "1+1* (5 PG)",
    ataque: "1 × arma (1d8 o arma)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M12 V13 P13 A15 H15 (E1)",
    ml: "8 (10 con líder)",
    al: "Neutral",
    px: "19",
    na: "1d4 (2d12)",
    tt: "E",
    notas: [
      "Hechizos: Cada individuo conoce un hechizo arcano al azar de nivel 1.",
      "Líder: Los grupos de 5+ elfos están liderados por un elfo de nivel 1d6+1. El líder puede portar objetos mágicos: Probabilidad del 5% por nivel para cada tabla de objetos mágicos."
    ]
  },
  {
    nombre: "Enano",
    ca: "4 [15]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d8 o arma)",
    gac0: "19 [0]",
    mv: "60’ (20’)",
    ts: "M8 V9 P10 A13 H12 (EN1)",
    ml: "8 (10 con líder)",
    al: "Legal o Neutral",
    px: "10",
    na: "1d6 (5d8)",
    tt: "G",
    notas: [
      "Líder: Por cada 20 enanos hay un líder de nivel 1d6+2. El líder puede portar objetos mágicos: Probabilidad del 5% por nivel para cada tabla de objetos mágicos (excepto pergaminos y bastones, varas y varitas).",
      "Odio hacia los goblins: Atacarán a cualquier goblin cercano."
    ]
  },
  {
    nombre: "Enjambre de insectos",
    ca: "7 [12]",
    dg: "2 a 4 (9/13/18 PG)",
    ataque: "1 × enjambre (2 o 4 PG)",
    gac0: "18 [+1]/17 [+2]/16 [+3]",
    mv: "30’ (10’) / 60’ (20’) volar",
    ts: "M14 V15 P16 A17 H18 (HC)",
    ml: "11",
    al: "Neutral",
    px: "20/35/75",
    na: "1 (1d3)",
    tt: "",
    notas: [
      "Tipo y movimiento: Un enjambre puede estar compuesto por insectos terrestres (arañas, hormigas, ciempiés, etc.) o voladores (abejas, avispas, etc.). Algunos enjambres poseen ambos tipos de movimiento (como los escarabajos o las langostas).",
      "Tamaño: Normalmente un área de 10’ × 30’.",
      "Inmunidad: Solo el fuego, frío extremo, el hechizo dormir (afecta a todo el enjambre), humo (los ahuyenta) u otros ataques que decida el Árbitro pueden dañarlo.",
      "Ataque de enjambre: Daña automáticamente a los personajes dentro del área del enjambre: 2 puntos de daño si llevan armadura, 4 puntos de no ser así.",
      "Defenderse del enjambre: Los personajes dentro del enjambre que se intenten defender usando un arma (o similar) sufren la mitad de daño. Una antorcha encendida hiere al enjambre.",
      "Escapar: Tras salir del enjambre, los personajes siguen sufriendo la mitad de daño durante 3 rondas, que es el tiempo que tardan en acabar con los insectos que siguen pegados.",
      "Saltar al agua: Sufre daño durante una ronda y luego los insectos pegados se ahogan.",
      "Persecución: Un enjambre enfurecido (o dañado) perseguirá a los personajes hasta que estén fuera de la vista o sean imposibles de alcanzar."
    ]
  },
  {
    nombre: "Escarabajo de fuego",
    ca: "4 [15]",
    dg: "1+2 (6 PG)",
    ataque: "1 × mordisco (2d4)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "15",
    na: "1d8 (2d6)",
    tt: "",
    notas: [
      "Bultos brillantes: Tres glándulas brillantes (dos sobre los ojos y otra en el abdomen) emiten luz en un radio de 10’. Si se extirpan, siguen brillando durante 1d6 días."
    ]
  },
  {
    nombre: "Escarabajo negro",
    ca: "4 [15]",
    dg: "2* (9 PG)",
    ataque: "1 × mordisco (1d6), 1 × chorro de aceite (abrasador)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Neutral",
    px: "25",
    na: "1d8 (2d6)",
    tt: "",
    notas: [
      "Chorro de aceite: Lo usa al ser atacado. Apunta a un oponente a 5’. Su impacto causa un dolor abrasador: -2 a tiradas de ataque durante 24 horas. Curar heridas leves puede sanar esta herida en vez de restaurar puntos de golpe."
    ]
  },
  {
    nombre: "Escarabajo tigre",
    ca: "3 [16]",
    dg: "3+1 (14 PG)",
    ataque: "1 × mordisco (2d6)",
    gac0: "16 [+3]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "9",
    al: "Neutral",
    px: "50",
    na: "1d6 (2d4)",
    tt: "U",
    notas: []
  },
  {
    nombre: "Escorpión gigante",
    ca: "2 [17]",
    dg: "4* (18 PG)",
    ataque: "2 × pinza (1d10), 1 × aguijón (1d4 + veneno)",
    gac0: "16 [+3]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "11",
    al: "Caótico",
    px: "125",
    na: "1d6 (1d6)",
    tt: "V",
    notas: [
      "Agresivo: Atacan a cualquier criatura cercana.",
      "Veneno: Causa la muerte (salvación contra veneno).",
      "Agarre y picadura: +2 al ataque con aguijón si la pinza logra impactar."
    ]
  },
  {
    nombre: "Espectro",
    ca: "3 [16]",
    dg: "4** (18 PG)",
    ataque: "1 × toque (1d6 + drenar energía)",
    gac0: "16 [+3]",
    mv: "120’ (40’) / 240’ (80’) volando",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "12",
    al: "Caótico",
    px: "175",
    na: "1d4 (1d6)",
    tt: "E",
    notas: [
      "No muerto: No emite ningún ruido hasta que ataca. Inmune a efectos que afectan a criaturas vivas (como el veneno). Inmune a hechizos que afecten la mente o que permitan leer la mente (como encantar, dormir o retener).",
      "Inmune a armas normales: Solo las armas de plata y mágicas pueden dañarle.",
      "Reducción de daño: Las armas de plata causan la mitad de daño.",
      "Drenar energía: Un objetivo golpeado con éxito pierde permanentemente un nivel de experiencia (o Dado de Golpe). Esto conlleva la pérdida de un Dado de Golpe en puntos de golpe, así como cualquier beneficio que otorgase el nivel (hechizos, salvaciones, etc.). Los PX del personaje se reducen hasta la cantidad mínima del nuevo nivel. Una persona drenada de todos sus niveles se convierte en un espectro al día siguiente, bajo el control del espectro que la mató."
    ]
  },
  {
    nombre: "Esqueleto",
    ca: "7 [12]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "60’ (20’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "12",
    al: "Caótico",
    px: "10",
    na: "3d4 (3d10)",
    tt: "",
    notas: [
      "No muerto: No emite ningún ruido hasta que ataca. Inmune a efectos que afectan a criaturas vivas (como el veneno). Inmune a hechizos que afecten la mente o que permitan leer la mente (como encantar, dormir o retener)."
    ]
  },
  {
    nombre: "Estatua viviente de hierro",
    ca: "2 [17]",
    dg: "4 (18 PG)",
    ataque: "2 × golpe (1d8)",
    gac0: "16 [+3]",
    mv: "30’ (10’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "11",
    al: "Neutral",
    px: "75",
    na: "1d4 (1d4)",
    tt: "",
    notas: [
      "Inmunidad: El hechizo dormir no le afecta.",
      "Orígenes mágicos: Creadas por poderosos magos.",
      "Absorber metales: Los impactos con armas de metal que no sean mágicas causan daño a la estatua, pero pueden quedarse atascadas en ella (tirada de salvación contra hechizos). Estas armas pueden recuperarse si la estatua muere.",
      "Ataques: Dependen de la forma de la estatua (las estatuas humanoides pueden usar armas, las animales, garras, etc.)."
    ]
  },
  {
    nombre: "Estatua viviente de piedra",
    ca: "4 [15]",
    dg: "5** (22 PG)",
    ataque: "2 × proyectil de magma (2d6)",
    gac0: "15 [+4]",
    mv: "60’ (20’)",
    ts: "M10 V11 P12 A13 H14 (5)",
    ml: "11",
    al: "Caótico",
    px: "425",
    na: "1d3 (1d3)",
    tt: "",
    notas: [
      "Inmunidad: El hechizo dormir no le afecta.",
      "Orígenes mágicos: Creadas por poderosos magos."
    ]
  },
  {
    nombre: "Estatua viviente de cristal",
    ca: "4 [15]",
    dg: "3 (13 PG)",
    ataque: "2 × golpe (1d6)",
    gac0: "17 [+2]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "11",
    al: "Legal",
    px: "35",
    na: "1d6 (1d6)",
    tt: "",
    notas: [
      "Inmunidad: El hechizo dormir no le afecta.",
      "Orígenes mágicos: Creadas por poderosos magos.",
      "Ataques: Dependen de la forma de la estatua (las estatuas humanoides pueden usar armas, las animales, garras, etc.)."
    ]
  },
  {
    nombre: "Estegosaurio",
    ca: "3 [16]",
    dg: "11 (49 PG)",
    ataque: "1 × cola (2d8) o 1 × arrollar (2d8)",
    gac0: "11 [+8]",
    mv: "60’ (20’)",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "7",
    al: "Neutral",
    px: "1.100",
    na: "0 (1d4)",
    tt: "",
    notas: [
      "Arrollar: Con una probabilidad de éxito de 3 entre 4 cada ronda. +4 a impactar contra criaturas de tamaño humano o más pequeñas."
    ]
  },
  {
    nombre: "Estirge",
    ca: "7 [12]",
    dg: "1* (4 PG)",
    ataque: "1 × pico (1d3 + chupar sangre)",
    gac0: "19 [0]",
    mv: "30’ (10’) / 180’ (60’) volando",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "9",
    al: "Neutral",
    px: "13",
    na: "1d10 (3d12)",
    tt: "L",
    notas: [
      "Ataque en picado: Su primer ataque tiene +2 a impactar.",
      "Chupar sangre: Si su ataque tiene éxito, se adhiere a su víctima y comienza a drenar su sangre: 1d3 puntos de daño automáticos por ronda.",
      "Desprenderse: Si la estirge o la victima muere."
    ]
  },
  {
    nombre: "Fanático",
    ca: "6 [13] o 4 [15]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "10",
    al: "Legal",
    px: "10",
    na: "0 (1d6+1 × 10)",
    tt: "A",
    notas: [
      "Montados: En caballos de guerra.",
      "Equipo: El 50% del grupo tiene: armadura de cuero, escudo, alabarda; el 25%: armadura de cuero, escudo, arco corto, espada; el 25%: cota de malla, escudo, alabarda.",
      "Campamentos: Los diferentes grupos suelen unirse para vivir en un campamento o tribu de hasta 300 fanáticos, junto a mujeres, niños y animales. 25% de probabilidades de estar amurallado con madera o piedra.",
      "Líderes del campamento: Liderados por un clérigo de nivel 10.",
      "Intolerantes: De otras religiones.",
      "Guerra santa: Ocasionalmente libran guerras contra otras facciones religiosas. Matan o toman como prisionero a cualquier persona de distinta fe. Los prisioneros deben convertirse, de lo contrario serán asesinados o usados como esclavos. Pueden pedir a los personajes legales que se unan a su guerra santa. Los fanáticos sospechan de cualquier personaje que se niegue (sin una buena razón)."
    ]
  },
  {
    nombre: "Fantasma",
    ca: "2 [17]",
    dg: "6** (27 PG)",
    ataque: "1 × toque (1d8 + drenar energía)",
    gac0: "14 [+5]",
    mv: "150’ (50’) / 300’ (100’) volando",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "11",
    al: "Caótico",
    px: "725",
    na: "1d4 (1d8)",
    tt: "E",
    notas: [
      "No muerto: No emite ningún ruido hasta que ataca. Inmune a efectos que afectan a criaturas vivas (como el veneno). Inmune a hechizos que afecten la mente o que permitan leer la mente (como encantamiento, dormir o retener).",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarle.",
      "Drenar energía: Un objetivo golpeado con éxito pierde permanentemente dos niveles de experiencia (o Dados de Golpe). Esto conlleva la perdida de dos Dados de Golpe, así como cualquier beneficio que otorgasen esos niveles (hechizos, salvaciones, etc.). Los PX del personaje se reducen hasta la cantidad mínima del nuevo nivel. Una persona drenada de todos sus niveles se convierte en un fantasma la noche siguiente, bajo el control del fantasma que la mató."
    ]
  },
  {
    nombre: "Gárgola",
    ca: "5 [14]",
    dg: "4 (18 PG)",
    ataque: "2 × garra (1d3), 1 × mordisco (1d6), 1 × cuerno (1d4)",
    gac0: "16 [+3]",
    mv: "90’ (30’) / 150’ (50’) volar",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "11",
    al: "Caótico",
    px: "75",
    na: "1d6 (2d4)",
    tt: "C",
    notas: [
      "Camuflarse con la piedra: Pueden confundirse con estatuas inanimadas.",
      "Guardianes: Casi siempre atacan cuando se les acerca.",
      "Inmune a daño normal: Solo puede ser dañado por ataques mágicos.",
      "Inmunidad: Los hechizos dormir y encantar no le afectan."
    ]
  },
  {
    nombre: "Gigante de fuego",
    ca: "4 [15]",
    dg: "11+2 (51 PG)",
    ataque: "1 × arma (5d6) o 1 × roca (3d6)",
    gac0: "10 [+9]",
    mv: "120’ (40’)",
    ts: "M6 V7 P8 A8 H10 (11)",
    ml: "9",
    al: "Caótico",
    px: "1.100",
    na: "1d2 (1d3)",
    tt: "E + 5.000 mo",
    notas: [
      "Lanzamiento de roca: Hasta 200’.",
      "Inmune al fuego: El fuego no le hace daño alguno.",
      "Castillo: Negro, de muros bajos. Construido con barro cocido y hierro sin forjar.",
      "Guardianes: 20% de posibilidades de 1d3 hidras o, de lo contrario, 3d6 perros del infierno."
    ]
  },
  {
    nombre: "Gigante de hielo",
    ca: "4 [15]",
    dg: "10+1 (46 PG)",
    ataque: "1 × arma (4d6) o 1 × roca (3d6)",
    gac0: "11 [+8]",
    mv: "120’ (40’)",
    ts: "M6 V7 P8 A8 H10 (10)",
    ml: "9",
    al: "Caótico",
    px: "900",
    na: "1d2 (1d3)",
    tt: "E + 5.000 mo",
    notas: [
      "Lanzamiento de roca: Hasta 200’.",
      "Inmune al frío: El frío no le hace daño alguno.",
      "Castillo: En la cima de montañas nevadas.",
      "Guardianes: 20% de posibilidades de 3d6 osos polares o, de lo contrario, 6d6 lobos."
    ]
  },
  {
    nombre: "Gigante de las colinas",
    ca: "4 [15]",
    dg: "8 (36 PG)",
    ataque: "1 × arma (2d8)",
    gac0: "12 [+7]",
    mv: "120’ (40’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "8",
    al: "Caótico",
    px: "650",
    na: "1d4 (2d4)",
    tt: "E + 5.000 mo",
    notas: [
      "Armas: Garrotes y lanzas gigantes."
    ]
  },
  {
    nombre: "Gigante de las nubes",
    ca: "4 [15]",
    dg: "12+3 (57 PG)",
    ataque: "1 × arma (6d6) o 1 × roca (3d6)",
    gac0: "10 [+9]",
    mv: "120’ (40’)",
    ts: "M6 V7 P8 A8 H10 (12)",
    ml: "10",
    al: "Neutral",
    px: "1.100",
    na: "1d2 (1d3)",
    tt: "E + 5.000 mo",
    notas: [
      "Vista y olfato agudos: Solo son sorprendidos con un resultado de 1.",
      "Lanzamiento de roca: Hasta 200’.",
      "Castillo: Construido en la ladera de una montaña o flotando sobre las nubes.",
      "Guardianes: 3d6 halcones gigantes o (solo en las montañas) 6d6 huargos.",
      "Odio hacia los intrusos: Pueden bloquear los pasos de montaña para asegurar su aislamiento."
    ]
  },
  {
    nombre: "Gigante de piedra",
    ca: "4 [15]",
    dg: "9 (40 PG)",
    ataque: "1 × arma (3d6) o 1 × roca (3d6)",
    gac0: "12 [+7]",
    mv: "120’ (40’)",
    ts: "M8 V9 P10 A10 H12 (9)",
    ml: "9",
    al: "Neutral",
    px: "900",
    na: "1d2 (1d6)",
    tt: "E + 5.000 mo",
    notas: [
      "Armas: Garrotes de piedra hechos con enormes estalactitas.",
      "Lanzamiento de roca: Hasta 300’.",
      "Guardianes: 50% de posibilidades de 1d4 osos cavernarios."
    ]
  },
  {
    nombre: "Gigante de las tormentas",
    ca: "2 [17]",
    dg: "15 (67 PG)",
    ataque: "1 × arma (8d6), 1 × golpe de rayo",
    gac0: "9 [+10]",
    mv: "150’ (50’)",
    ts: "M4 V5 P6 A5 H8 (15)",
    ml: "10",
    al: "Legal",
    px: "1.350",
    na: "1 (1d3)",
    tt: "E + 5.000 mo",
    notas: [
      "Invocar tormenta: Necesita 1 turno.",
      "Relámpagos: Durante una tormenta, pueden lanzar rayos cada 5 rondas: 60’ de largo y 5’ de ancho; inflige daño igual a los puntos de golpe actuales del gigante (tirada de salvación contra hechizos para reducir el daño a la mitad); rebota en cualquier superficie dura a su paso.",
      "Inmune al rayo: Los rayos no le producen daño. Disfruta de las tormentas.",
      "Castillo: Sobre las cimas de las montañas, flotando sobre las nubes o en las profundidades del mar.",
      "Guardianes: 2d4 grifos. Bajo el agua: 3d6 cangrejos gigantes."
    ]
  },

  // ============================================================
  // PARTE 3 - Gnoll hasta Murciélago
  // ============================================================
  {
    nombre: "Gnoll",
    ca: "5 [14]",
    dg: "2 (9 PG)",
    ataque: "1 × arma (2d4 o arma +1)",
    gac0: "18 [+1]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Caótico",
    px: "20 (líder: 35)",
    na: "1d6 (3d6)",
    tt: "D",
    notas: [
      "Líder: Los grupos de 20+ gnolls están liderados por un gnoll de 3DG (16PG)."
    ]
  },
  {
    nombre: "Gnomo",
    ca: "5 [14]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "60’ (20’)",
    ts: "M8 V9 P10 A13 H12 (EN1)",
    ml: "8 (10 si está cerca de un líder)",
    al: "Legal o Neutral",
    px: "10 (líder: 20, guardia: 35, cacique: 75)",
    na: "1d8 (5d8)",
    tt: "C",
    notas: [
      "Armas: Suelen usar martillos de guerra y ballestas.",
      "Infravisión: 90’.",
      "Líder: Por cada 20 gnomos hay un líder de 2DG (11PG).",
      "Cacique del clan y guardias: Un cacique de 4DG (18PG) y 1d6 guardias de 3DG (1d4 + 9PG) viven en cada guarida gnoma. El cacique tiene +1 al daño.",
      "Odio hacia los kobolds: Atacarán a cualquier kobold cercano.",
      "Minas y maquinas: Les encanta la maquinaria y la minería, así como el oro y las gemas. Pueden tomar decisiones estúpidas para obtener objetos preciosos. Guerrean contra goblins y kobolds por el control de metales preciosos."
    ]
  },
  {
    nombre: "Goblin",
    ca: "6 [13]",
    dg: "1-1 (3 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "60’ (20’)",
    ts: "M14 V15 P16 A17 H18 (NH)",
    ml: "7 (9 con rey)",
    al: "Caótico",
    px: "5 (guardia: 20, rey: 35)",
    na: "2d4 (6d10)",
    tt: "R (C)",
    notas: [
      "Infravisión: 90’.",
      "Odian el sol: -1 a impactar a plena luz del día.",
      "Jinetes de lobos: El 20% de los grupos de goblins tienen jinetes de lobos: ¼ del grupo van montados a lomos de huargos.",
      "Odio hacia los enanos: Atacará a cualquier enano que vea.",
      "Rey y guardias goblin: Un rey de 3DG (15 PG) y 2d6 guardias de 2DG (2d6 PG) viven en cada guarida goblin. No sufren penalizaciones al atacar a plena luz del día. El rey tiene +1 al daño.",
      "Botín: Solo tienen TT C cuando se encuentran en su guarida o en tierras salvajes."
    ]
  },
  {
    nombre: "Gólem de ámbar",
    ca: "6 [13]",
    dg: "10** (45 PG)",
    ataque: "2 × zarpa (2d6), 1 × mordisco (2d10)",
    gac0: "11 [+8]",
    mv: "180’ (60’)",
    ts: "M10 V11 P12 A13 H14 (5)",
    ml: "12",
    al: "Neutral",
    px: "2.300",
    na: "1 (1)",
    tt: "",
    notas: [
      "Inmune a daño normal: Solo puede ser dañado por ataques mágicos.",
      "Inmunidad: Inmunes al gas; no se ve afectado por los hechizos encantar, retener y dormir.",
      "Rastrear: Sin error.",
      "Detectar criaturas invisibles: A 60’."
    ]
  },
  {
    nombre: "Gólem de bronce",
    ca: "0 [19]",
    dg: "20** (90 PG)",
    ataque: "1 × puño (3d19 + 1d10 calor)",
    gac0: "6 [+13]",
    mv: "240’ (80’)",
    ts: "M6 V7 P8 A8 H10 (10)",
    ml: "12",
    al: "Neutral",
    px: "4.300",
    na: "1 (1)",
    tt: "",
    notas: [
      "Inmune a daño normal: Solo puede ser dañado por ataques mágicos.",
      "Inmunidad: Inmunes al gas; no se ve afectado por los hechizos encantar, retener y dormir.",
      "Sangre ardiente: Suelta un chorro de fuego líquido si recibe daño de un arma con filo; el atacante sufre 2d6 de daño (tirada de salvación contra muerte para evitarlo).",
      "Inmune al fuego: El fuego no le hace daño alguno."
    ]
  },
  {
    nombre: "Gólem de hueso",
    ca: "2 [17]",
    dg: "8 (36 PG)",
    ataque: "2 o 4 × arma (1d6 o arma)",
    gac0: "12 [+7]",
    mv: "120’ (40’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "12",
    al: "Neutral",
    px: "650",
    na: "1 (1)",
    tt: "",
    notas: [
      "Inmune a daño normal: Solo puede ser dañado por ataques mágicos.",
      "Inmunidad: Inmunes al gas; no se ve afectado por los hechizos encantar, retener y dormir.",
      "Armas: 4 armas de una mano o 2 armas de 2 manos.",
      "Atacar a múltiples oponentes: Hasta 2 por ronda.",
      "Inmune a la energía: No resulta dañado por el fuego, el frío ni los rayos."
    ]
  },
  {
    nombre: "Gólem de madera",
    ca: "7 [12]",
    dg: "2+2 (1 PG)",
    ataque: "1 × puño (1d8)",
    gac0: "17 [+2]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "12",
    al: "Neutral",
    px: "25",
    na: "1 (1)",
    tt: "",
    notas: [
      "Inmune a daño normal: Solo puede ser dañado por ataques mágicos.",
      "Inmunidad: Inmunes al gas; no se ve afectado por los hechizos encantar, retener y dormir.",
      "Iniciativa: -1 debido a su lento movimiento.",
      "Inflamable: -2 en salvaciones contra ataques de fuego; sufre un punto extra de daño por cada dado."
    ]
  },
  {
    nombre: "Gorgona",
    ca: "2 [17]",
    dg: "8* (36 PG)",
    ataque: "1 × cuerno (2d6) o 1 × aliento (petrificación)",
    gac0: "12 [+7]",
    mv: "120’ (40’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "8",
    al: "Caótico",
    px: "1.200",
    na: "1d2 (1d4)",
    tt: "E",
    notas: [
      "Carga: Cuando no está cuerpo a cuerpo. Requiere un movimiento sin obstáculos de al menos 20 yardas. Sus cuernos infligen el doble de daño.",
      "Aliento petrificante: Nube de 60’ de largo y 10’ de ancho. Todos los afectados dentro de la nube se convierten en piedra (tirada de salvación contra petrificación para evitarlo). Es inmune a su propio aliento."
    ]
  },
  {
    nombre: "Gran babuino",
    ca: "6 [13]",
    dg: "2 (9 PG)",
    ataque: "1 × garrote (1d6), 1 × mordisco (1d3)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "20",
    na: "2d6 (5d6)",
    tt: "U",
    notas: [
      "Armas: Usan huesos o ramas como garrotes. No usan otras herramientas.",
      "Persecución: Siempre persiguen a una presa que huye.",
      "Presa favorita: Suelen desarrollar un gusto por cierto tipo de carne (¡incluso humana!), cazando a esa criatura con preferencia.",
      "Inquisitivo: Puede seguir a los PJ por curiosidad."
    ]
  },
  {
    nombre: "León",
    ca: "6 [13]",
    dg: "5 (22 PG)",
    ataque: "2 × zarpa (1d4+1), 1 × mordisco (1d10)",
    gac0: "15 [+4]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "9",
    al: "Neutral",
    px: "175",
    na: "1d4 (1d8)",
    tt: "U",
    notas: [
      "Persecución: Siempre persiguen a una presa que huye."
    ]
  },
  {
    nombre: "Pantera",
    ca: "4 [15]",
    dg: "4 (18 PG)",
    ataque: "2 × zarpa (1d4), 1 × mordisco (1d8)",
    gac0: "16 [+3]",
    mv: "210’ (70’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "75",
    na: "1d2 (1d6)",
    tt: "U",
    notas: [
      "Persecución: Siempre persiguen a una presa que huye."
    ]
  },
  {
    nombre: "Puma",
    ca: "6 [13]",
    dg: "3+3 (15 PG)",
    ataque: "2 × zarpa (1d3), 1 × mordisco (1d6)",
    gac0: "16 [+3]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "50",
    na: "1d4 (1d4)",
    tt: "U",
    notas: [
      "Persecución: Siempre persiguen a una presa que huye."
    ]
  },
  {
    nombre: "Tigre",
    ca: "6 [13]",
    dg: "6 (27 PG)",
    ataque: "2 × zarpa (1d6), 1 × mordisco (2d6)",
    gac0: "14 [+5]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "9",
    al: "Neutral",
    px: "275",
    na: "1 (1d3)",
    tt: "U",
    notas: [
      "Persecución: Siempre persiguen a una presa que huye.",
      "Sorpresa: En bosques con 1-4 gracias a su camuflaje."
    ]
  },
  {
    nombre: "Tigre dientes de sable",
    ca: "6 [13]",
    dg: "8 (36 PG)",
    ataque: "2 × zarpa (1d8), 1 × mordisco (2d8)",
    gac0: "12 [+7]",
    mv: "150’ (50’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "10",
    al: "Neutral",
    px: "650",
    na: "1d4 (1d4)",
    tt: "V",
    notas: [
      "Persecución: Siempre persiguen a una presa que huye."
    ]
  },
  {
    nombre: "Grifo",
    ca: "5 [14]",
    dg: "7 (31 PG)",
    ataque: "2 × garra (1d4), 1 × mordisco (2d8)",
    gac0: "13 [+6]",
    mv: "120’ (40’) / 360’ (120’) volando",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "8",
    al: "Neutral",
    px: "450",
    na: "0 (2d8)",
    tt: "E",
    notas: [
      "Ataca a los caballos: Hasta a 120’ a menos que pase un chequeo de moral.",
      "Defiende su nido: Ataca si se acerca alguien.",
      "Domar: Las crías capturadas pueden ser entrenadas como monturas. Su feroz naturaleza no puede ser controlada, por lo que atacarán instintivamente a los caballos."
    ]
  },
  {
    nombre: "Guiverno",
    ca: "3 [16]",
    dg: "7* (31 PG)",
    ataque: "1 × mordisco (2d8), 1 × aguijón (1d6 + veneno)",
    gac0: "13 [+6]",
    mv: "90’ (30’) / 240’ (80’) volar",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "9",
    al: "Caótico",
    px: "850",
    na: "1d2 (1d6)",
    tt: "E",
    notas: [
      "Veneno: Causa la muerte (tirada de salvación contra veneno)."
    ]
  },
  {
    nombre: "Gusano carroñero",
    ca: "7 [12]",
    dg: "3+1* (14 PG)",
    ataque: "8 × tentáculo (parálisis)",
    gac0: "16 [+3]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "9",
    al: "Neutral",
    px: "75",
    na: "1d3 (1d3)",
    tt: "B",
    notas: [
      "Parálisis: Un golpe de un tentáculo causa parálisis durante 2d4 turnos (tirada de salvación contra parálisis). El carroñero intentará devorar a cualquier víctima paralizada.",
      "Reptar: Puede moverse por muros y techos."
    ]
  },
  {
    nombre: "Gusano púrpura",
    ca: "6 [13]",
    dg: "15* (67 PG)",
    ataque: "1 × mordisco (2d8), 1 × aguijón (1d8 + veneno)",
    gac0: "9 [+10]",
    mv: "60’ (20’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "10",
    al: "Neutral",
    px: "2.300",
    na: "1d2 (1d4)",
    tt: "D",
    notas: [
      "Engullir: Con una tirada de ataque con mordisco de 20, o si se supera por o 4 más que el resultado necesario para golpear al objetivo, el gusano se traga una criatura de tamaño humano (o más pequeña). Dentro del vientre del gusano: sufre 3d6 de daño por ronda (hasta que el gusano muere); puede atacar con una daga con -4 a impactar; cuerpo digerido en 6 turnos tras su muerte.",
      "Veneno: Causa la muerte (tirada de salvación contra veneno).",
      "En espacios cerrados: Puede no ser capaz de morder y atacar con su aguijón en el mismo turno."
    ]
  },
  {
    nombre: "Hada",
    ca: "5 [14]",
    dg: "½* (2 PG)",
    ataque: "1 × hechizo (maldición)",
    gac0: "19 [0]",
    mv: "60’ (20’) / 180’ (60’) volando",
    ts: "M12 V13 P13 A15 H15 (E1)",
    ml: "7",
    al: "Neutral",
    px: "6",
    na: "3d6 (5d8)",
    tt: "S",
    notas: [
      "Maldición: Cinco hadas pueden unirse para lanzar una maldición (sin tirada de ataque; tirada de salvación contra hechizos). El efecto es determinado por el Árbitro, pero siempre tendrá algún toque cómico (la víctima se tropieza, su nariz crece, etc.).",
      "Bromistas: Incluso si las atacan, las hadas no tienen interés en matar, solo en hacer bromas."
    ]
  },
  {
    nombre: "Halcón común",
    ca: "8 [11]",
    dg: "½ (2 PG)",
    ataque: "1 × garras o pico (1d2)",
    gac0: "19 [0]",
    mv: "480’ (160’) volando",
    ts: "M14 V15 P16 A17 H18 (HC)",
    ml: "7",
    al: "Neutral",
    px: "5",
    na: "0 (1d6)",
    tt: "",
    notas: [
      "Caída en picado: Pueden caer en picado sobre víctimas visibles desde arriba. Si la víctima es sorprendida, el ataque del halcón inflige el doble de daño. Con una tirada de ataque de 18 o más, el halcón puede llevarse a su víctima (si es del tamaño apropiado).",
      "Adiestrable: Pueden entrenarse como guardianes o animales de caza."
    ]
  },
  {
    nombre: "Halcón gigante",
    ca: "6 [13]",
    dg: "3+3 (16 PG)",
    ataque: "1 × garras o pico (1d6)",
    gac0: "16 [+3]",
    mv: "450’ (150’) volando",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "50",
    na: "0 (1d3)",
    tt: "",
    notas: [
      "Caída en picado: Pueden caer en picado sobre víctimas visibles desde arriba. Si la víctima es sorprendida, el ataque del halcón inflige el doble de daño. Con una tirada de ataque de 18 o más, el halcón puede llevarse a su víctima (si es del tamaño apropiado).",
      "Adiestrable: Pueden entrenarse como guardianes o animales de caza.",
      "Llevarse a su presa: Del tamaño de un mediano o similar."
    ]
  },
  {
    nombre: "Harpía",
    ca: "7 [12]",
    dg: "3* (13 PG)",
    ataque: "2 × garra (1d4), 1 × arma (1d6 o arma), 1 × canto (embrujo)",
    gac0: "17 [+2]",
    mv: "60’ (20’) / 150’ (50’) volando",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "7",
    al: "Caótico",
    px: "50",
    na: "1d6 (2d4)",
    tt: "C",
    notas: [
      "Embrujo: Cualquiera que oiga el canto de una harpía debe hacer una tirada de salvación contra hechizos o cae bajo su hechizo: se mueve hacia las harpías (forcejeando contra quienes intentan impedirlo); defiende a las harpías; obedece cualquiera de sus órdenes (si las entiende); no puede lanzar hechizos o usar objetos mágicos; no puede dañar a las harpías. Si tiene éxito en la tirada no se ve afectado durante el resto del encuentro. Matar a las harpías rompe el embrujo.",
      "Resistencia mágica: +2 a todas las salvaciones."
    ]
  },
  {
    nombre: "Hidra",
    ca: "5 [14]",
    dg: "5 a 12 (8 PG por DG)",
    ataque: "5 a 12 × mordisco (1d10)",
    gac0: "por DG (15 [+4] a 10 [+9])",
    mv: "120’ (40’)",
    ts: "por DG",
    ml: "9",
    al: "Neutral",
    px: "175/275/450/650/900/900/1.100/1.100",
    na: "1 (1)",
    tt: "B",
    notas: [
      "Cabezas: 1D8+4 cabezas; 1 DG por cabeza.",
      "Incapacitar las cabezas: Una cabeza es incapacitada (no puede atacar) por cada 8 puntos de daño recibidos.",
      "Variantes: Pueden existir hidras con ataques de veneno, aliento de fuego, etc."
    ]
  },
  {
    nombre: "Hipogrifo",
    ca: "5 [14]",
    dg: "3+1 (14 PG)",
    ataque: "2 × garra (1d6), 1 × mordisco (1d10)",
    gac0: "16 [+3]",
    mv: "180’ (60’) / 360’ (120’) volando",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "50",
    na: "0 (2d8)",
    tt: "",
    notas: [
      "Odia a los pegasos: Normalmente los atacan.",
      "Montura: Pueden llevar a un jinete de tamaño humano.",
      "Domar: Pueden ser domados como monturas."
    ]
  },
  {
    nombre: "Hobgoblin",
    ca: "6 [13]",
    dg: "1+1 (5 PG)",
    ataque: "1 × arma (1d8 o arma)",
    gac0: "18 [+1]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8 (10 con rey)",
    al: "Caótico",
    px: "15 (guardia: 75, rey: 175)",
    na: "1d6 (4d6)",
    tt: "D",
    notas: [
      "Rey y guardias hobgoblin: Un rey de 5DG (22 PG) y 1d4 guardias de 4DG (3d6 PG) viven en cada guarida hobgoblin. El rey tiene +2 al daño. Puede haber un throghrin entre los guardias del rey."
    ]
  },
  {
    nombre: "Hombre lagarto",
    ca: "5 [15]",
    dg: "2+1 (10 PG)",
    ataque: "1 × arma (1d6+1 o arma +1)",
    gac0: "17 [+2]",
    mv: "60’ (20’) / 120’ (40’) en el agua",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "12",
    al: "Neutral",
    px: "25",
    na: "2d4 (6d6)",
    tt: "D",
    notas: [
      "Armas: Suelen usar lanzas o grandes garrotes.",
      "Devoradores de hombres: Secuestran a humanos y semihumanos para devorarlos."
    ]
  },
  {
    nombre: "Hormiga legionaria",
    ca: "3 [16]",
    dg: "4* (18 PG)",
    ataque: "1 × mordisco (2d6)",
    gac0: "16 [+3]",
    mv: "180’ (60’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "7 (12 en cuerpo a cuerpo)",
    al: "Neutral",
    px: "125",
    na: "2d4 (4d6)",
    tt: "U (ver descripción)",
    notas: [
      "Rapaces: Cuando tienen hambre consumen todo a su paso.",
      "Moral: Una vez llegan al cuerpo a cuerpo atacan implacablemente (Moral 12). Perseguirán a su presa incluso a través de las llamas.",
      "Tesoro de la guarida: 30% de posibilidades de encontrar pepitas de oro por el valor 1d10 × 1.000 mo, extraídas por las hormigas."
    ]
  },
  {
    nombre: "Humano común",
    ca: "9 [10]",
    dg: "½ (2 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "20 [-1]",
    mv: "120’ (40’)",
    ts: "M14 V15 P16 A17 H18 (HC)",
    ml: "6",
    al: "Cualquiera, normalmente Legal",
    px: "5",
    na: "1d4 (1d20)",
    tt: "U",
    notas: [
      "Obtener PX: Deben elegir una clase en cuanto obtienen PX en una aventura."
    ]
  },
  {
    nombre: "Hurón gigante",
    ca: "5 [14]",
    dg: "1+1 (5 PG)",
    ataque: "1 × mordisco (1d8)",
    gac0: "18 [+1]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Neutral",
    px: "15",
    na: "1d8 (1d12)",
    tt: "",
    notas: [
      "Volátil: Temperamento impredecible; puede atacar a su entrenador u otras personas."
    ]
  },
  {
    nombre: "Jabalí",
    ca: "7 [12]",
    dg: "3 (13 PG)",
    ataque: "1 × colmillo (2d4)",
    gac0: "17 [+2]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "9",
    al: "Neutral",
    px: "35",
    na: "1d6 (1d6)",
    tt: "",
    notas: []
  },
  {
    nombre: "Jalea ocre",
    ca: "8 [11]",
    dg: "5* (22 PG)",
    ataque: "1 × toque (2d6)",
    gac0: "15 [+4]",
    mv: "30’ (10’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "12",
    al: "Neutral",
    px: "300",
    na: "1 (0)",
    tt: "",
    notas: [
      "Inmunidad: Solo los ataques basados en frío y fuego pueden dañarle.",
      "División: Los rayos o los ataques con armas hacen que la jalea se divida en 1d4+1 pequeñas jaleas de 2DG que hacen la mitad de daño.",
      "Ácido: Tras un ataque exitoso, se pega a su víctima y echa ácido. El ácido inflige 2d6 de daño cada ronda y destruye cualquier ropa, cuero o madera en una ronda. La piedra y el metal no se ven afectados.",
      "Viscoso: Puede pasar a través de pequeños agujeros y grietas."
    ]
  },
  {
    nombre: "Kobold",
    ca: "7 [12]",
    dg: "½ (2 PG)",
    ataque: "1 × arma (1d4 o arma -1)",
    gac0: "19 [0]",
    mv: "60’ (20’)",
    ts: "M14 V15 P16 A17 H18 (HC)",
    ml: "6 (8 con cacique)",
    al: "Caótico",
    px: "5 (guardia: 15, cacique: 20)",
    na: "4d4 (6d10)",
    tt: "P (J)",
    notas: [
      "Emboscada: Preparan ataques sorpresa.",
      "Infravisión: 90’.",
      "Odio hacia los gnomos: Atacarán a cualquier gnomo que vea.",
      "Cacique y guardias: Un cacique de 2DG (9 PG) y 1d6 guardias de 1+1DG (6 PG) viven en cada guarida kobold.",
      "Botín: Solo tienen TT J cuando se encuentran en su guarida o en tierras salvajes."
    ]
  },
  {
    nombre: "Camaleón cornudo",
    ca: "2 [17]",
    dg: "5* (22 PG)",
    ataque: "1 × lengua/mordisco (2d4), 1 × cuerno (1d6), 1 × cola (derribo)",
    gac0: "15 [+4]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "7",
    al: "Neutral",
    px: "300",
    na: "1d3 (1d6)",
    tt: "U",
    notas: [
      "Sorpresa: Con 1-5 gracias a su camuflaje.",
      "Lengua pegajosa: Puede atacar a objetivos a 5’. Si el ataque tiene éxito, la víctima es arrastrada hasta su boca y mordida (2d4 de daño).",
      "Cola: No causa daño, pero derriba a su oponente, que no puede atacar esa ronda."
    ]
  },
  {
    nombre: "Draco",
    ca: "5 [14]",
    dg: "4+2 (20 PG)",
    ataque: "1 × mordisco (1d10)",
    gac0: "15 [+4]",
    mv: "120’ (40’) / 210’ (70’) volando",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "7",
    al: "Neutral",
    px: "125",
    na: "1d4 (1d8)",
    tt: "U",
    notas: []
  },
  {
    nombre: "Geco",
    ca: "5 [14]",
    dg: "3+1 (14 PG)",
    ataque: "1 × mordisco (1d8)",
    gac0: "16 [+3]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "7",
    al: "Neutral",
    px: "50",
    na: "1d6 (1d10)",
    tt: "U",
    notas: [
      "Reptar: Trepa por las paredes y muros para sorprender a sus víctimas."
    ]
  },
  {
    nombre: "Tuátara",
    ca: "4 [15]",
    dg: "6 (27 PG)",
    ataque: "2 × garra (1d4), 1 × mordisco (2d6)",
    gac0: "14 [+5]",
    mv: "90’ (30’)",
    ts: "M10 V11 P11 A13 H14 (4)",
    ml: "6",
    al: "Neutral",
    px: "275",
    na: "1d2 (1d4)",
    tt: "V",
    notas: [
      "Infravisión: 90’. Gracias a sus membranas oculares retráctiles."
    ]
  },
  {
    nombre: "Langosta cavernaria",
    ca: "4 [15]",
    dg: "2 (9 PG)",
    ataque: "1 × mordisco (1d2) o 1 × salto (1d4) o 1 × escupitajo (hedor)",
    gac0: "18 [+1]",
    mv: "60’ (20’) / 180’ (60’) volando",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "5",
    al: "Neutral",
    px: "20",
    na: "2d10 (1d10)",
    tt: "",
    notas: [
      "Camuflarse con la piedra: Puede ser pasada por alto o confundirse con una estatua debido a su coloración pétrea.",
      "Grito: Si es atacada o asustada, grita para avisar a otras. Esto puede atraer monstruos errantes (20% por ronda).",
      "Salto: Muy asustadiza. Si es atacada, intentará huir saltando hasta 60’. 50% de probabilidades de saltar hacia un enemigo al azar, en cuyo caso el salto se considera un ataque.",
      "Escupitajo: La langosta escupe a modo de defensa contra un objetivo a 10’. El objetivo se considera que tiene CA 9 [10]. El personaje afectado se ve cubierto en un escupitajo apestoso y es incapaz de actuar durante 1 turno (tirada de salvación contra veneno). Hasta que se limpie el escupitajo, otros personajes a 5’ deben realizar una tirada de salvación contra veneno o caen enfermos.",
      "Inmunidad al veneno: Inmune al moho amarillo y a la mayoría de los venenos, debido a su hábito de comer hongos."
    ]
  },
  {
    nombre: "Hombre-jabalí",
    ca: "4 [15] (9 [10] en forma humana)",
    dg: "4+1* (19 PG)",
    ataque: "1 × colmillo/mordisco (2d6)",
    gac0: "15 [+4]",
    mv: "150’ (50’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "9",
    al: "Neutral",
    px: "200",
    na: "1d4 (2d4)",
    tt: "C",
    notas: [
      "Ira de batalla: En forma humana pueden entrar en una ira de batalla (+2 a impactar; luchan hasta la muerte). Esta ira a veces les hace atacar a sus aliados.",
      "Forma humana: Tienen características físicas que recuerdan a su forma animal.",
      "Inmune a daño normal: En forma animal, solo reciben daño de las armas de plata o la magia.",
      "Idiomas: En forma humana, pueden hablar con normalidad. En forma animal, solo pueden comunicarse con animales de su mismo tipo.",
      "Armadura: No la usan porque impide el cambio de forma.",
      "Invocar animales: Puede invocar 1-2 animales de su mismo tipo de los alrededores. Estos animales llegan en 1d4 rondas.",
      "Acónito: Si el licántropo es golpeado, debe realizar una salvación contra veneno o huir.",
      "Reversión: Si muere, vuelve a su forma humana.",
      "Olor: Los caballos y otros animales se asustan al oler el rastro de un licántropo.",
      "Infección: Un personaje que pierde más de la mitad de sus puntos de golpe por los ataques naturales de un licántropo contrae licantropía. Los humanos se convierten en licántropos del mismo tipo (y pasan a ser controlados por el Árbitro); el resto de razas mueren. La enfermedad tiene efecto en 2d12 días, y muestra los primeros síntomas en la mitad de tiempo."
    ]
  },
  {
    nombre: "Hombre-lobo",
    ca: "5 [14] (9 [10] en forma humana)",
    dg: "4* (18 PG)",
    ataque: "1 × mordisco (2d4)",
    gac0: "16 [+3]",
    mv: "180’ (60’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "8",
    al: "Caótico",
    px: "125 (líder: 300)",
    na: "1d46 (2d6)",
    tt: "C",
    notas: [
      "Líder: Los grupos de 5+ hombres-lobo están liderados por un hombre-lobo de 5DG (30 PG). El líder obtiene +2 a todas sus tiradas de daño.",
      "Forma humana: Tienen características físicas que recuerdan a su forma animal.",
      "Inmune a daño normal: En forma animal, solo reciben daño de las armas de plata o la magia.",
      "Idiomas: En forma humana, pueden hablar con normalidad. En forma animal, solo pueden comunicarse con animales de su mismo tipo.",
      "Armadura: No la usan porque impide el cambio de forma.",
      "Invocar animales: Puede invocar 1-2 animales de su mismo tipo de los alrededores. Estos animales llegan en 1d4 rondas.",
      "Acónito: Si el licántropo es golpeado, debe realizar una salvación contra veneno o huir.",
      "Reversión: Si muere, vuelve a su forma humana.",
      "Olor: Los caballos y otros animales se asustan al oler el rastro de un licántropo.",
      "Infección: Un personaje que pierde más de la mitad de sus puntos de golpe por los ataques naturales de un licántropo contrae licantropía. Los humanos se convierten en licántropos del mismo tipo (y pasan a ser controlados por el Árbitro); el resto de razas mueren. La enfermedad tiene efecto en 2d12 días, y muestra los primeros síntomas en la mitad de tiempo."
    ]
  },
  {
    nombre: "Hombre-oso",
    ca: "2 [17] (8 [11] en forma humana)",
    dg: "6* (27 PG)",
    ataque: "2 × zarpa (2d4), 1 × mordisco (2d8)",
    gac0: "14 [+5]",
    mv: "120’ (40’)",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "10",
    al: "Neutral",
    px: "500",
    na: "1d4 (1d4)",
    tt: "C",
    notas: [
      "Amigable: Puede ser amigable, si se le acercan pacíficamente.",
      "Abrazo de oso: Si una víctima es golpeada por ambas zarpas en la misma ronda, el hombre-oso la abraza y causa 2d8 puntos de daño automático.",
      "Forma humana: Tienen características físicas que recuerdan a su forma animal.",
      "Inmune a daño normal: En forma animal, solo reciben daño de las armas de plata o la magia.",
      "Idiomas: En forma humana, pueden hablar con normalidad. En forma animal, solo pueden comunicarse con animales de su mismo tipo.",
      "Armadura: No la usan porque impide el cambio de forma.",
      "Invocar animales: Puede invocar 1-2 animales de su mismo tipo de los alrededores. Estos animales llegan en 1d4 rondas.",
      "Acónito: Si el licántropo es golpeado, debe realizar una salvación contra veneno o huir.",
      "Reversión: Si muere, vuelve a su forma humana.",
      "Olor: Los caballos y otros animales se asustan al oler el rastro de un licántropo.",
      "Infección: Un personaje que pierde más de la mitad de sus puntos de golpe por los ataques naturales de un licántropo contrae licantropía. Los humanos se convierten en licántropos del mismo tipo (y pasan a ser controlados por el Árbitro); el resto de razas mueren. La enfermedad tiene efecto en 2d12 días, y muestra los primeros síntomas en la mitad de tiempo."
    ]
  },
  {
    nombre: "Hombre-puerco",
    ca: "3 [16] (9 [10] en forma humana)",
    dg: "9* (40 PG)",
    ataque: "1 × embestida (2d6) o 1 × arma (1d6 o arma) o 1 × magia (embrujo)",
    gac0: "12 [+7]",
    mv: "180’ (60’) / 120’ (40’) en forma humana",
    ts: "M8 V9 P10 A10 H12 (9)",
    ml: "10",
    al: "Caótico",
    px: "1.600",
    na: "1d3 (1d4)",
    tt: "C",
    notas: [
      "Cambio de forma: Solo por la noche.",
      "Emboscada: Prefieren atacar por sorpresa.",
      "Embrujar persona: 3 veces al día. La víctima debe realizar una tirada de salvación contra hechizos con -2 o es embrujado: se mueve hacia el hombre-puerco (forcejeando contra quienes intenten impedirlo); defiende al hombre-puerco, obedece cualquiera de sus órdenes (si lo entiende); no puede lanzar hechizos o usar objetos mágicos; no puede dañar al hombre-puerco. Matar al hombre-puerco rompe el embrujo.",
      "Víctimas del embrujo: 1d4-1 víctimas acompañan al hombre-puerco.",
      "Forma humana: Tienen características físicas que recuerdan a su forma animal.",
      "Inmune a daño normal: En forma animal, solo reciben daño de las armas de plata o la magia.",
      "Idiomas: En forma humana, pueden hablar con normalidad. En forma animal, solo pueden comunicarse con animales de su mismo tipo.",
      "Armadura: No la usan porque impide el cambio de forma.",
      "Invocar animales: Puede invocar 1-2 animales de su mismo tipo de los alrededores. Estos animales llegan en 1d4 rondas.",
      "Acónito: Si el licántropo es golpeado, debe realizar una salvación contra veneno o huir.",
      "Reversión: Si muere, vuelve a su forma humana.",
      "Olor: Los caballos y otros animales se asustan al oler el rastro de un licántropo.",
      "Infección: Un personaje que pierde más de la mitad de sus puntos de golpe por los ataques naturales de un licántropo contrae licantropía. Los humanos se convierten en licántropos del mismo tipo (y pasan a ser controlados por el Árbitro); el resto de razas mueren. La enfermedad tiene efecto en 2d12 días, y muestra los primeros síntomas en la mitad de tiempo."
    ]
  },
  {
    nombre: "Hombre-rata",
    ca: "7 [12] (9 [10] en forma humana)",
    dg: "3* (13 PG)",
    ataque: "1 × mordisco (1d4) o 1 × arma (1d6 o arma)",
    gac0: "17 [+2]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "8",
    al: "Caótico",
    px: "50",
    na: "1d8 (2d8)",
    tt: "C",
    notas: [
      "Sorpresa: Emboscada con un resultado 1-4.",
      "Idiomas: Puede hablar común en ambas formas.",
      "Armas: Puede usar armas en su forma animal.",
      "Forma humana: Tienen características físicas que recuerdan a su forma animal.",
      "Inmune a daño normal: En forma animal, solo reciben daño de las armas de plata o la magia.",
      "Armadura: No la usan porque impide el cambio de forma.",
      "Invocar animales: Puede invocar 1-2 animales de su mismo tipo de los alrededores (ratas gigantes). Estos animales llegan en 1d4 rondas.",
      "Acónito: Si el licántropo es golpeado, debe realizar una salvación contra veneno o huir.",
      "Reversión: Si muere, vuelve a su forma humana.",
      "Olor: Los caballos y otros animales se asustan al oler el rastro de un licántropo.",
      "Infección: Un personaje que pierde más de la mitad de sus puntos de golpe por los ataques naturales de un licántropo contrae licantropía. Los humanos se convierten en licántropos del mismo tipo (y pasan a ser controlados por el Árbitro); el resto de razas mueren. La enfermedad tiene efecto en 2d12 días, y muestra los primeros síntomas en la mitad de tiempo."
    ]
  },
  {
    nombre: "Hombre-tigre",
    ca: "3 [16] (9 [10] en forma humana)",
    dg: "5* (22 PG)",
    ataque: "2 × garra (1d6), 1 × mordisco (2d6)",
    gac0: "15 [+4]",
    mv: "150’ (50’)",
    ts: "M10 V11 P12 A13 H14 (5)",
    ml: "9",
    al: "Neutral",
    px: "300",
    na: "1d4 (1d4)",
    tt: "C",
    notas: [
      "Sorpresa: Con 1-4 gracias al sigilo.",
      "Forma humana: Tienen características físicas que recuerdan a su forma animal.",
      "Inmune a daño normal: En forma animal, solo reciben daño de las armas de plata o la magia.",
      "Idiomas: En forma humana, pueden hablar con normalidad. En forma animal, solo pueden comunicarse con animales de su mismo tipo.",
      "Armadura: No la usan porque impide el cambio de forma.",
      "Invocar animales: Puede invocar 1-2 animales de su mismo tipo de los alrededores. Estos animales llegan en 1d4 rondas.",
      "Acónito: Si el licántropo es golpeado, debe realizar una salvación contra veneno o huir.",
      "Reversión: Si muere, vuelve a su forma humana.",
      "Olor: Los caballos y otros animales se asustan al oler el rastro de un licántropo.",
      "Infección: Un personaje que pierde más de la mitad de sus puntos de golpe por los ataques naturales de un licántropo contrae licantropía. Los humanos se convierten en licántropos del mismo tipo (y pasan a ser controlados por el Árbitro); el resto de razas mueren. La enfermedad tiene efecto en 2d12 días, y muestra los primeros síntomas en la mitad de tiempo."
    ]
  },
  {
    nombre: "Huargo",
    ca: "6 [13]",
    dg: "4+1 (19 PG)",
    ataque: "1 × mordisco (2d4)",
    gac0: "15 [+4]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "125",
    na: "1d4 (2d4)",
    tt: "",
    notas: [
      "Domesticar: A discreción del Árbitro, los cachorros capturados pueden ser entrenados como perros. Los huargos son feroces y extremadamente difíciles de domesticar.",
      "Montura: A veces son entrenados como monturas por los goblin."
    ]
  },
  {
    nombre: "Lobo común",
    ca: "7 [12]",
    dg: "2+2 (11 PG)",
    ataque: "1 × mordisco (1d6)",
    gac0: "17 [+2]",
    mv: "180’ (60’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "6 (8 en manada)",
    al: "Neutral",
    px: "25",
    na: "2d6 (3d6)",
    tt: "",
    notas: [
      "Domesticar: A discreción del Árbitro, los cachorros capturados pueden ser entrenados como perros. Los lobos son muy difíciles de domesticar.",
      "Poder de la manada: Los grupos de 4 o más lobos tienen moral 8. Esta bonificación a la moral se pierde si la manada se ve reducida a menos del 50% de su tamaño original."
    ]
  },
  {
    nombre: "Lodo verde",
    ca: "No se necesita tirada para impactar",
    dg: "2* (9 PG)",
    ataque: "1 × toque (consume la carne)",
    gac0: "18 [+1]",
    mv: "3’ (1’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "12",
    al: "Neutral",
    px: "25",
    na: "1 (0)",
    tt: "",
    notas: [
      "Sorpresa: Sorprende a los personajes cayendo sobre ellos desde el techo.",
      "Ácido: Al entrar en contacto con su víctima, se pega y rezuma ácido. El ácido destruye la madera o el metal (incluso la armadura) en 6 rondas, pero no afecta a la piedra.",
      "Consume la carne: Una vez en contacto con carne durante 6 rondas, la víctima se convierte en un lodo verde en 1d4 rondas.",
      "Quitar: Una vez pegado a una víctima, solo puede quitarse con fuego. Esto causa la mitad de daño a la víctima y la otra mitad al lodo.",
      "Inmunidad: Inmune a todos los ataques excepto de frío y fuego."
    ]
  },
  {
    nombre: "Mantícora",
    ca: "4 [15]",
    dg: "6+1* (28 PG)",
    ataque: "2 × zarpa (1d4), 1 × mordisco (2d4) o 6 × cola con púas (1d6)",
    gac0: "13 [+6]",
    mv: "120’ (40’) / 180’ (60’) volando",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "9",
    al: "Caótico",
    px: "350",
    na: "1d2 (1d4)",
    tt: "D",
    notas: [
      "Cola con púas: 180’ de alcance. 24 púas en total. Se regeneran 2 cada día.",
      "Rastreo y emboscada: Sigue a los humanos y les ataca con su cola cuando se paran a descansar."
    ]
  },
  {
    nombre: "Mastodonte",
    ca: "3 [16]",
    dg: "15* (67 PG)",
    ataque: "2 × colmillo (2d6) o 1 × arrollar (4d8)",
    gac0: "9 [+10]",
    mv: "120’ (40’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "8",
    al: "Neutral",
    px: "1.350",
    na: "0 (2d8)",
    tt: "Colmillos",
    notas: [
      "Carga: Durante la primera ronda del combate, si no está cuerpo a cuerpo. Requiere un movimiento sin obstáculos de al menos 20 yardas. Los colmillos infligen el doble de daño.",
      "Arrollar: Con una probabilidad de éxito de 3 entre 4 cada ronda. +4 a impactar contra criaturas de tamaño humano o más pequeñas.",
      "Marfil: Cada colmillo tiene un valor de 2d4 × 100 mo."
    ]
  },
  {
    nombre: "Mediano",
    ca: "7 [12]",
    dg: "1-1 (3 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "90’ (30’)",
    ts: "M8 V9 P10 A13 H12 (M1)",
    ml: "7",
    al: "Legal",
    px: "5 (guardia: 20)",
    na: "3d6 (5d8)",
    tt: "V (B)",
    notas: [
      "Líder y milicia: Cada aldea está liderada por un mediano de nivel 1d6+1. También está defendida por 5d4 guardias de 2DG.",
      "Botín: Solo tienen TT B cuando se encuentran en tierras salvajes."
    ]
  },
  {
    nombre: "Medusa",
    ca: "8 [11]",
    dg: "4** (18 PG)",
    ataque: "1 × mordeduras de serpiente (1d6 + veneno)",
    gac0: "16 [+3]",
    mv: "90’ (30’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "8",
    al: "Caótico",
    px: "175",
    na: "1d3 (1d4)",
    tt: "F",
    notas: [
      "Disfraz: Usa capas con capucha para atraer a las víctimas antes de revelar su verdadera forma.",
      "Petrificación: Cualquiera que mire a una medusa a la cara se convierte en piedra (tirada de salvación contra petrificación para evitarlo).",
      "Evitar la mirada: -4 a impactar; la medusa gana +2 a su ataque.",
      "Espejo: El reflejo de una medusa es inofensivo. Si una medusa ve su propio reflejo, debe tener éxito en la tirada de salvación o será petrificada.",
      "Veneno: Las mordeduras de las serpientes son venenosas, la víctima debe tener éxito en una tirada de salvación contra veneno o muere en 1 turno.",
      "Resistencia mágica: +2 a cualquier salvación contra hechizos."
    ]
  },
  {
    nombre: "Mercader",
    ca: "5 [14]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "Varía",
    al: "Neutral",
    px: "10",
    na: "0 (1d2)",
    tt: "A",
    notas: [
      "Armas: Espada y daga.",
      "Montados: A lomos de caballo, camello, o mula (según el terreno).",
      "Carros: 2 por cada mercader. Tirados por caballos, camellos o mulas (según el terreno).",
      "Guardias de la caravana: 4 guardias (guerreros de nivel 1) de CA 4 [15] por cada mercader. Equipados con ballestas, espadas, y dagas.",
      "Tenientes: 2 tenientes (guerreros de nivel 2-3) de CA 4 [15] por cada mercader. Equipados igual que los guardias.",
      "Capitán: Los guardias están liderados por un guerrero de nivel 5 de CA 4 [15]. Equipados igual que los guardias.",
      "Animales de carga: 1d12 caballos, mulas o camellos adicionales.",
      "Tesoro: Debería reducirse si hay menos de 10 mercaderes en el grupo."
    ]
  },
  {
    nombre: "Minotauro",
    ca: "6 [13]",
    dg: "6 (27 PG)",
    ataque: "1 × cuernos (1d6), 1 × mordisco (1d6) o 1 × arma (1d6+2 o arma +2)",
    gac0: "14 [+5]",
    mv: "120’ (40’)",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "12",
    al: "Caótico",
    px: "275",
    na: "1d6 (1d8)",
    tt: "C",
    notas: [
      "Armas: Suelen usar hachas, garrotes o lanzas.",
      "Agresiva: Atacan a cualquier criatura del mismo tamaño o menor en cuanto las ven. Persigue a sus víctimas hasta que las pierde de vista."
    ]
  },
  {
    nombre: "Moho amarillo",
    ca: "No se necesita tirada para impactar",
    dg: "2* (9 PG)",
    ataque: "1 × esporas (1d6 + asfixia)",
    gac0: "18 [+1]",
    mv: "0",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "12",
    al: "Neutral",
    px: "25",
    na: "1d8 (1d4)",
    tt: "",
    notas: [
      "Área: Cada área de 10 pies cuadrados cubierta por moho amarillo se considera una criatura individual (un área de 10’ × 10’ se considerarían 10 mohos amarillos).",
      "Inmunidad: Inmune a todos los ataques excepto el fuego (una antorcha inflige 1d4 puntos de daño).",
      "Nube de esporas: 50% de probabilidades de atacar si es tocado (o dañado): libera una nube de esporas que afecta a todos dentro de un área de 10’.",
      "Asfixia: Tirada de salvación contra muerte o muerte en 6 rondas.",
      "Erosión: La madera o el cuero en contacto con el moho es devorado."
    ]
  },
  {
    nombre: "Momia",
    ca: "3 [16]",
    dg: "5+1* (23 PG)",
    ataque: "1 × toque (1d12 + enfermedad)",
    gac0: "14 [+5]",
    mv: "60’ (20’)",
    ts: "M10 V11 P12 A13 H14 (5)",
    ml: "12",
    al: "Caótico",
    px: "400",
    na: "1d4 (1d12)",
    tt: "D",
    notas: [
      "Terror paralizante: Cualquiera que vea una momia debe realizar una tirada de salvación contra parálisis o se encontrará paralizado del terror. La parálisis se rompe si la momia ataca o se pierde de vista.",
      "Enfermedad: Cualquiera que sea golpeado por la momia contrae una enfermedad de putrefacción. La sanación mágica no es efectiva y la sanación natural es diez veces más lenta. La enfermedad solo podrá ser eliminada con magia.",
      "Inmune al daño: Solo recibe daño del fuego o la magia. Todo el daño se reduce a la mitad.",
      "No muerto: No emite ningún ruido hasta que ataca. Inmune a efectos que afectan a criaturas vivas (como el veneno). Inmune a hechizos que afecten la mente o que permitan leer la mente (como encantar, dormir o retener)."
    ]
  },
  {
    nombre: "Monstruo corrosivo",
    ca: "2 [17]",
    dg: "5 (22 PG)",
    ataque: "1 × antena (oxidar)",
    gac0: "15 [+4]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "7",
    al: "Neutral",
    px: "175",
    na: "1d4 (1d4)",
    tt: "",
    notas: [
      "Oxidar: Cualquier metal que roce un monstruo corrosivo (como las armas que lo golpean o la armadura impactada por una antena) se oxida instantáneamente. Los objetos mágicos tienen un 10% por cada «+» de resistir a la oxidación, pero cada vez que se ven afectados, pierden un «+».",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarle.",
      "Huelen el metal: Se ven atraídos por su olor."
    ]
  },
  {
    nombre: "Mosca ladrona",
    ca: "6 [13]",
    dg: "2 (9 PG)",
    ataque: "1 × mordisco (1d8)",
    gac0: "18 [+1]",
    mv: "90’ (30’) / 180’ (60’) volando",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Neutral",
    px: "20",
    na: "1d6 (2d6)",
    tt: "U",
    notas: [
      "Sorpresa: Cazadores pacientes. Ataque sorpresa con 1-4 mientras esperan en las sombras a su presa.",
      "Inmunidad al veneno: No les afecta el veneno de las abejas asesinas.",
      "Salto: Pueden saltar hasta 30’ para luego atacar."
    ]
  },
  {
    nombre: "Mula",
    ca: "7 [12]",
    dg: "2 (9 PG)",
    ataque: "1 × patada (1d4) o 1 × mordisco (1d3)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M14 V15 P16 A17 H18 (HC)",
    ml: "8",
    al: "Neutral",
    px: "20",
    na: "1d8 (2d6)",
    tt: "",
    notas: [
      "Tenaz: Puede usarse bajo tierra si el Árbitro lo permite.",
      "Defensiva: Puede atacar si se siente amenazada, pero no puede ser entrenada para atacar cuando se le ordene.",
      "Bestia de carga: Transporta hasta 2.000 monedas sin carga; y hasta 4.000 con movimiento reducido a la mitad."
    ]
  },
  {
    nombre: "Murciélago gigante",
    ca: "6 [13]",
    dg: "2 (9 PG)",
    ataque: "1 × mordisco (1d4)",
    gac0: "18 [+1]",
    mv: "30’ (10’) / 180’ (60’) volando",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Neutral",
    px: "20",
    na: "1d10 (1d10)",
    tt: "",
    notas: [
      "Ecolocalización: No se ve afectado por efectos que impidan, modifiquen o dependan de la vista. Cegados por silencio mágico."
    ]
  },
  {
    nombre: "Murciélago vampiro gigante",
    ca: "6 [13]",
    dg: "2 (9 PG)",
    ataque: "1 × mordisco (1d4 + inconsciencia)",
    gac0: "18 [+1]",
    mv: "30’ (10’) / 180’ (60’) volando",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Neutral",
    px: "20",
    na: "1d10 (1d10)",
    tt: "",
    notas: [
      "Ecolocalización: No se ve afectado por efectos que impidan, modifiquen o dependan de la vista. Cegados por silencio mágico.",
      "Inconsciencia: Durante 1d10 rondas (tirada de salvación contra parálisis).",
      "Drenar sangre: Un murciélago vampiro puede drenar la sangre de una víctima inconsciente: 1d4 puntos de daño automáticos por ronda. Una víctima que muere a causa de esta habilidad se convierte en un no muerto (posiblemente un vampiro) tras 24 horas (tirada de salvación contra hechizos)."
    ]
  },
  {
    nombre: "Murciélago común",
    ca: "6 [13]",
    dg: "1 PG",
    ataque: "1 × enjambre (confusión)",
    gac0: "20 [-1]",
    mv: "9’ (3’) / 120’ (40’) volando",
    ts: "M14 V15 P16 A17 H18 (HC)",
    ml: "6",
    al: "Neutral",
    px: "5",
    na: "1d100 (1d100)",
    tt: "",
    notas: [
      "Ecolocalización: No se ve afectado por efectos que impidan, modifiquen o dependan de la vista. Cegados por silencio mágico.",
      "Enjambre: 10 murciélagos pueden volar alrededor de la cabeza de su objetivo, causándole confusión: -2 a tiradas de ataque y salvaciones; no puede lanzar hechizos.",
      "Ataques: Igual que un humano común.",
      "Cobardes: A menos que hayan sido invocados o controlados mágicamente, los murciélagos comunes chequean moral cada ronda."
    ]
  },

  // ============================================================
  // PARTE 4 - Musaraña gigante hasta Rata
  // ============================================================
  {
    nombre: "Musaraña gigante",
    ca: "4 [15]",
    dg: "1 (4 PG)",
    ataque: "2 × mordisco (1d6)",
    gac0: "19 [0]",
    mv: "180’ (60’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "10",
    al: "Neutral",
    px: "10",
    na: "1d4 (1d8)",
    tt: "",
    notas: [
      "Iniciativa: Siempre gana la iniciativa en la ronda de su primer ataque. +1 a la iniciativa en la ronda de su segundo ataque.",
      "Feroz: Se lanza a la cabeza de su objetivo. Los objetivos con 3 DG o menos deben hacer una tirada de salvación contra muerte o huir.",
      "Escalar: Hábiles escaladores; pueden saltar hasta 5’.",
      "Territorial: Defienden ferozmente su zona de caza de cualquier intruso.",
      "Ecolocalización: Perciben sus alrededores hasta 60’. No se ven afectados por la falta de luz. Si no pueden oír (por ejemplo, silencio en un radio de 15’): CA reducido a 8 [11], -4 a sus ataques."
    ]
  },
  {
    nombre: "Neandertal (cavernícola)",
    ca: "8 [11]",
    dg: "2 (9 PG)",
    ataque: "1 × arma (2d4 o arma +1)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "7",
    al: "Legal",
    px: "20",
    na: "1d10 (1d4 × 10)",
    tt: "C",
    notas: [
      "Armas: Hachas o martillos de piedra, garrotes o lanzas.",
      "Líderes: Dos líderes (un hombre y una mujer) de 6DG viven en cada guarida neandertal. Miden 10’ de altura y pertenecen a una raza relacionada pero distinta.",
      "Animosidad racial: Atacan a cualquier ogro a la vista. Odian a los goblins y los kobolds.",
      "Mascotas: A veces tienen simios como mascotas (ver Simio blanco)."
    ]
  },
  {
    nombre: "Necrófago",
    ca: "6 [13]",
    dg: "2* (9 PG)",
    ataque: "2 × garra (1d3 + parálisis), 1 × mordisco (1d3 + parálisis)",
    gac0: "18 [+1]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "9",
    al: "Caótico",
    px: "25",
    na: "1d6 (2d8)",
    tt: "B",
    notas: [
      "Parálisis: Durante 2d4 rondas (tirada de salvación contra parálisis). Los elfos y las criaturas más grande que un ogro no se ven afectados. Tras paralizar a su objetivo, el necrófago atacará a otro.",
      "No muerto: No emite ningún ruido hasta que ataca. Inmune a efectos que afectan a criaturas vivas (como el veneno). Inmune a hechizos que afecten la mente o que permitan leer la mente (como encantar, dormir o retener)."
    ]
  },
  {
    nombre: "Nixie",
    ca: "7 [12]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d4) o 1 × hechizo grupal (embrujo)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M12 V13 P13 A15 H15 (E1)",
    ml: "6",
    al: "Neutral",
    px: "10",
    na: "0 (2d20)",
    tt: "B",
    notas: [
      "Tímida: Intenta embrujar a los intrusos para evitar el combate.",
      "Armas: Dagas y pequeños tridentes (cuentan como lanzas).",
      "Embrujo: 10 nixies pueden lanzar un hechizo en conjunto para embrujar a una víctima durante un año. La víctima debe hacer una tirada de salvación contra hechizos o cae bajo su embrujo: se mueve hacia las nixies (forcejeando contra quienes intentan impedirlo); defiende a las nixies; obedece cualquiera de sus órdenes (si las entiende); no puede lanzar hechizos o usar objetos mágicos; no puede dañar a las nixies. Matar a las nixies rompe el embrujo.",
      "Invocar lubina gigante: Cada nixie puede invocar un pez para que le ayude en combate.",
      "Otorgar respirar bajo el agua: Puede lanzar el hechizo sobre esclavos embrujados. El efecto dura un día."
    ]
  },
  {
    nombre: "Noble",
    ca: "2 [17]",
    dg: "3 (13 PG)",
    ataque: "1 × arma (1d8 o arma)",
    gac0: "17 [+2]",
    mv: "60’ (20’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "8",
    al: "Cualquiera",
    px: "35",
    na: "2d6 (2d6)",
    tt: "V × 3",
    notas: [
      "Clase: Suelen tratarse como si fueran guerreros de nivel 3, pero pueden ser de cualquier clase y nivel.",
      "Escudero y sirvientes: Siempre acompañado por un guerrero de nivel 2 (escudero) y hasta 10 guerreros de nivel 1 (sirvientes)."
    ]
  },
  {
    nombre: "Nómada",
    ca: "7 [12] a 4",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Cualquiera",
    px: "10",
    na: "0 (1d4 × 10)",
    tt: "A",
    notas: [
      "Montados: A lomos de caballos de montar o camellos (en el desierto).",
      "Armas (desierto): Un 50% tiene: armadura de cuero, escudo, alabarda; un 30%: cota de malla, escudo, alabarda; un 20%: armadura de cuero, arco corto.",
      "Armas (estepas): Un 50% tiene: armadura de cuero, arco corto; un 20%: armadura de cuero, escudo, alabarda; un 20%: cota de malla, arco corto; un 10%: cota de malla, escudo, alabarda, y puede ir a lomos de un caballo de guerra.",
      "Líderes: Por cada 25 nómadas hay un guerrero de nivel 2. Por cada 40 nómadas hay un guerrero de nivel 4.",
      "Campamentos: Los diferentes grupos de caza suelen unirse para vivir en una tribu de hasta 300 guerreros nómadas.",
      "Líderes del campamento: Cada campamento está liderado por un jefe tribal (guerrero de nivel 8), además de un guerrero de nivel 5 por cada 100 nómadas. 50% de probabilidades de un clérigo de nivel 9; 25% de probabilidades de un mago de nivel 8.",
      "Botín: Solo tienen TT A cuando están en su campamento.",
      "Mercaderes: A veces establecen rutas comerciales a tierras lejanas."
    ]
  },
  {
    nombre: "Ogro",
    ca: "5 [14]",
    dg: "4+1 (19 PG)",
    ataque: "1 × garrote (1d10)",
    gac0: "15 [+4]",
    mv: "90’ (30’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "10",
    al: "Caótico",
    px: "125",
    na: "1d6 (2d6)",
    tt: "C + 1.000 mo",
    notas: [
      "Saco: Cuando están fuera de su guarida llevan un saco con 1d6 × 100 mo.",
      "Odio hacia los neandertales: Atacarán a cualquier neandertal que vean."
    ]
  },
  {
    nombre: "Orco",
    ca: "6 [13]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "6 (8 con líder)",
    al: "Caótico",
    px: "10 (líder: 10, cacique: 75)",
    na: "2d4 (1d6 × 10)",
    tt: "D",
    notas: [
      "Odian el sol: -1 a impactar a plena luz del día.",
      "Armas: Suelen usar hachas, garrotes, lanzas o espada. Solo los líderes pueden usar armas mecánicas como ballestas y catapultas.",
      "Cobardes: Temen a las criaturas más grandes o de aspecto más fuerte, aunque sus líderes pueden obligarlos a luchar.",
      "Líder: Están liderados por un orco con 8 puntos de golpe. El líder obtiene +1 a todas sus tiradas de daño. Los líderes han derrotado a otros orcos en combate para conseguir su título.",
      "Cacique orco: Un cacique de 4DG (15 PG) lidera cada tribu de orcos. El cacique obtiene +2 a todas sus tiradas de daño.",
      "Compañeros gigantescos: Por cada 20 orcos, existe la probabilidad de 1 entre 6 de que los acompañe un ogro. Hay una probabilidad de 1 entre 10 de que un troll viva en su guarida.",
      "Tribal: Los orcos de diferentes tribus suelen luchar entre ellos, a menos que sus líderes lo prohíban. Cada tribu tiene su propia guarida y tienen tantas hembras como machos, y dos cachorros por cada dos adultos.",
      "Mercenarios: Los orcos pueden ser contratados como mercenarios en ejércitos caóticos. Se deleitan en la matanza sin sentido y en la destrucción de asentamientos."
    ]
  },
  {
    nombre: "Osgo",
    ca: "5 [14]",
    dg: "3+1 (14 PG)",
    ataque: "1 × arma (2d4 o arma +1)",
    gac0: "16 [+3]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "9",
    al: "Caótico",
    px: "50",
    na: "2d4 (5d4)",
    tt: "B",
    notas: [
      "Sorpresa: Con 1-3 gracias al sigilo."
    ]
  },
  {
    nombre: "Oso cavernario",
    ca: "5 [14]",
    dg: "7 (31 PG)",
    ataque: "2 × zarpa (1d8), 1 × mordisco (2d6)",
    gac0: "13 [+6]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "9",
    al: "Neutral",
    px: "450",
    na: "1d2 (1d2)",
    tt: "V",
    notas: [
      "Abrazo de oso: Si una víctima es golpeada por ambas zarpas en la misma ronda, el oso la abraza y causa 2d8 puntos de daño automático.",
      "Olfato: Vista muy pobre, pero agudo sentido del olfato. Cuando tiene hambre, sigue el rastro de sangre por su olor."
    ]
  },
  {
    nombre: "Oso negro",
    ca: "6 [13]",
    dg: "4 (18 PG)",
    ataque: "2 × zarpa (1d3), 1 × mordisco (1d6)",
    gac0: "16 [+3]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "7",
    al: "Neutral",
    px: "75",
    na: "1d4 (1d4)",
    tt: "U",
    notas: [
      "Abrazo de oso: Si una víctima es golpeada por ambas zarpas en la misma ronda, el oso la abraza y causa 2d8 puntos de daño automático.",
      "Defensivo: Los adultos protegen a sus crías con sus vidas, pero por lo demás solo atacarán si están acorralados.",
      "Atacar campamentos: Pueden atacar campamentos en busca de comida (especialmente pescado y dulces)."
    ]
  },
  {
    nombre: "Oso polar",
    ca: "6 [13]",
    dg: "6 (27 PG)",
    ataque: "2 × zarpa (1d6), 1 × mordisco (1d10)",
    gac0: "14 [+5]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "8",
    al: "Neutral",
    px: "275",
    na: "1 (1d2)",
    tt: "U",
    notas: [
      "Abrazo de oso: Si una víctima es golpeada por ambas zarpas en la misma ronda, el oso la abraza y causa 2d8 puntos de daño automático.",
      "Nadar: Excelentes nadadores.",
      "Correr por la nieve: Sus enormes zarpas les permite correr por la nieve sin hundirse."
    ]
  },
  {
    nombre: "Oso pardo",
    ca: "6 [13]",
    dg: "5 (22 PG)",
    ataque: "2 × zarpa (1d4), 1 × mordisco (1d8)",
    gac0: "15 [+4]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "175",
    na: "1 (1d4)",
    tt: "U",
    notas: [
      "Abrazo de oso: Si una víctima es golpeada por ambas zarpas en la misma ronda, el oso la abraza y causa 2d8 puntos de daño automático."
    ]
  },
  {
    nombre: "Oso lechuza",
    ca: "5 [14]",
    dg: "5 (22 PG)",
    ataque: "2 × zarpa (1d8), 1 × mordisco (1d8)",
    gac0: "15 [+4]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "9",
    al: "Neutral",
    px: "175",
    na: "1d4 (1d4)",
    tt: "C",
    notas: [
      "Abrazo de oso: Si una víctima es golpeada por ambas zarpas en la misma ronda, el oso lechuza la abraza y causa 2d8 puntos de daño automático."
    ]
  },
  {
    nombre: "Pegaso",
    ca: "6 [13]",
    dg: "2+2 (11 PG)",
    ataque: "2 × pezuña (1d6)",
    gac0: "17 [+2]",
    mv: "240’ (80’) / 480’ (160’) volando",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Legal",
    px: "25",
    na: "0 (1d12)",
    tt: "",
    notas: [
      "Odio hacia los hipogrifos: Enemigos naturales.",
      "Montura: Pueden llevar a un jinete de tamaño humano.",
      "Domesticado: Si se capturan cuando son crías, pueden servir a personajes legales."
    ]
  },
  {
    nombre: "Perro del infierno",
    ca: "4 [15]",
    dg: "3 a 7* (13/18/22/27/31 PG)",
    ataque: "1 × mordisco (1d6) o 1 × aliento (1d6 por DG)",
    gac0: "por DG (17 [+2] a 13 [+6])",
    mv: "120’ (40’)",
    ts: "Por DG",
    ml: "9",
    al: "Caótico",
    px: "50/125/300/500/850",
    na: "2d4 (2d4)",
    tt: "C",
    notas: [
      "Aliento de fuego: Probabilidad de 2 entre 6 cada ronda de usar su aliento de fuego. Solo un objetivo. Tirada de salvación contra aliento para reducir el daño a la mitad.",
      "Inmune al fuego: Inmune al fuego no mágico.",
      "Detectar invisible: Probabilidad del 75% por ronda. 60’ de alcance.",
      "Mascotas: A veces se encuentran junto a otras criaturas con afinidad por el fuego."
    ]
  },
  {
    nombre: "Perro intermitente",
    ca: "5 [14]",
    dg: "4* (18 PG)",
    ataque: "1 × mordisco (1d6)",
    gac0: "16 [+3]",
    mv: "120’ (40’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "6",
    al: "Legal",
    px: "125",
    na: "1d6 (1d6)",
    tt: "C",
    notas: [
      "Parpadeo: Durante el combate se teletransporta cerca de un enemigo y ataca, para luego reaparecer a 1d4 × 10’ de distancia. Si tienen la iniciativa, pueden teletransportarse sin que el oponente pueda contraatacar.",
      "Desaparecer: La manada puede huir desapareciendo por completo si están en grave peligro.",
      "Odio hacia bestias distorsionadoras: Siempre las atacan."
    ]
  },
  {
    nombre: "Esturión gigante",
    ca: "0 [19]",
    dg: "10+2* (47 PG)",
    ataque: "1 × mordisco (2d10)",
    gac0: "11 [+8]",
    mv: "180’ (60’)",
    ts: "M10 V11 P12 A13 H14 (5)",
    ml: "9",
    al: "Neutral",
    px: "1.600",
    na: "0 (1)",
    tt: "",
    notas: [
      "Engullir: Con una tirada de ataque de 18 o más. Dentro del vientre del pez, la víctima sufre 2d6 de daño por ronda (hasta que el pez muere); tirada de salvación contra muerte o queda paralizado; puede atacar con armas afiladas con -4 a impactar (el interior del vientre tiene CA 7 [12]); el cadáver es digerido en 6 turnos tras su muerte."
    ]
  },
  {
    nombre: "Lubina gigante",
    ca: "7 [12]",
    dg: "2 (9 PG)",
    ataque: "1 × mordisco (1d6)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Neutral",
    px: "20",
    na: "0 (2d4)",
    tt: "",
    notas: [
      "Este pez solo ataca cuando ve una presa del tamaño de un mediano o más pequeño."
    ]
  },
  {
    nombre: "Pez de roca gigante",
    ca: "7 [12]",
    dg: "5+5* (27 PG)",
    ataque: "4 × espina (1d4 + veneno)",
    gac0: "14 [+5]",
    mv: "180’ (60’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "8",
    al: "Neutral",
    px: "400",
    na: "0 (2d4)",
    tt: "",
    notas: [
      "Camuflaje: 70% de posibilidades de ser confundido con una roca o coral.",
      "Roca: Si se confunde con una roca y se coge, las 4 espinas impactan automáticamente.",
      "Veneno: Causa la muerte (tirada de salvación contra veneno)."
    ]
  },
  {
    nombre: "Piraña gigante",
    ca: "6 [13]",
    dg: "3+3 (16 PG)",
    ataque: "1 × mordisco (1d8)",
    gac0: "16 [+3]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "7",
    al: "Neutral",
    px: "50",
    na: "0 (2d4)",
    tt: "",
    notas: [
      "Rodear a su presa: Un mismo objetivo puede ser atacado por hasta 8 pirañas gigantes.",
      "Moral: No chequea moral si hay sangre en el agua."
    ]
  },
  {
    nombre: "Siluro gigante",
    ca: "4 [15]",
    dg: "8+3 (39 PG)",
    ataque: "1 × mordisco (2d8), 4 × antena (1d4)",
    gac0: "12 [+7]",
    mv: "90’ (30’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "8",
    al: "Neutral",
    px: "650",
    na: "0 (1d2)",
    tt: "",
    notas: []
  },
  {
    nombre: "Pirata",
    ca: "7 [12] o 5",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Caótico",
    px: "10",
    na: "0 (ver abajo)",
    tt: "A",
    notas: [
      "Barcos y tripulación: Depende de dónde se encuentren. Ríos o lagos: 1d8 barcos fluviales (con 1d2 × 10 piratas cada uno); aguas costeras: 1d6 galeras pequeñas (con 1d3+1 × 10 piratas cada una); cualquiera: 1d4 drakkars (con 1d3+2 × 10 piratas cada uno); océano: 1d3 barcos de guerra pequeños (con 1d5+3 × 10 piratas cada uno).",
      "Equipo: El 50% portan: armadura de cuero, espada; el 35%: armadura de cuero, espada, ballesta; el 15%: cota de malla, espada.",
      "Líderes: Por cada 30 piratas hay un guerrero de nivel 4. Por cada 50 piratas, y por cada barco, hay un guerrero de nivel 5. Por cada 100 piratas, y por cada flota, hay un guerrero de nivel 8.",
      "Comandante de la flota: Las flotas de 300 o más piratas están lideradas por un señor de los piratas (guerrero de nivel 11). 75% de probabilidades de un mago (nivel 1d2+8).",
      "Traicioneros: Atacarán a otros piratas si pueden beneficiarse de ello.",
      "Prisioneros: 25% de probabilidad de que lleven 1d3 prisioneros.",
      "Tesoro: Dividido entre las embarcaciones. También pueden haberlo enterrado y marcado en un mapa.",
      "Refugios: Ciudades costeras fortificadas y sin ley que pueden servir de refugio para bucaneros y piratas."
    ]
  },
  {
    nombre: "Pixie",
    ca: "3 [16]",
    dg: "1* (4 PG)",
    ataque: "1 × daga (1d4)",
    gac0: "19 [0]",
    mv: "90’ (30’) / 180’ (60’) volando",
    ts: "M12 V13 P13 A15 H15 (E1)",
    ml: "7",
    al: "Neutral",
    px: "13",
    na: "2d4 (1d4 × 10)",
    tt: "R + S",
    notas: [
      "Invisible: Invisibles por naturaleza, pero pueden elegir revelarse a otros. Pueden permanecer invisibles al atacar: no pueden ser atacados durante la primera ronda; en las siguientes rondas, pueden ser atacados con -2 a impactar (localizables por pequeñas sombras y movimientos en el aire).",
      "Sorpresa: Siempre sorprenden si son invisibles.",
      "Vuelo limitado: Sus pequeñas alas solo les permiten 3 turnos de vuelo. Después debe descansar 1 turno."
    ]
  },
  {
    nombre: "Pteranodon",
    ca: "6 [13]",
    dg: "5 (22 PG)",
    ataque: "1 × mordisco (1d12)",
    gac0: "15 [+4]",
    mv: "240’ (80’) volando",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "8",
    al: "Neutral",
    px: "175",
    na: "0 (1d4)",
    tt: "V",
    notas: []
  },
  {
    nombre: "Pterodáctilo",
    ca: "7 [12]",
    dg: "1 (4 PG)",
    ataque: "1 × mordisco (1d3)",
    gac0: "19 [0]",
    mv: "180’ (60’) volando",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "10",
    na: "0 (2d4)",
    tt: "",
    notas: []
  },
  {
    nombre: "Pulpo gigante",
    ca: "7 [12]",
    dg: "8 (36 PG)",
    ataque: "8 × tentáculo (1d3 + estrangulamiento), 1 × mordisco (1d6)",
    gac0: "12 [+7]",
    mv: "90’ (30’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "7",
    al: "Neutral",
    px: "650",
    na: "0 (1d2)",
    tt: "",
    notas: [
      "Estrangulamiento: Los tentáculos agarran y estrangulan si logran impactar. Cada tentáculo que estrangule hace 1d3 de daño automático por ronda, más -1 a los ataques.",
      "Cortar tentáculos: Requiere un ataque con un arma cortante que haga 6 o más puntos de daño.",
      "Nube de tinta: Al escapar, emite una nube de tinta negra (80’ de diámetro) mientras sale disparado al triple de su velocidad normal."
    ]
  },
  {
    nombre: "Quimera",
    ca: "4 [15]",
    dg: "9** (40 PG)",
    ataque: "2 × zarpa (1d3), cabra: 1 × cuerno (2d4), león: 1 × mordisco (2d4), dragón: 1 × mordisco (3d4) o 1 × aliento (3d6)",
    gac0: "12 [+7]",
    mv: "120’ (40’) / 180’ (60’) volando",
    ts: "M8 V9 P10 A10 H12 (9)",
    ml: "9",
    al: "Caótico",
    px: "2.300",
    na: "1d2 (1d4)",
    tt: "F",
    notas: [
      "Patrón de ataque: Cabeza de dragón: 50% de probabilidades de ataque de aliento, de lo contrario muerde.",
      "Aliento: Cono de fuego: 10’ de ancho al final, 50’ de largo. Puede usarlo hasta tres veces al día."
    ]
  },
  {
    nombre: "Rata común",
    ca: "9 [10]",
    dg: "1 PG",
    ataque: "1 × mordisco por enjambre (1d6 + enfermedad)",
    gac0: "19 [0]",
    mv: "60’ (20’) / 30’ (10’) nadando",
    ts: "M14 V15 P16 A17 H18 (HC)",
    ml: "5",
    al: "Neutral",
    px: "5",
    na: "5d10 (2d10)",
    tt: "L",
    notas: [
      "Enfermedad: Su mordisco tiene una probabilidad de 1 entre 20 de infectar a su objetivo (tirada de salvación contra veneno). La enfermedad tiene una probabilidad de 1 entre 4 de ser mortal, causando la muerte en 1d6 días. De lo contrario, la víctima cae enferma y postrada en cama durante un mes.",
      "Miedo al fuego: Siempre huyen del fuego, a menos que su invocador las obligue a luchar.",
      "Atacar en el agua: Pueden atacar sin penalización al ser excelentes nadadores.",
      "Enjambre: Cada 5-10 ratas atacan juntas en grupo. Cada enjambre hace una única tirada de ataque contra una criatura.",
      "Engullir: La criatura atacada debe hacer una tirada de salvación contra muerte o cae al suelo, incapaz de atacar hasta que vuelva a levantarse."
    ]
  },
  {
    nombre: "Rata gigante",
    ca: "7 [12]",
    dg: "½ (2 PG)",
    ataque: "1 × mordisco (1d3 + enfermedad)",
    gac0: "19 [0]",
    mv: "120’ (40’) / 60’ (20’) nadar",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Neutral",
    px: "5",
    na: "3d6 (3d10)",
    tt: "C",
    notas: [
      "Enfermedad: Su mordisco tiene una probabilidad de 1 entre 20 de infectar a su objetivo (tirada de salvación contra veneno). La enfermedad tiene una probabilidad de 1 entre 4 de ser mortal, causando la muerte en 1d6 días. De lo contrario, la víctima cae enferma y postrada en cama durante un mes.",
      "Miedo al fuego: Siempre huyen del fuego, a menos que su invocador las obligue a luchar.",
      "Atacar en el agua: Pueden atacar sin penalización al ser excelentes nadadores."
    ]
  },

  // ============================================================
  // PARTE 5 - Rhagodessa hasta Zombi (FINAL)
  // ============================================================
  {
    nombre: "Rhagodessa",
    ca: "5 [14]",
    dg: "4+2 (20 PG)",
    ataque: "1 × ventosa (agarre), 1 × mordisco (2d8)",
    gac0: "15 [+4]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "9",
    al: "Neutral",
    px: "125",
    na: "1d4 (1d6)",
    tt: "U",
    notas: [
      "Ventosas: Sus patas delanteras cuentan con unas ventosas para agarrar a su presa.",
      "Agarre: Cuando es impactada por una ventosa, la víctima queda atrapada y será mordida automáticamente en la siguiente ronda.",
      "Reptar: Puede trepar por las paredes."
    ]
  },
  {
    nombre: "Rinoceronte común",
    ca: "5 [14]",
    dg: "6 (27 PG)",
    ataque: "1 × cuerno (2d4) o 1 × arrollar (2d8)",
    gac0: "14 [+5]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "6",
    al: "Neutral",
    px: "275",
    na: "0 (1d12)",
    tt: "",
    notas: [
      "Carga: Si se les molesta o se ven amenazados, cargarán en una dirección aleatoria. Requiere un movimiento sin obstáculos de al menos 20 yardas. Hace un ataque con su cuerno a todos en su camino: inflige el doble de daño.",
      "Arrollar: Con una probabilidad de éxito de 3 entre 4 cada ronda. +4 a impactar contra criaturas de tamaño humano o más pequeñas."
    ]
  },
  {
    nombre: "Rinoceronte lanudo",
    ca: "4 [15]",
    dg: "8 (36 PG)",
    ataque: "1 × cuerno (2d6) o 1 × arrollar (2d12)",
    gac0: "12 [+7]",
    mv: "120’ (40’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "6",
    al: "Neutral",
    px: "650",
    na: "0 (1d8)",
    tt: "",
    notas: [
      "Carga: Si se les molesta o se ven amenazados, cargarán en una dirección aleatoria. Requiere un movimiento sin obstáculos de al menos 20 yardas. Hace un ataque con su cuerno a todos en su camino: inflige el doble de daño.",
      "Arrollar: Con una probabilidad de éxito de 3 entre 4 cada ronda. +4 a impactar contra criaturas de tamaño humano o más pequeñas."
    ]
  },
  {
    nombre: "Roc pequeño",
    ca: "4 [15]",
    dg: "6 (27 PG)",
    ataque: "2 × garra (1d4+1), 1 × mordisco (2d6)",
    gac0: "14 [+5]",
    mv: "60’ (20’) / 480’ (160’) volando",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "8 (12 en guarida)",
    al: "Legal",
    px: "275",
    na: "0 (1d12)",
    tt: "I",
    notas: [
      "Reacción a alineamiento: -1 a las tiradas de reacción contra personajes neutrales; -2 contra personajes caóticos.",
      "Caída en picado: Pueden caer en picado sobre víctimas visibles desde arriba. Si la víctima es sorprendida, el ataque del roc inflige el doble de daño. Con una tirada de ataque de 18 o más, el roc puede llevarse a su víctima (si es del tamaño apropiado).",
      "Huevos: 1d6 huevos o polluelos en el 50% de los nidos.",
      "Adiestrable: Pueden amaestrarse si se capturan cuando son polluelos."
    ]
  },
  {
    nombre: "Roc enorme",
    ca: "2 [17]",
    dg: "12 (54 PG)",
    ataque: "2 × garra (1d8), 1 × mordisco (2d10)",
    gac0: "10 [+9]",
    mv: "60’ (20’) / 480’ (160’) volando",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "9 (12 en guarida)",
    al: "Legal",
    px: "1.100",
    na: "0 (1d8)",
    tt: "I",
    notas: [
      "Reacción a alineamiento: -1 a las tiradas de reacción contra personajes neutrales; -2 contra personajes caóticos.",
      "Caída en picado: Pueden caer en picado sobre víctimas visibles desde arriba. Si la víctima es sorprendida, el ataque del roc inflige el doble de daño. Con una tirada de ataque de 18 o más, el roc puede llevarse a su víctima (si es del tamaño apropiado).",
      "Huevos: 1d6 huevos o polluelos en el 50% de los nidos.",
      "Adiestrable: Pueden amaestrarse si se capturan cuando son polluelos."
    ]
  },
  {
    nombre: "Roc gigante",
    ca: "0 [19]",
    dg: "36 (162 PG)",
    ataque: "2 × garra (3d6), 1 × mordisco (8d6)",
    gac0: "5 [+14]",
    mv: "60’ (20’) / 480’ (160’) volando",
    ts: "M2 V3 P4 A3 H6 (18)",
    ml: "10 (12 en guarida)",
    al: "Legal",
    px: "6.250",
    na: "0 (1)",
    tt: "I",
    notas: [
      "Reacción a alineamiento: -1 a las tiradas de reacción contra personajes neutrales; -2 contra personajes caóticos.",
      "Caída en picado: Pueden caer en picado sobre víctimas visibles desde arriba. Si la víctima es sorprendida, el ataque del roc inflige el doble de daño. Con una tirada de ataque de 18 o más, el roc puede llevarse a su víctima (si es del tamaño apropiado).",
      "Huevos: 1d6 huevos o polluelos en el 50% de los nidos.",
      "Adiestrable: Pueden amaestrarse si se capturan cuando son polluelos."
    ]
  },
  {
    nombre: "Salamandra de fuego",
    ca: "2 [17]",
    dg: "8* (36 PG)",
    ataque: "2 × garra (1d4), 1 × mordisco (1d8), 1 × aura de calor (1d8)",
    gac0: "12 [+7]",
    mv: "120’ (40’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "8",
    al: "Neutral",
    px: "1.200",
    na: "1d4+1 (2d4)",
    tt: "F",
    notas: [
      "Aura de calor: Todas las criaturas a 20’ sufren 1d8 de daño por ronda.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarle.",
      "Inmune al fuego: No sufre daño por el fuego.",
      "Odio hacia las salamandras de hielo: Atacan a cualquier salamandra de hielo cercana."
    ]
  },
  {
    nombre: "Salamandra de hielo",
    ca: "3 [16]",
    dg: "12* (54 PG)",
    ataque: "4 × garra (1d6), 1 × mordisco (2d6), 1 × aura de frío (1d8)",
    gac0: "10 [+9]",
    mv: "120’ (40’)",
    ts: "M6 V7 P8 A8 H10 (12)",
    ml: "9",
    al: "Caótico",
    px: "1.900",
    na: "1d3 (1d3)",
    tt: "E",
    notas: [
      "Aura de frío: Todas las criaturas a 20’ sufren 1d8 de daño por ronda.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarle.",
      "Inmune al frío: No sufre daño por los ataques de frío.",
      "Odio hacia las salamandras de fuego: Atacan a cualquier salamandra de fuego cercana."
    ]
  },
  {
    nombre: "Sanguijuela gigante",
    ca: "7 [12]",
    dg: "6 (27 PG)",
    ataque: "1 × mordisco (1d6 + drenar sangre)",
    gac0: "14 [+5]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "10",
    al: "Neutral",
    px: "275",
    na: "0 (1d4)",
    tt: "",
    notas: [
      "Drenar sangre: Se adhiere a su víctima si logra impactarle, causando 1d6 de daño automático cada ronda.",
      "Quitar sanguijuela: La sanguijuela debe morir.",
      "Si la víctima muere: La sanguijuela se separa y busca un lugar oculto para digerir."
    ]
  },
  {
    nombre: "Sapo gigante",
    ca: "7 [12]",
    dg: "2+2 (1 PG)",
    ataque: "1 × mordisco (1d4+1)",
    gac0: "17 [+2]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "6",
    al: "Neutral",
    px: "25",
    na: "1d4 (1d4)",
    tt: "",
    notas: [
      "Sorpresa: Con un resultado de 1-3 en bosques o mazmorras oscuras, debido a su capacidad de cambiar de color para camuflarse.",
      "Lengua pegajosa: Hasta 15’ de alcance. Si impacta con éxito, la presa (hasta el tamaño de un enano) es arrastrada a su boca y mordida.",
      "Engullir: Si obtiene 20 en su tirada de ataque, puede tragarse a una víctima pequeña. Dentro del vientre del sapo: sufre 1d6 de daño por ronda (hasta que el sapo muere); puede atacar con un arma afilada con -4 a impactar; cuerpo digerido en 6 turnos tras su muerte."
    ]
  },
  {
    nombre: "Cascabel gigante",
    ca: "5 [14]",
    dg: "4* (18 PG)",
    ataque: "2 × mordisco (1d4 + veneno)",
    gac0: "16 [+3]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "125",
    na: "1d4 (1d4)",
    tt: "U",
    notas: [
      "Cascabel: Lo agita para advertir a las criaturas que no desea atacar.",
      "Veneno: Causa la muerte en 1d6 turnos (tirada de salvación contra veneno).",
      "Velocidad: Ataca dos veces por ronda. El segundo ataque es siempre al final de la ronda."
    ]
  },
  {
    nombre: "Cobra venenosa",
    ca: "7 [12]",
    dg: "1* (4 PG)",
    ataque: "1 × escupitajo (ceguera) o 1 × mordisco (1d3 + veneno)",
    gac0: "19 [0]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "13",
    na: "1d6 (1d6)",
    tt: "",
    notas: [
      "Escupitajo cegador: Alcance: 6’. Su impacto causa ceguera permanente (tirada de salvación contra veneno).",
      "Veneno: Causa la muerte en 1d10 turnos (tirada de salvación contra veneno)."
    ]
  },
  {
    nombre: "Pitón de roca",
    ca: "6 [13]",
    dg: "5* (22 PG)",
    ataque: "1 × mordisco (1d4 + estrangulamiento)",
    gac0: "15 [+4]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "8",
    al: "Neutral",
    px: "300",
    na: "1d3 (1d3)",
    tt: "U",
    notas: [
      "Estrangulamiento: Si su ataque de mordisco es exitoso, la pitón se envuelve alrededor de su víctima y comienza a estrangularla, infligiendo 2d4 puntos de daño automáticamente y en cada ronda."
    ]
  },
  {
    nombre: "Serpiente marina",
    ca: "6 [13]",
    dg: "3* (13 PG)",
    ataque: "1 × mordisco (1 PG + veneno)",
    gac0: "17 [+2]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "7",
    al: "Neutral",
    px: "50",
    na: "1d8 (1d8)",
    tt: "",
    notas: [
      "Mordedura de pinchazo: 50% de probabilidades de pasar desapercibida.",
      "Veneno: Actúa lentamente: los efectos se sienten tras 1d4+2 turnos. Tirada de salvación contra veneno o muere 1 turno después. El hechizo neutralizar veneno tiene un 25% de probabilidades de no funcionar llegados a este punto.",
      "Especímenes más grandes: Pueden encontrarse serpientes marinas de hasta 3 DG. Por cada 3 DG, aumenta su longitud en 6’."
    ]
  },
  {
    nombre: "Víbora",
    ca: "6 [13]",
    dg: "2* (9 PG)",
    ataque: "1 × mordisco (1d4 + veneno)",
    gac0: "18 [+1]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "25",
    na: "1d8 (1d8)",
    tt: "",
    notas: [
      "Infravisión: 60’. Los orificios en su cabeza le permiten sentir el calor.",
      "Iniciativa: Siempre gana la iniciativa gracias a sus sentidos agudos.",
      "Veneno: Causa la muerte (tirada de salvación contra veneno)."
    ]
  },
  {
    nombre: "Sierpe marina (menor)",
    ca: "5 [14]",
    dg: "6 (27 PG)",
    ataque: "1 × mordisco (2d6) o 1 × constreñir (1d10 puntos de daño al casco)",
    gac0: "14 [+5]",
    mv: "150’ (50’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "8",
    al: "Neutral",
    px: "275",
    na: "0 (2d6)",
    tt: "",
    notas: [
      "Arremetida: Puede salir hasta 20’ fuera del agua para usar su mordisco.",
      "Oprimir: Se enreda alrededor de un barco y lo aplasta."
    ]
  },
  {
    nombre: "Simio blanco",
    ca: "6 [13]",
    dg: "4 (18 PG)",
    ataque: "2 × garra (1d4) o 1 × roca lanzada (1d6)",
    gac0: "16 [+3]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "7",
    al: "Neutral",
    px: "75",
    na: "1d6 (2d4)",
    tt: "",
    notas: [
      "Territorial: Defiende su guarida mediante la intimidación e incluso violencia, pero solo si se ignora la intimidación."
    ]
  },
  {
    nombre: "Sombra",
    ca: "7 [12]",
    dg: "2+2* (11 PG)",
    ataque: "1 × toque (1d4 + drenar fuerza)",
    gac0: "17 [+2]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "12",
    al: "Caótico",
    px: "35",
    na: "1d8 (1d12)",
    tt: "F",
    notas: [
      "Sorpresa: Con un resultado de 1-5.",
      "Drenar fuerza: Sus víctimas pierden 1 FUE por impacto. Se recupera tras 8 turnos. Si la FUE se ve reducida a 0, la víctima se convierte en una sombra.",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarle.",
      "Inmunidad: Los hechizos dormir y encantar no le afectan."
    ]
  },
  {
    nombre: "Termita de agua dulce",
    ca: "6 [13]",
    dg: "2+1 (10 PG)",
    ataque: "1 × mordisco (1d4) o 1 × chorro (aturdir)",
    gac0: "17 [+2]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "8",
    al: "Neutral",
    px: "25",
    na: "0 (1d3)",
    tt: "",
    notas: [
      "Chorro irritante: Sobre el agua; máximo una vez por turno. Pulveriza a un objetivo; tirada de salvación contra veneno o queda aturdido durante 1 turno.",
      "Nube de tinta: Bajo el agua; una vez al día. Al escapar, emite una nube de tinta negra que confunde a sus atacantes.",
      "Comebarcos: Se aferran al fondo de un barco. Cada termita inflige 1d3 puntos de daño al casco y luego se suelta.",
      "Notar los daños de un barco: 50% de probabilidad por cada ronda que se detecten fugas."
    ]
  },
  {
    nombre: "Termita de agua salada",
    ca: "5 [14]",
    dg: "4 (18 PG)",
    ataque: "1 × mordisco (1d6) o 1 × chorro (aturdir)",
    gac0: "16 [+3]",
    mv: "180’ (60’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "11",
    al: "Neutral",
    px: "75",
    na: "0 (1d6+1)",
    tt: "",
    notas: [
      "Chorro irritante: Sobre el agua; máximo una vez por turno. Pulveriza a un objetivo; tirada de salvación contra veneno o queda aturdido durante 1 turno.",
      "Nube de tinta: Bajo el agua; una vez al día. Al escapar, emite una nube de tinta negra que confunde a sus atacantes.",
      "Comebarcos: Se aferran al fondo de un barco. Cada termita inflige 1d3 puntos de daño al casco y luego se suelta.",
      "Notar los daños de un barco: 50% de probabilidad por cada ronda que se detecten fugas."
    ]
  },
  {
    nombre: "Termita de pantano",
    ca: "4 [15]",
    dg: "1+1 (5 PG)",
    ataque: "1 × mordisco (1d3) o 1 × chorro (aturdir)",
    gac0: "18 [+1]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "10",
    al: "Neutral",
    px: "15",
    na: "0 (1d4)",
    tt: "",
    notas: [
      "Chorro irritante: Sobre el agua; máximo una vez por turno. Pulveriza a un objetivo; tirada de salvación contra veneno o queda aturdido durante 1 turno.",
      "Nube de tinta: Bajo el agua; una vez al día. Al escapar, emite una nube de tinta negra que confunde a sus atacantes.",
      "Comebarcos: Se aferran al fondo de un barco. Cada termita inflige 1d3 puntos de daño al casco y luego se suelta.",
      "Notar los daños de un barco: 50% de probabilidad por cada ronda que se detecten fugas."
    ]
  },
  {
    nombre: "Throghrin",
    ca: "6 [13]",
    dg: "3** (13 PG)",
    ataque: "2 × garra (1d3 + parálisis) o 1 × arma (1d6 o arma)",
    gac0: "17 [+2]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "10",
    al: "Caótico",
    px: "65",
    na: "1d6 (1d10)",
    tt: "C",
    notas: [
      "Parálisis: Un ataque con éxito causa parálisis durante 2d4 turnos (tirada de salvación contra parálisis). Los elfos y las criaturas más grandes que un ogro no se ven afectados. Tras paralizar a su objetivo, el throghrin atacará a otro.",
      "Regeneración: Mientras esté vivo, un throghrin herido recupera 1 punto de golpe al inicio de cada ronda."
    ]
  },
  {
    nombre: "Gran tiburón blanco",
    ca: "4 [15]",
    dg: "8 (36 PG)",
    ataque: "1 × mordisco (2d10)",
    gac0: "12 [+7]",
    mv: "180’ (60’)",
    ts: "M10 V11 P12 A13 H14 (4)",
    ml: "7",
    al: "Neutral",
    px: "650",
    na: "0 (1d4)",
    tt: "",
    notas: [
      "Sangre en el agua: Su olfato puede detectar sangre en el agua a 300’.",
      "Frenesí: Activado por el olor de la sangre: siempre ataca y no realiza chequeos de moral."
    ]
  },
  {
    nombre: "Tiburón mako",
    ca: "4 [15]",
    dg: "4 (18 PG)",
    ataque: "1 × mordisco (2d6)",
    gac0: "16 [+3]",
    mv: "180’ (60’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "7",
    al: "Neutral",
    px: "75",
    na: "0 (2d6)",
    tt: "",
    notas: [
      "Sangre en el agua: Su olfato puede detectar sangre en el agua a 300’.",
      "Frenesí: Activado por el olor de la sangre: siempre ataca y no realiza chequeos de moral.",
      "Impredecible: Puede ignorar a otras criaturas, solo para atacar momentos después."
    ]
  },
  {
    nombre: "Tiburón toro",
    ca: "4 [15]",
    dg: "2 (9 PG)",
    ataque: "1 × mordisco (2d4) o 1 × embestida (aturdir)",
    gac0: "18 [+1]",
    mv: "180’ (60’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "7",
    al: "Neutral",
    px: "20",
    na: "0 (3d6)",
    tt: "",
    notas: [
      "Sangre en el agua: Su olfato puede detectar sangre en el agua a 300’.",
      "Frenesí: Activado por el olor de la sangre: siempre ataca y no realiza chequeos de moral.",
      "Embestida: Aturde durante 3 rondas (tirada de salvación contra parálisis)."
    ]
  },
  {
    nombre: "Titanoterio",
    ca: "5 [14]",
    dg: "12 (54 PG)",
    ataque: "1 × embestida (2d6) o 1 × arrollar (3d8)",
    gac0: "10 [+9]",
    mv: "120’ (40’)",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "7",
    al: "Neutral",
    px: "1.100",
    na: "0 (1d6)",
    tt: "",
    notas: [
      "Pastores pacíficos: No atacan si se les deja solos.",
      "Arrollar: Con una probabilidad de éxito de 3 entre 4 cada ronda. +4 a impactar contra criaturas de tamaño humano o más pequeñas."
    ]
  },
  {
    nombre: "Tortuga dragón",
    ca: "-2 [21]",
    dg: "30* (135 PG)",
    ataque: "2 × garra (1d8), 1 × mordisco (1d6 × 10) o aliento",
    gac0: "5 [+14]",
    mv: "30’ (10’) / 90’ (30’) nadar",
    ts: "M4 V5 P6 A5 H8 (15)",
    ml: "10",
    al: "Caótico",
    px: "9.000",
    na: "0 (1)",
    tt: "MG",
    notas: [
      "Aliento: Nube de vapor de 90’ de largo y 30’ de ancho. Puede usarlo hasta tres veces al día. Todos los que se ven afectados dentro del área del aliento sufren daño igual a los puntos de golpe actuales de la tortuga dragón; tirada de salvación contra aliento para reducir el daño a la mitad.",
      "Isla a la deriva: Cuando flota en la superficie puede llegar a confundirse con una pequeña isla.",
      "Destructor de barcos: Puede atacar a los barcos para comerse a la tripulación.",
      "Tesoro: Acumula el tesoro de barcos hundidos."
    ]
  },
  {
    nombre: "Treant",
    ca: "2 [17]",
    dg: "8 (36 PG)",
    ataque: "2 × puño (2d6)",
    gac0: "12 [+7]",
    mv: "60’ (20’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "9",
    al: "Legal",
    px: "650",
    na: "0 (1d8)",
    tt: "C",
    notas: [
      "Desconfían del fuego: Y de aquellos que lo portan.",
      "Sorpresa: Con 1-3 se les confunde con árboles. El encuentro ocurre a 30 yardas o menos.",
      "Animar árboles: Cada individuo puede animar 2 árboles (a 60’; puede cambiar el árbol a voluntad). Estos luchan como si fuesen treants con un movimiento de 30’ (10’)."
    ]
  },
  {
    nombre: "Triceratops",
    ca: "2 [17]",
    dg: "11 (49 PG)",
    ataque: "1 × cuernos (3d6) o 1 × arrollar (3d6)",
    gac0: "11 [+8]",
    mv: "90’ (30’)",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "8",
    al: "Neutral",
    px: "1.100",
    na: "0 (1d4)",
    tt: "",
    notas: [
      "Agresivo: Atacan a cualquier criatura cercana.",
      "Carga: Durante la primera ronda del combate, si no está cuerpo a cuerpo. Requiere un movimiento sin obstáculos de al menos 20 yardas. Los cuernos infligen el doble de daño.",
      "Arrollar: Con una probabilidad de éxito de 3 entre 4 cada ronda. +4 a impactar contra criaturas de tamaño humano o más pequeñas."
    ]
  },
  {
    nombre: "Tritón",
    ca: "6 [13]",
    dg: "1 (4 PG)",
    ataque: "1 × arma (1d6 o arma)",
    gac0: "19 [0]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "8",
    al: "Neutral",
    px: "10 (líder: 20/75)",
    na: "0 (1d20)",
    tt: "A",
    notas: [
      "Armas: Lanzas, tridentes o dagas.",
      "Líderes: Hay un líder de 2 DG por cada 10 tritones en un grupo. Hay un líder de 4 DG por cada 50 tritones en un grupo (TS: M10 V11 P12 A13 H14 (4)).",
      "Aldeas submarinas: Donde habitan 1d3 × 100 tritones.",
      "Guardianes: Usan criaturas o monstruos marinos domesticados para vigilar sus hogares."
    ]
  },
  {
    nombre: "Troglodita",
    ca: "5 [14]",
    dg: "2* (9 PG)",
    ataque: "2 × garra (1d4), 1 × mordisco (1d4)",
    gac0: "18 [+1]",
    mv: "120’ (40’)",
    ts: "M12 V13 P14 A15 H16 (2)",
    ml: "9",
    al: "Caótico",
    px: "25",
    na: "1d8 (5d8)",
    tt: "A",
    notas: [
      "Agresivos: Intentan matar a cualquier criatura que encuentren.",
      "Sorpresa: Con un resultado de 1-4 debido a su capacidad de cambiar de color para camuflarse. Acechan por paredes de roca a la espera de sus víctimas.",
      "Hedor nauseabundo: El aceite de su piel tiene un olor que enferma a humanos y semihumanos; tirada de salvación contra veneno o -2 a impactar en combate cuerpo a cuerpo contra un troglodita."
    ]
  },
  {
    nombre: "Troll",
    ca: "4 [15]",
    dg: "6+3* (30 PG)",
    ataque: "2 × garra (1d6), 1 × mordisco (1d10)",
    gac0: "13 [+6]",
    mv: "120’ (40’)",
    ts: "M10 V11 P12 A13 H14 (6)",
    ml: "10 (8 frente al fuego)",
    al: "Caótico",
    px: "650",
    na: "1d8 (1d8)",
    tt: "D",
    notas: [
      "Regeneración: 3 rondas después de haber sido dañado comienza a recuperar 3PG por ronda. Los miembros cercenados se vuelven a unir al cuerpo.",
      "Resucitar: Si muere (0 PG), su cuerpo se regenerará y volverá a luchar en 2d6 rondas.",
      "Fuego y ácido: No puede regenerar daño de estas fuentes. Es la única manera de matar permanentemente a un troll.",
      "Miedo al fuego: Moral 8 al ser atacado con fuego o ácido."
    ]
  },
  {
    nombre: "Tumulario",
    ca: "5 [14]",
    dg: "3* (13 PG)",
    ataque: "1 × toque (drenar energía)",
    gac0: "17 [+2]",
    mv: "90’ (30’)",
    ts: "M12 V13 P14 A15 H16 (3)",
    ml: "12",
    al: "Caótico",
    px: "50",
    na: "1d6 (1d8)",
    tt: "B",
    notas: [
      "No muerto: No emite ningún ruido hasta que ataca. Inmune a efectos que afectan a criaturas vivas (como el veneno). Inmune a hechizos que afecten la mente o que permitan leer la mente (como encantar, dormir o retener).",
      "Inmune a armas normales: Solo las armas de plata o mágicas pueden dañarle.",
      "Drenar energía: Un objetivo golpeado con éxito pierde permanentemente un nivel de experiencia (o Dado de Golpe). Esto conlleva la pérdida de un Dado de Golpe en puntos de golpe, así como cualquier beneficio que otorgase el nivel (hechizos, salvaciones, etc.). Los PX del personaje se reducen a la mitad entre el anterior nivel y el nuevo. Una persona drenada de todos sus niveles se convierte en un tumulario en 1d4 días, bajo el control del tumulario que la mató."
    ]
  },
  {
    nombre: "Tyrannosaurus rex",
    ca: "3 [16]",
    dg: "20 (90 PG)",
    ataque: "1 × mordisco (6d6)",
    gac0: "6 [+13]",
    mv: "120’ (40’)",
    ts: "M6 V7 P8 A8 H10 (10)",
    ml: "11",
    al: "Neutral",
    px: "2.000",
    na: "0 (1)",
    tt: "V × 3",
    notas: [
      "Presas grandes: Suele atacar primero a la presa más grande."
    ]
  },
  {
    nombre: "Unicornio",
    ca: "2 [17]",
    dg: "4* (18 PG)",
    ataque: "2 × pezuña (1d8), 1 × cuerno (1d8)",
    gac0: "16 [+3]",
    mv: "240’ (80’)",
    ts: "M8 V9 P10 A10 H12 (8)",
    ml: "7",
    al: "Legal",
    px: "125",
    na: "1d6 (1d8)",
    tt: "",
    notas: [
      "Empatía con las doncellas: Solo una doncella con un corazón puro puede comunicarse y montar a lomos de un unicornio.",
      "Teletransporte: Una vez al día, hasta 360’ (incluyendo al jinete)."
    ]
  },
  {
    nombre: "Vampiro",
    ca: "2 [17]",
    dg: "7 a 9* (31/36/40 PG)",
    ataque: "1 × toque (1d10 + drenar energía) o 1 × mirada (embrujo)",
    gac0: "13 [+6]/12 [+7]/12 [+7]",
    mv: "120’ (40’)",
    ts: "M8 V9 P10 A10 H12 (7 a 9)",
    ml: "11",
    al: "Caótico",
    px: "1.250/1.750/2.300",
    na: "1d4 (1d6)",
    tt: "F",
    notas: [
      "No muerto: No emite ningún ruido hasta que ataca. Inmune a efectos que afectan a criaturas vivas (como el veneno). Inmune a hechizos que afecten la mente o que permitan leer la mente (como encantar, dormir o retener).",
      "Inmune a daño normal: Solo los ataques mágicos pueden dañarle.",
      "Drenar energía: Un objetivo que haya sido tocado con éxito pierde permanentemente dos niveles de experiencia (o Dados de Golpe). Esto conlleva la perdida de dos Dados de Golpe y su valor en puntos de golpe, así como cualquier beneficio que otorgasen los niveles perdidos (hechizos, salvaciones, etc.). Los PX del personaje se reducen hasta la cantidad mínima del nuevo nivel. Una persona que haya perdido todos sus niveles se convierte en un vampiro tres días después.",
      "Mirada hechizante: La víctima debe hacer una tirada de salvación contra hechizos o cae en su embrujo: se mueve hacia el vampiro (forcejeando contra quienes intentan impedirlo); defiende al vampiro; obedece cualquiera de sus órdenes (si las entiende); no puede lanzar hechizos o usar objetos mágicos; no puede dañar al vampiro. Matar al vampiro rompe el embrujo.",
      "Regeneración: Mientras esté vivo, un vampiro herido recupera 3 puntos de golpe al inicio de cada ronda.",
      "Con 0 PG: Se transforma en su forma gaseosa y huye a su ataúd.",
      "Cambiaformas: A voluntad; necesita una ronda: a) Humanoide: Forma estándar. b) Huargo: Atq 1 × mordisco (2d4), MV 150’ (50’). CA, DG, moral y salvaciones como un vampiro. c) Murciélago gigante: Atq 1 × mordisco (1d4), MV 30’ (10’) / 180’ (60’) volando. CA, DG, moral y salvaciones como un vampiro. d) Forma gaseosa: MV 180’ (60’) volando. Inmune a todas las armas. No puede atacar.",
      "Invocar bestias: Solo en forma humana. Criaturas de los alrededores: 1d10 × 10 ratas, 5d4 ratas gigantes, 1d10 × 10 murciélagos, 3d6 murciélagos gigantes, 3d6 lobos, o 2d4 huargos.",
      "Ataúd: Debe descansar en un ataúd durante el día o pierde 2d6 PG (que solo se regeneran descansando un día completo). No puede descansar en un ataúd bendito. Siempre mantiene varios ataúdes en lugares ocultos.",
      "Vulnerabilidades: a) Ajo: Su olor lo repele (tirada de salvación contra veneno o no puede atacar esta ronda). b) Reliquia sagrada: Si se le muestra, mantiene a raya al vampiro (10’). Puede atacar al portador desde otra dirección. c) Agua corriente: No puede cruzarla de ninguna manera, excepto con un puente o llevado dentro de su ataúd. d) Espejo: Lo evita, no emite ningún reflejo. e) Luz continua: Parcialmente cegado por la luz de este hechizo (-4 a ataques).",
      "Cómo destruir a un vampiro: a) Luz solar: Tirada de salvación contra muerte cada ronda o es desintegrado. b) Estaca a través del corazón: Lo mata permanentemente. c) Sumergir en agua: Durante 1 turno, lo mata permanentemente. d) Destruir sus ataúdes: Muere permanentemente si pierde todos sus puntos de golpe y no puede descansar en un ataúd."
    ]
  },
  {
    nombre: "Veterano",
    ca: "2 [17]",
    dg: "1 a 3 (4/9/13 PG)",
    ataque: "1 × arma (1d8 o arma)",
    gac0: "19 [0]",
    mv: "60’ (20’)",
    ts: "M12 V13 P14 A15 H16 (G1 a G3)",
    ml: "9",
    al: "Cualquiera",
    px: "10/20/35",
    na: "2d4 (2d6)",
    tt: "V",
    notas: [
      "Nivel y alineamiento: Un grupo puede ser del mismo nivel y alineamiento, o puede determinarse al azar para cada individuo."
    ]
  },
  {
    nombre: "Zombi",
    ca: "8 [11]",
    dg: "2 (9 PG)",
    ataque: "1 × arma (1d8 o arma)",
    gac0: "18 [+1]",
    mv: "60’ (20’)",
    ts: "M12 V13 P14 A15 H16 (1)",
    ml: "12",
    al: "Caótico",
    px: "20",
    na: "2d4 (4d6)",
    tt: "",
    notas: [
      "Guardianes: Atacan a cualquier criatura cercana.",
      "Iniciativa: Siempre pierden iniciativa (no hacen tirada).",
      "No muerto: No emite ningún ruido hasta que ataca. Inmune a efectos que afectan a criaturas vivas (como el veneno). Inmune a hechizos que afecten la mente o que permitan leer la mente (como encantamiento, dormir o retener)."
    ]
  }
];

// ============================================================
// EXPORTACIÓN PARA NAVEGADOR Y NODE.JS
// ============================================================

if (typeof window !== 'undefined') {
  window.BESTIARIO_DB = { todos: BESTIARIO };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BESTIARIO };
}