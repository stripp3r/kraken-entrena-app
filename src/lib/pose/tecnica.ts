// ENTRENADOR PERSONAL con la cámara: además de contar, evalúa la TÉCNICA de cada repetición.
//
// Parte de lo que ya mide el contador (lib/pose/contador.ts): cada 100 ms guarda ángulos de codos, rodillas,
// cadera, brazos y la inclinación del torso. Acá se recortan esas señales repetición por repetición y se
// comparan con las reglas del ejercicio (según su nombre se elige un "perfil": curl, press, remo, sentadilla...).
// Por repetición se mira: recorrido completo (abajo y arriba), tempo de bajada, balanceo o arqueo del torso, codos
// que se mueven (curl, tríceps) y recorrido que se acorta; en la serie: puntaje, caída de velocidad, simetría
// entre lados y ritmo. Todo en español, con un consejo concreto por cada error.
//
// Son funciones puras sobre números (sin cámara): se prueban con series sintéticas y con series reales guardadas.
// PROTOTIPO: los umbrales son referencias de biomecánica general y los ajusta el coach con su criterio. Un solo
// teléfono ve en 2D con estimación de profundidad: sirve para señalar errores groseros y tendencias, no
// reemplaza a un profesional.

import type { NombreSenal } from "./contador";

const HZ = 10; // las señales se muestrean a 10 Hz (igual que lib/pose/picos.ts)

export type Patron =
  | "curl" | "pressPecho" | "pressHombro" | "remo" | "jalon" | "elevacionLateral" | "triceps"
  | "sentadilla" | "prensa" | "curlFemoral" | "bisagra" | "aperturaPecho" | "vueloPosterior" | "elevacionFrontal"
  | "remoMenton" | "pullover" | "encogimiento" | "gemelos" | "abdominales" | "elevacionPiernas" | "abduccion" | "aduccion"
  | "nordico" | "plancha" | "cargaCaminando" | "isometrico" | "cuello" | "generico";

type Extremo = { ideal: number; limite: number; falta: string; consejo: string };

export type Perfil = {
  patron: Patron;
  titulo: string;
  reconocido: boolean; // false = sin reglas propias de técnica (solo recorrido, tempo, simetría y ritmo)
  senal: NombreSenal;
  concentricaSube: boolean; // el esfuerzo es cuando la señal SUBE (press, sentadilla) o cuando BAJA (curl, remo)
  // El valle es el mínimo de la señal en la repetición (debe llegar a `ideal` o menos; peor que `limite` = falla).
  valle?: Extremo;
  // El pico es el máximo (debe llegar a `ideal` o más; peor que `limite` = falla).
  pico?: Extremo;
  picoTope?: { valor: number; falta: string; consejo: string }; // pasarse es error (elevaciones laterales)
  torsoBalanceo?: { grados: number; falta: string; consejo: string }; // cuánto puede variar la inclinación del torso
  torsoInclinacion?: { grados: number; falta: string; consejo: string }; // inclinación máxima aceptable
  codosFijos?: { grados: number; falta: string; consejo: string }; // cuánto puede moverse el brazo (hombro->codo)
  codosQuietos?: { grados: number; falta: string; consejo: string }; // cuánto puede flexionarse el codo (aperturas, vuelos, encogimientos)
  alineacion?: { margen: number; arriba: string; abajo: string }; // plancha: cuánto puede salirse la cadera de la línea hombro-tobillo (aviso en vivo)
  rangoMin?: number; // cuánto tiene que moverse la señal para fiarse de ella (por defecto 20)
  soloRelativo?: boolean; // la señal no está en grados: no se juzga el recorrido absoluto, solo entre repeticiones
  senalesConteo?: NombreSenal[]; // señales extra que el contador debe mirar para este ejercicio
  repMinS: number; // una repetición completa que dura menos que esto es "muy rápida" (0 = no se evalúa)
  colocacion: string; // dónde poner el teléfono
};

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const PERFILES: Record<Exclude<Patron, "generico">, Perfil> = {
  curl: {
    patron: "curl", titulo: "Curl de bíceps", reconocido: true, senal: "codos", concentricaSube: false, repMinS: 1.6,
    valle: { ideal: 55, limite: 85, falta: "Subí más la pesa", consejo: "Flexioná el codo hasta acercar la pesa al hombro, sin ayudarte con el cuerpo." },
    pico: { ideal: 150, limite: 125, falta: "Bajá hasta estirar el brazo", consejo: "Estirá casi del todo el brazo abajo en cada repetición: así el bíceps trabaja en todo su recorrido." },
    torsoBalanceo: { grados: 12, falta: "No balancees el cuerpo", consejo: "Si el torso se mueve, la pesa sube por impulso. Bajá el peso y mantené el tronco quieto." },
    codosFijos: { grados: 40, falta: "Pegá los codos al cuerpo", consejo: "Que los codos queden fijos al costado: si se adelantan, el hombro te roba trabajo." },
    colocacion: "Parate de costado o de frente, a unos 2 metros, con el teléfono a la altura de la cintura. Se tienen que ver los brazos enteros.",
  },
  pressPecho: {
    patron: "pressPecho", titulo: "Press / empuje", reconocido: true, senal: "codos", concentricaSube: true, repMinS: 1.6,
    valle: { ideal: 95, limite: 120, falta: "Bajá más", consejo: "Llevá la barra, las mancuernas o las manijas hasta que los codos queden en unos 90°: más recorrido, más pecho." },
    pico: { ideal: 160, limite: 140, falta: "Estirá los brazos arriba", consejo: "Terminá cada repetición con los brazos casi estirados, sin trabar los codos." },
    torsoBalanceo: { grados: 10, falta: "No arquees la espalda", consejo: "Mantené el pecho y la espalda apoyados. Si arqueás para subir, el peso es demasiado." },
    colocacion: "Poné el teléfono de costado, a la altura del pecho y a unos 2 metros. Se tienen que ver los codos y el torso.",
  },
  pressHombro: {
    patron: "pressHombro", titulo: "Press de hombros", reconocido: true, senal: "codos", concentricaSube: true, repMinS: 1.8,
    valle: { ideal: 95, limite: 120, falta: "Bajá más", consejo: "Bajá hasta que los codos queden en unos 90°, a la altura de las orejas o un poco más abajo." },
    pico: { ideal: 160, limite: 140, falta: "Subí hasta estirar los brazos", consejo: "Terminá con los brazos casi estirados arriba, sin trabar los codos." },
    torsoBalanceo: { grados: 10, falta: "No arquees la espalda", consejo: "Apretá abdomen y glúteos y no tires la espalda hacia atrás para subir. Si arqueás, bajá el peso." },
    colocacion: "Poné el teléfono de costado o en diagonal, a unos 2 metros y a la altura del pecho. Se tienen que ver cabeza, brazos y cadera.",
  },
  remo: {
    patron: "remo", titulo: "Remo", reconocido: true, senal: "codos", concentricaSube: false, repMinS: 1.4,
    valle: { ideal: 95, limite: 120, falta: "Llevá los codos más atrás", consejo: "Tirá con los codos hacia la cadera y juntá los omóplatos al final de cada repetición." },
    pico: { ideal: 150, limite: 125, falta: "Estirá los brazos del todo", consejo: "Dejá que los brazos se estiren abajo para sentir el estiramiento de la espalda." },
    torsoBalanceo: { grados: 12, falta: "No balancees el torso", consejo: "Mantené el tronco fijo y tirá con la espalda, no con el impulso del cuerpo." },
    colocacion: "Poné el teléfono de costado, a la altura de la cintura y a unos 2 metros. Se tienen que ver el torso y los brazos.",
  },
  jalon: {
    patron: "jalon", titulo: "Jalón / dominadas", reconocido: true, senal: "codos", concentricaSube: false, repMinS: 1.5,
    valle: { ideal: 85, limite: 115, falta: "Bajá más los codos", consejo: "Llevá la barra al pecho alto (o el mentón por arriba de la barra) con los codos hacia abajo y atrás." },
    pico: { ideal: 155, limite: 130, falta: "Estirá los brazos arriba", consejo: "Soltá del todo arriba, con los hombros estirados, antes de la siguiente repetición." },
    torsoBalanceo: { grados: 14, falta: "No te balancees", consejo: "Evitá tirar el cuerpo hacia atrás o patear: así la espalda trabaja menos." },
    colocacion: "Poné el teléfono de frente o de costado, a unos 2,5 metros. Se tienen que ver los brazos y el torso.",
  },
  elevacionLateral: {
    patron: "elevacionLateral", titulo: "Elevación lateral", reconocido: true, senal: "brazos", concentricaSube: true, repMinS: 1.5,
    pico: { ideal: 80, limite: 60, falta: "Subí hasta la altura de los hombros", consejo: "Llevá los codos hasta la altura de los hombros: ahí el deltoides lateral trabaja al máximo." },
    picoTope: { valor: 115, falta: "No subas más que los hombros", consejo: "Pasando la altura de los hombros se mete el trapecio. Frená a la altura de los hombros." },
    valle: { ideal: 30, limite: 50, falta: "Bajá los brazos del todo", consejo: "Bajá hasta casi pegar los brazos al cuerpo para mantener la tensión en todo el recorrido." },
    torsoBalanceo: { grados: 12, falta: "No te ayudes con el cuerpo", consejo: "Si el tronco se mueve para subir, bajá el peso y subí con los hombros, no con el impulso." },
    colocacion: "Poné el teléfono de frente, a unos 2 metros y a la altura de la cintura. Se tienen que ver los dos brazos.",
  },
  triceps: {
    patron: "triceps", titulo: "Tríceps", reconocido: true, senal: "codos", concentricaSube: true, repMinS: 1.4,
    pico: { ideal: 155, limite: 135, falta: "Estirá del todo los codos", consejo: "Terminá cada repetición con los codos extendidos y apretá el tríceps un instante." },
    valle: { ideal: 100, limite: 130, falta: "Dejá subir más la pesa", consejo: "Dejá que el antebrazo suba hasta unos 90° para estirar bien el tríceps antes de empujar." },
    codosFijos: { grados: 30, falta: "Mantené los codos quietos", consejo: "Los codos tienen que quedar fijos: si se mueven, el trabajo se va a los hombros y la espalda." },
    colocacion: "Poné el teléfono de costado, a la altura de la cintura y a unos 2 metros. Se tienen que ver los codos.",
  },
  sentadilla: {
    patron: "sentadilla", titulo: "Sentadilla / zancada", reconocido: true, senal: "rodillas", concentricaSube: true, repMinS: 2.0,
    valle: { ideal: 95, limite: 115, falta: "Bajá más", consejo: "Bajá hasta que los muslos queden paralelos al piso (rodillas en unos 90°), si tus rodillas y tu movilidad lo permiten." },
    pico: { ideal: 160, limite: 140, falta: "Subí hasta pararte", consejo: "Terminá cada repetición bien parado, con las piernas casi estiradas." },
    torsoInclinacion: { grados: 55, falta: "Mantené el pecho arriba", consejo: "El torso se te cae hacia adelante: mirá al frente, apretá el abdomen y, si hace falta, bajá el peso." },
    colocacion: "Poné el teléfono de costado, a unos 2,5 metros y a la altura de la cintura. Se tiene que ver el cuerpo entero.",
  },
  prensa: {
    patron: "prensa", titulo: "Prensa / hack / extensión", reconocido: true, senal: "rodillas", concentricaSube: true, repMinS: 2.0,
    valle: { ideal: 100, limite: 125, falta: "Bajá más", consejo: "Bajá hasta unos 90°-100° de rodilla, siempre que la espalda baja se mantenga apoyada." },
    pico: { ideal: 160, limite: 140, falta: "Subí hasta casi estirar", consejo: "Empujá hasta casi estirar las piernas, sin trabar las rodillas." },
    colocacion: "Poné el teléfono de costado, a unos 2 metros. Se tienen que ver cadera y piernas.",
  },
  curlFemoral: {
    patron: "curlFemoral", titulo: "Curl femoral", reconocido: true, senal: "rodillas", concentricaSube: false, repMinS: 1.6,
    valle: { ideal: 70, limite: 100, falta: "Flexioná más la rodilla", consejo: "Llevá el talón lo más cerca de la cola que puedas, sin despegar la cadera." },
    pico: { ideal: 150, limite: 125, falta: "Estirá del todo abajo", consejo: "Soltá hasta casi estirar la pierna para trabajar todo el recorrido." },
    colocacion: "Poné el teléfono de costado, a unos 2 metros. Se tienen que ver cadera y piernas.",
  },
  bisagra: {
    patron: "bisagra", titulo: "Bisagra de cadera", reconocido: true, senal: "cadera", concentricaSube: true, repMinS: 2.0,
    valle: { ideal: 105, limite: 135, falta: "Llevá la cadera más atrás", consejo: "Empujá la cadera hacia atrás y bajá el torso con la espalda recta hasta sentir los isquios estirados." },
    pico: { ideal: 165, limite: 148, falta: "Terminá de extender la cadera", consejo: "Terminá parado con la cadera abierta y los glúteos apretados, sin arquear la espalda." },
    colocacion: "Poné el teléfono de costado, a unos 2,5 metros y a la altura de la cintura. Se tiene que ver el cuerpo entero.",
  },
  aperturaPecho: {
    patron: "aperturaPecho", titulo: "Apertura / cruce de pecho", reconocido: true, senal: "manos", concentricaSube: false, repMinS: 1.6, soloRelativo: true, rangoMin: 30, senalesConteo: ["manos"],
    torsoBalanceo: { grados: 10, falta: "No arquees la espalda", consejo: "Mantené el pecho arriba y el torso quieto; el movimiento sale de los brazos, no de la espalda." },
    codosQuietos: { grados: 35, falta: "Mantené los codos con la misma flexión", consejo: "En las aperturas los codos quedan apenas flexionados y fijos. Si los flexionás y estirás, se convierte en un press y el pecho trabaja menos." },
    colocacion: "Poné el teléfono de frente, a unos 2 metros y a la altura del pecho. Se tienen que ver las dos manos.",
  },
  vueloPosterior: {
    patron: "vueloPosterior", titulo: "Vuelo posterior", reconocido: true, senal: "brazos", concentricaSube: true, repMinS: 1.4,
    pico: { ideal: 70, limite: 45, falta: "Subí más los brazos", consejo: "Abrí los brazos hasta la altura del torso, llevando los codos hacia atrás y apretando la espalda alta." },
    torsoBalanceo: { grados: 12, falta: "No te ayudes con el cuerpo", consejo: "Mantené el torso quieto: si te balanceás, el hombro posterior trabaja menos." },
    codosQuietos: { grados: 40, falta: "Mantené los codos con la misma flexión", consejo: "Los codos quedan apenas flexionados y fijos todo el movimiento." },
    colocacion: "Poné el teléfono de frente o de costado, a unos 2 metros. Se tienen que ver los brazos y el torso.",
  },
  elevacionFrontal: {
    patron: "elevacionFrontal", titulo: "Elevación frontal", reconocido: true, senal: "brazos", concentricaSube: true, repMinS: 1.4,
    pico: { ideal: 80, limite: 60, falta: "Subí hasta la altura de los hombros", consejo: "Subí los brazos hasta la altura de los ojos o los hombros, sin pasarte." },
    picoTope: { valor: 115, falta: "No subas tanto", consejo: "Pasando la altura de la cabeza se carga el cuello y el hombro. Frená a la altura de los hombros." },
    valle: { ideal: 30, limite: 50, falta: "Bajá los brazos del todo", consejo: "Bajá hasta casi apoyar los brazos para mantener la tensión en todo el recorrido." },
    torsoBalanceo: { grados: 12, falta: "No te ayudes con el cuerpo", consejo: "Si el tronco se balancea para subir, bajá el peso." },
    colocacion: "Poné el teléfono de costado, a unos 2 metros y a la altura de la cintura. Se tienen que ver los brazos.",
  },
  remoMenton: {
    patron: "remoMenton", titulo: "Remo al mentón", reconocido: true, senal: "brazos", concentricaSube: true, repMinS: 1.4,
    pico: { ideal: 70, limite: 50, falta: "Subí más los codos", consejo: "Subí los codos hasta la altura de los hombros, siempre por encima de las manos." },
    picoTope: { valor: 105, falta: "No subas tanto los codos", consejo: "Pasar la altura de los hombros carga de más el hombro. Frená a esa altura." },
    torsoBalanceo: { grados: 10, falta: "No te balancees", consejo: "Mantené el torso quieto y parado; la fuerza sale de los hombros y el trapecio." },
    colocacion: "Poné el teléfono de frente, a unos 2 metros. Se tienen que ver los codos y las manos.",
  },
  pullover: {
    patron: "pullover", titulo: "Pullover", reconocido: true, senal: "brazos", concentricaSube: false, repMinS: 1.6, soloRelativo: true,
    codosQuietos: { grados: 40, falta: "Mantené los codos con la misma flexión", consejo: "Los codos quedan apenas flexionados y fijos: el movimiento sale del hombro y la espalda, no de los codos." },
    torsoBalanceo: { grados: 14, falta: "No arquees la espalda", consejo: "Mantené las costillas abajo y el torso quieto." },
    colocacion: "Poné el teléfono de costado, a unos 2 metros. Se tienen que ver brazos y torso.",
  },
  encogimiento: {
    patron: "encogimiento", titulo: "Encogimiento de hombros", reconocido: true, senal: "encogimiento", concentricaSube: false, repMinS: 1.2, soloRelativo: true, rangoMin: 4, senalesConteo: ["encogimiento"],
    codosQuietos: { grados: 25, falta: "No flexiones los codos", consejo: "Subí solo los hombros, con los brazos estirados: si flexionás los codos, el trapecio trabaja menos." },
    torsoBalanceo: { grados: 8, falta: "No te balancees", consejo: "Mantené el cuerpo quieto y subí los hombros en línea recta hacia las orejas, sin rotarlos." },
    colocacion: "Poné el teléfono de frente, a unos 2 metros. Se tienen que ver los hombros y las orejas.",
  },
  gemelos: {
    patron: "gemelos", titulo: "Gemelos", reconocido: true, senal: "altura", concentricaSube: true, repMinS: 1.4, soloRelativo: true, rangoMin: 6,
    torsoBalanceo: { grados: 8, falta: "No te balancees", consejo: "Mantené el cuerpo erguido y quieto: subí y bajá solo con los tobillos, con pausa arriba y abajo." },
    colocacion: "Poné el teléfono de costado o de frente, a unos 2 metros. Se tiene que ver el cuerpo de la cintura a los pies.",
  },
  abdominales: {
    patron: "abdominales", titulo: "Abdominales", reconocido: true, senal: "cadera", concentricaSube: false, repMinS: 1.2, soloRelativo: true,
    colocacion: "Poné el teléfono de costado, a unos 2 metros y a la altura del cuerpo. Se tiene que ver el cuerpo entero.",
  },
  elevacionPiernas: {
    patron: "elevacionPiernas", titulo: "Elevación de piernas", reconocido: true, senal: "cadera", concentricaSube: false, repMinS: 1.6,
    valle: { ideal: 100, limite: 130, falta: "Subí más las piernas", consejo: "Llevá las piernas al menos hasta la altura de la cadera, con la espalda baja pegada, sin balancear el cuerpo." },
    pico: { ideal: 150, limite: 120, falta: "Bajá las piernas del todo", consejo: "Bajá controlado hasta casi estirar la cadera, sin perder la tensión del abdomen." },
    torsoBalanceo: { grados: 15, falta: "No te balancees", consejo: "Evitá el impulso: subí las piernas con el abdomen y bajá en 2 segundos." },
    colocacion: "Poné el teléfono de costado, a unos 2,5 metros. Se tiene que ver el cuerpo entero.",
  },
  abduccion: {
    patron: "abduccion", titulo: "Patada / abducción de cadera", reconocido: true, senal: "piernas", concentricaSube: true, repMinS: 1.4, soloRelativo: true, rangoMin: 8, senalesConteo: ["piernas"],
    torsoBalanceo: { grados: 10, falta: "No te inclines ni te balancees", consejo: "Mantené el tronco quieto: si se mueve, el glúteo trabaja menos y la espalda baja se carga." },
    colocacion: "Poné el teléfono de frente o de atrás según el ejercicio, a unos 2 metros. Se tienen que ver las dos piernas.",
  },
  aduccion: {
    patron: "aduccion", titulo: "Aducción de cadera", reconocido: true, senal: "piernas", concentricaSube: false, repMinS: 1.4, soloRelativo: true, rangoMin: 8, senalesConteo: ["piernas"],
    torsoBalanceo: { grados: 10, falta: "No te balancees", consejo: "Mantené el tronco quieto y cerrá las piernas con control." },
    colocacion: "Poné el teléfono de frente, a unos 2 metros. Se tienen que ver las dos piernas.",
  },
  nordico: {
    patron: "nordico", titulo: "Femorales nórdicos", reconocido: true, senal: "rodillas", concentricaSube: true, repMinS: 2.0, soloRelativo: true,
    torsoBalanceo: { grados: 14, falta: "Mantené el cuerpo en línea", consejo: "Bajá todo el cuerpo recto, desde las rodillas hasta la cabeza, sin doblarte en la cadera." },
    colocacion: "Poné el teléfono de costado, a unos 2,5 metros. Se tiene que ver el cuerpo entero.",
  },
  plancha: {
    patron: "plancha", titulo: "Plancha", reconocido: true, senal: "altura", concentricaSube: true, repMinS: 0, soloRelativo: true,
    alineacion: { margen: 9, arriba: "Bajá la cadera: alineá el cuerpo", abajo: "Subí la cadera: no dejes caer la espalda baja" },
    colocacion: "Poné el teléfono de costado, a unos 2 metros y a la altura del piso. Se tiene que ver el cuerpo entero, de la cabeza a los pies. Acá te corrijo la postura en vivo.",
  },
  cargaCaminando: {
    patron: "cargaCaminando", titulo: "Caminata con carga", reconocido: true, senal: "altura", concentricaSube: true, repMinS: 0, soloRelativo: true,
    torsoInclinacion: { grados: 14, falta: "Mantené el torso erguido", consejo: "Caminá con el pecho arriba, los hombros atrás y el abdomen firme; no te inclines hacia adelante ni hacia un costado." },
    colocacion: "Poné el teléfono de frente o de costado, a unos 3 metros. Se tiene que ver el cuerpo entero. Acá te corrijo la postura en vivo.",
  },
  isometrico: {
    patron: "isometrico", titulo: "Ejercicio isométrico", reconocido: true, senal: "altura", concentricaSube: true, repMinS: 0, soloRelativo: true,
    torsoInclinacion: { grados: 45, falta: "Mantené el pecho arriba", consejo: "Sostené la posición con el pecho arriba y el abdomen firme; si el torso se cae hacia adelante, bajá un poco la exigencia." },
    colocacion: "Poné el teléfono de costado, a unos 2,5 metros. Se tiene que ver el cuerpo entero. Acá te corrijo la postura en vivo.",
  },
  cuello: {
    patron: "cuello", titulo: "Cuello", reconocido: true, senal: "codos", concentricaSube: true, repMinS: 2.5, soloRelativo: true,
    colocacion: "Poné el teléfono de costado, a 1,5 metros. Hacelo siempre lento, con poco peso y sin impulso.",
  },
};

const GENERICO: Perfil = {
  patron: "generico", titulo: "Movimiento", reconocido: false, senal: "codos", concentricaSube: true, repMinS: 1.0, // sin reglas propias: solo ritmo, recorrido relativo y velocidad
  colocacion: "Celular parado a la altura de la cintura. Para ejercicios de brazos alcanza con 1 metro; para piernas, que se vean enteras.",
};

/**
 * Elige el perfil de técnica según el nombre del ejercicio (catálogo en español). Va de lo más específico a lo más
 * general. Todos los ejercicios del catálogo caen en una familia; `generico` es solo la red de seguridad.
 */
export function perfilDeEjercicio(nombre: string): Perfil {
  const n = sinAcentos(nombre);
  const es = (r: RegExp) => r.test(n);
  // Movimientos sin repeticiones o con una medición propia.
  if (es(/plancha frontal/)) return PERFILES.plancha;
  if (es(/farmer|caminata|paseo del granjero/)) return PERFILES.cargaCaminando;
  if (es(/cuello/)) return PERFILES.cuello;
  if (es(/isometric/)) return PERFILES.isometrico;
  if (es(/muneca|prension|antebrazo/)) return GENERICO;
  // Piernas y glúteos.
  if (es(/elevacion de talon|gemelo|burro|calf/)) return PERFILES.gemelos;
  if (es(/nordic|nordico/)) return PERFILES.nordico;
  if (es(/curl femoral|curl de pierna/)) return PERFILES.curlFemoral;
  if (es(/aductor|aduccion|abductores internos/)) return PERFILES.aduccion;
  if (es(/abduccion|abductor|patada de gluteo|activacion de gluteo|patada de tijera/) && !es(/hip thrust/)) return PERFILES.abduccion;
  // Tren superior: aperturas, vuelos y elevaciones.
  if (es(/pullover|pull over/)) return PERFILES.pullover;
  if (es(/encogimiento|shrug/)) return PERFILES.encogimiento;
  if (es(/vuelo posterior|deltoides? posterior|pajaro|apertura con banda para deltoide|reverse fly|rear delt/)) return PERFILES.vueloPosterior;
  if (es(/apertura|cruce|pec deck|crossover|vuelo de pecho|fly/)) return PERFILES.aperturaPecho;
  if (es(/elevacion(es)? lateral|vuelo lateral|lateral raise/)) return PERFILES.elevacionLateral;
  if (es(/elevacion(es)? frontal|vuelo frontal|front raise/)) return PERFILES.elevacionFrontal;
  if (es(/remo al menton|upright/)) return PERFILES.remoMenton;
  if (es(/face pull/)) return PERFILES.remo;
  // Brazos.
  if (es(/curl|biceps|martillo/) && !es(/press/)) return PERFILES.curl;
  if (es(/triceps|frances|rompecraneos|skull/)) return PERFILES.triceps;
  // Empujes y tirones.
  if ((es(/hombro|militar|arnold/) && es(/press/)) || es(/handstand|parada de manos/)) return PERFILES.pressHombro;
  if (es(/jalon|dominada|dorsal|pull ?up|chin ?up|pull ?down/)) return PERFILES.jalon;
  if (es(/remo|meadows/)) return PERFILES.remo;
  if (es(/press|fondo|flexion(es)? (de brazos|con|en)|push ?up/)) return PERFILES.pressPecho;
  // Piernas.
  if (es(/sentadilla|zancada|estocada|bulgara|goblet|sissy|squat|step ?up/) && !es(/hack|pendular|belt/)) return PERFILES.sentadilla;
  if (es(/prensa|hack|pendular|belt squat|extension de cuadriceps|leg press/)) return PERFILES.prensa;
  if (es(/peso muerto|buenos dias|hip thrust|empuje de cadera|puente de gluteo|hiperextension/)) return PERFILES.bisagra;
  // Abdomen.
  if (es(/elevacion de (piernas|rodillas)|v-?up/)) return PERFILES.elevacionPiernas;
  if (es(/crunch|abdominal|sit-?up|giro|toe touch|oblicu|rueda|plancha lateral|elevacion de cadera en plancha/)) return PERFILES.abdominales;
  return GENERICO;
}

/** Ejercicios de un solo lado o alternados: no tiene sentido comparar izquierda con derecha. */
export function esUnilateral(nombre: string): boolean {
  return /a un brazo|unilateral|una pierna|1 pierna|alterna|zancada|estocada|bulgara|concentrado|unilat/.test(sinAcentos(nombre));
}

// ---------------------------------------------------------------------------------------------------------------

export type Color = "verde" | "amarillo" | "rojo";

export type ClaveFallo =
  | "valle" | "pico" | "picoTope" | "bajadaRapida" | "rebote" | "torsoBalanceo" | "torsoInclinado" | "codos" | "codosFlex" | "recorridoCorto";

export type Fallo = { clave: ClaveFallo; texto: string; consejo: string; penalizacion: number };

export type RepTecnica = {
  n: number; // número de repetición (1, 2, 3...)
  puntaje: number; // 0 a 100
  color: Color;
  valle: number | null;
  pico: number | null;
  amplitud: number | null;
  duracionS: number; // lo que tardó la repetición completa
  velocidad: number | null; // velocidad media de la repetición (grados por segundo)
  fallos: Fallo[];
};

export type ProblemaSerie = { clave: string; texto: string; consejo: string; reps: number };

export type InformeSerie = {
  perfil: Perfil;
  reps: RepTecnica[];
  puntaje: number | null; // promedio 0-100; null si no se pudo evaluar
  etiqueta: string;
  color: Color;
  problemas: ProblemaSerie[]; // de más a menos frecuente
  aciertos: string[];
  perdidaVelocidadPct: number | null;
  simetriaPct: number | null; // diferencia de recorrido entre lados (0 = iguales)
  ritmoIrregular: boolean;
  avisoCamara: string | null; // la cámara no ve bien el movimiento: los ángulos no son fiables
  confiable: boolean; // la señal del ejercicio se midió bien: solo entonces se dan correcciones y puntaje
  evaluables: number; // repeticiones en las que se pudo medir
};

export const colorDePuntaje = (p: number): Color => (p >= 80 ? "verde" : p >= 60 ? "amarillo" : "rojo");

export function etiquetaDePuntaje(p: number): string {
  if (p >= 90) return "Técnica excelente";
  if (p >= 80) return "Buena técnica";
  if (p >= 65) return "Técnica aceptable, con detalles para pulir";
  if (p >= 50) return "Técnica mejorable";
  return "Corregí la técnica antes de subir peso";
}

type Series = Partial<Record<NombreSenal, number[]>>;

const mediana = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length === 0 ? 0 : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const promedio = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const limitar = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function suavizada(serie: number[] | undefined, ventana = 1): (number | null)[] {
  if (!serie) return [];
  const x = serie.map((v) => (v === -1 ? null : v));
  return x.map((_, i) => {
    let suma = 0;
    let n = 0;
    for (let j = Math.max(0, i - ventana); j <= Math.min(x.length - 1, i + ventana); j++) {
      const v = x[j];
      if (v !== null) {
        suma += v;
        n++;
      }
    }
    return n ? suma / n : null;
  });
}

type Ventana = { min: number; max: number; iMin: number; iMax: number; cobertura: number };

function mirar(s: (number | null)[], i0: number, i1: number): Ventana | null {
  let min = Infinity, max = -Infinity, iMin = -1, iMax = -1, n = 0;
  const desde = Math.max(0, i0);
  const hasta = Math.min(s.length - 1, i1);
  for (let i = desde; i <= hasta; i++) {
    const v = s[i];
    if (v === null) continue;
    n++;
    if (v < min) { min = v; iMin = i; }
    if (v > max) { max = v; iMax = i; }
  }
  const largo = hasta - desde + 1;
  if (largo <= 0 || n < 4 || n / largo < 0.6) return null;
  return { min, max, iMin, iMax, cobertura: n / largo };
}

/** Rango robusto de una señal en toda la serie (p95 - p5). */
function rangoRobusto(s: (number | null)[]): number {
  const v = s.filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (v.length < 10) return 0;
  return v[Math.floor(0.95 * (v.length - 1))] - v[Math.floor(0.05 * (v.length - 1))];
}

// Cuánto tiene que moverse cada señal para fiarse de ella (grados; "manos", "encogimiento" y "altura" son % del cuerpo).
const RANGO_MINIMO: Partial<Record<NombreSenal, number>> = { manos: 30, piernas: 8, encogimiento: 4, altura: 6 };

/**
 * Si el perfil no mueve su señal principal (ej.: cámara que no ve los codos), se usa la señal que más se mueve y
 * sin reglas propias. `absolutos` indica si la señal se mueve lo bastante como para fiarse de los ángulos
 * (recorrido completo, etc.); si se ve poco, solo se usan comparaciones entre repeticiones.
 */
function senalEfectiva(perfil: Perfil, series: Series): { perfil: Perfil; coincide: boolean; absolutos: boolean } {
  const candidatas: NombreSenal[] = ["codos", "rodillas", "cadera", "brazos", ...(perfil.senalesConteo ?? [])];
  const minimo = perfil.rangoMin ?? RANGO_MINIMO[perfil.senal] ?? 20;
  const rango = perfil.reconocido ? rangoRobusto(suavizada(series[perfil.senal])) : 0;
  if (perfil.reconocido && rango >= minimo) return { perfil, coincide: true, absolutos: !perfil.soloRelativo && rango >= Math.max(35, minimo) };
  let mejor: NombreSenal | null = null;
  let mejorRango = 0;
  for (const c of candidatas) {
    const r = rangoRobusto(suavizada(series[c]));
    const piso = RANGO_MINIMO[c] ?? 15;
    if (r > piso && r / piso > (mejor ? mejorRango / (RANGO_MINIMO[mejor] ?? 15) : 1)) { mejor = c; mejorRango = r; }
  }
  return { perfil: { ...GENERICO, senal: mejor ?? "codos" }, coincide: false, absolutos: false };
}

export type GuiaDeRepeticiones = {
  tiempos: number[]; // segundo de cada extremo que usó el contador (uno por repetición)
  esPico: boolean; // true si esos extremos son picos de la señal guía; false si son valles
};

/** Evalúa cada repetición de la serie. `guia` sale del contador (los tiempos de cada repetición). */
export function analizarRepeticiones(perfilBase: Perfil, series: Series, guia: GuiaDeRepeticiones, opciones: { unilateral?: boolean } = {}): { perfil: Perfil; reps: RepTecnica[]; coincide: boolean; absolutos: boolean } {
  const { perfil, coincide, absolutos } = senalEfectiva(perfilBase, series);
  const s = suavizada(series[perfil.senal]);
  const torso = suavizada(series.torso);
  const brazos = suavizada(series.brazos);
  const tiempos = guia.tiempos;
  const intervalos = tiempos.slice(1).map((t, k) => t - tiempos[k]);
  const iv = intervalos.length ? mediana(intervalos) : 2.5;
  const reps: RepTecnica[] = [];

  tiempos.forEach((t1, k) => {
    const t0 = k > 0 ? tiempos[k - 1] : Math.max(0, t1 - iv);
    const i0 = Math.round(t0 * HZ);
    const i1 = Math.round(t1 * HZ);
    const v = mirar(s, i0, i1);
    const duracion = t1 - t0;
    const fallos: Fallo[] = [];
    let valle: number | null = null, pico: number | null = null, amplitud: number | null = null;
    let velocidad: number | null = null;

    if (v) {
      valle = v.min;
      pico = v.max;
      amplitud = v.max - v.min;
      // Velocidad media de la repetición (recorrido / tiempo del ciclo): el tiempo sale de los picos del contador,
      // que es lo más confiable; ubicar la fase de bajada con el ruido de la cámara no lo es.
      if (duracion > 0.4) velocidad = amplitud / duracion;

      const pen = (c: ClaveFallo, texto: string, consejo: string, penalizacion: number) => fallos.push({ clave: c, texto, consejo, penalizacion });

      if (absolutos && perfil.valle && valle > perfil.valle.ideal) {
        const falta = valle - perfil.valle.ideal;
        const p = Math.round(limitar(falta / (perfil.valle.limite - perfil.valle.ideal + 10), 0, 1) * 25);
        if (valle > perfil.valle.limite) pen("valle", perfil.valle.falta, perfil.valle.consejo, p);
        else fallos.push({ clave: "valle", texto: "", consejo: "", penalizacion: Math.min(p, 8) }); // poco: resta pero no avisa
      }
      if (absolutos && perfil.pico && pico < perfil.pico.ideal) {
        const falta = perfil.pico.ideal - pico;
        const p = Math.round(limitar(falta / (perfil.pico.ideal - perfil.pico.limite + 10), 0, 1) * 25);
        if (pico < perfil.pico.limite) pen("pico", perfil.pico.falta, perfil.pico.consejo, p);
        else fallos.push({ clave: "pico", texto: "", consejo: "", penalizacion: Math.min(p, 8) });
      }
      if (absolutos && perfil.picoTope && pico > perfil.picoTope.valor) pen("picoTope", perfil.picoTope.falta, perfil.picoTope.consejo, 12);

      if (perfil.repMinS > 0 && k > 0 && duracion < perfil.repMinS) {
        pen("bajadaRapida", "Hacelo más despacio", "Controlá la repetición: bajá en unos 2 segundos y subí en 1 o 2. Si el peso cae o rebota, trabaja menos el músculo y castiga las articulaciones.", duracion < perfil.repMinS * 0.7 ? 15 : 8);
      }
    }

    const t = mirar(torso, i0, i1);
    if (t) {
      if (perfil.torsoBalanceo && t.max - t.min > perfil.torsoBalanceo.grados) {
        pen2(fallos, "torsoBalanceo", perfil.torsoBalanceo.falta, perfil.torsoBalanceo.consejo, 20);
      }
      if (perfil.torsoInclinacion && t.max > perfil.torsoInclinacion.grados) {
        pen2(fallos, "torsoInclinado", perfil.torsoInclinacion.falta, perfil.torsoInclinacion.consejo, 20);
      }
    }
    if (perfil.codosQuietos) {
      const c = mirar(suavizada(series.codos), i0, i1);
      if (c && c.max - c.min > perfil.codosQuietos.grados) pen2(fallos, "codosFlex", perfil.codosQuietos.falta, perfil.codosQuietos.consejo, 15);
    }
    if (perfil.codosFijos) {
      const b = mirar(brazos, i0, i1);
      if (b && b.max - b.min > perfil.codosFijos.grados) pen2(fallos, "codos", perfil.codosFijos.falta, perfil.codosFijos.consejo, 15);
    }

    const puntaje = Math.round(limitar(100 - fallos.reduce((a, f) => a + f.penalizacion, 0), 0, 100));
    reps.push({ n: k + 1, puntaje, color: colorDePuntaje(puntaje), valle, pico, amplitud, duracionS: Math.round(duracion * 10) / 10, velocidad, fallos });
  });

  // Recorrido que se acorta respecto de las mejores repeticiones (fatiga o trampa).
  const amps = reps.map((r) => r.amplitud).filter((a): a is number => a !== null);
  if (amps.length >= 4) {
    const ref = mediana(amps);
    for (const r of reps) {
      if (r.amplitud !== null && r.amplitud < 0.75 * ref) {
        r.fallos.push({ clave: "recorridoCorto", texto: "Completá el recorrido", consejo: "Las repeticiones se acortan: es señal de fatiga. Completá el movimiento o cortá la serie.", penalizacion: 15 });
        r.puntaje = Math.max(0, r.puntaje - 15);
        r.color = colorDePuntaje(r.puntaje);
      }
    }
  }
  void opciones;
  return { perfil, reps, coincide, absolutos };
}

function pen2(fallos: Fallo[], clave: ClaveFallo, texto: string, consejo: string, penalizacion: number) {
  fallos.push({ clave, texto, consejo, penalizacion });
}

const SIMETRIA: Partial<Record<NombreSenal, [NombreSenal, NombreSenal]>> = {
  codos: ["codoIzq", "codoDer"],
  rodillas: ["rodillaIzq", "rodillaDer"],
  brazos: ["brazoIzq", "brazoDer"],
};

/** Informe completo de la serie: puntaje, qué corregir, qué salió bien, caída de velocidad, simetría y ritmo. */
export function informeDeSerie(nombreEjercicio: string, series: Series, guia: GuiaDeRepeticiones): InformeSerie {
  const base = perfilDeEjercicio(nombreEjercicio);
  const unilateral = esUnilateral(nombreEjercicio);
  const perfilEsperado = base;
  const { perfil, reps, coincide, absolutos } = analizarRepeticiones(base, series, guia, { unilateral });
  const evaluables = reps.filter((r) => r.amplitud !== null).length;

  const problemas = new Map<string, ProblemaSerie>();
  for (const r of reps) {
    for (const f of r.fallos) {
      if (!f.texto) continue;
      const p = problemas.get(f.clave) ?? { clave: f.clave, texto: f.texto, consejo: f.consejo, reps: 0 };
      p.reps += 1;
      problemas.set(f.clave, p);
    }
  }

  // Simetría entre lados (solo si el ejercicio es de dos lados y se ven los dos con claridad).
  let simetriaPct: number | null = null;
  const par = SIMETRIA[perfil.senal];
  if (par && !unilateral && coincide) {
    const si = suavizada(series[par[0]]);
    const sd = suavizada(series[par[1]]);
    const difs: number[] = [];
    guia.tiempos.forEach((t1, k) => {
      const t0 = k > 0 ? guia.tiempos[k - 1] : Math.max(0, t1 - 2.5);
      const a = mirar(si, Math.round(t0 * HZ), Math.round(t1 * HZ));
      const b = mirar(sd, Math.round(t0 * HZ), Math.round(t1 * HZ));
      if (!a || !b || a.cobertura < 0.8 || b.cobertura < 0.8) return;
      const ra = a.max - a.min;
      const rb = b.max - b.min;
      if (Math.max(ra, rb) < 15) return;
      difs.push(Math.abs(ra - rb) / Math.max(ra, rb));
    });
    if (difs.length >= 3) simetriaPct = Math.round(mediana(difs) * 100);
  }
  if (simetriaPct !== null && simetriaPct >= 30) {
    problemas.set("simetria", {
      clave: "simetria", reps: reps.length,
      texto: "Un lado recorre menos que el otro",
      consejo: "Un brazo o una pierna hace menos recorrido que el otro. Igualá los dos lados y, si seguís con la diferencia, probá con mancuernas o a un solo lado. (Si el teléfono te ve de costado, esta medición puede no ser exacta.)",
    });
  }

  // Ritmo irregular.
  const iv = guia.tiempos.slice(1).map((t, k) => t - guia.tiempos[k]);
  const ritmoIrregular = iv.length >= 4 && (() => {
    const m = promedio(iv);
    const sd = Math.sqrt(promedio(iv.map((x) => (x - m) ** 2)));
    return m > 0 && sd / m > 0.35;
  })();
  if (ritmoIrregular) {
    problemas.set("ritmo", { clave: "ritmo", reps: reps.length, texto: "Ritmo irregular", consejo: "Las repeticiones salen con tiempos distintos. Elegí un tempo (por ejemplo 2 segundos bajando y 1 subiendo) y mantenelo igual en todas." });
  }

  // Caída de velocidad de la fase de esfuerzo (primeras repeticiones contra las últimas).
  const vel = reps.map((r) => r.velocidad).filter((v): v is number => v !== null);
  let perdidaVelocidadPct: number | null = null;
  if (vel.length >= 5) {
    const mejor = Math.max(...vel.slice(0, 3));
    const fin = promedio(vel.slice(-2));
    if (mejor > 0) perdidaVelocidadPct = Math.round(limitar((1 - fin / mejor) * 100, 0, 90));
  }

  const lista = [...problemas.values()].sort((a, b) => b.reps - a.reps);
  const puntajes = reps.filter((r) => r.amplitud !== null).map((r) => r.puntaje);
  const puntaje = puntajes.length >= 2 ? Math.round(promedio(puntajes)) : null;

  const aciertos: string[] = [];
  if (puntajes.length >= 2) {
    const sin = (c: ClaveFallo) => !lista.some((p) => p.clave === c);
    if (perfil.reconocido && coincide && absolutos && (perfil.valle || perfil.pico) && sin("valle") && sin("pico")) aciertos.push("Recorrido completo");
    if (perfil.repMinS > 0 && sin("bajadaRapida")) aciertos.push("Ritmo controlado");
    if (perfil.torsoBalanceo && sin("torsoBalanceo")) aciertos.push("Torso estable");
    if (perfil.codosFijos && sin("codos")) aciertos.push("Codos firmes");
    if (perfil.codosQuietos && sin("codosFlex")) aciertos.push("Codos fijos");
    if (!ritmoIrregular && iv.length >= 4) aciertos.push("Ritmo parejo");
    if (simetriaPct !== null && simetriaPct < 20) aciertos.push("Los dos lados parejos");
    if (perdidaVelocidadPct !== null && perdidaVelocidadPct < 15) aciertos.push("Velocidad estable en toda la serie");
  }

  // Si el ejercicio tiene reglas propias pero la cámara no vio moverse la señal que las mide (ej.: curl visto de frente,
  // donde el codo casi no cambia de ángulo), NO se inventan correcciones: se pide un mejor encuadre.
  const confiable = !perfilEsperado.reconocido || (coincide && evaluables >= 3);
  const nota = puntaje ?? 0;
  if (!confiable) {
    return {
      perfil: base, reps, puntaje: null, etiqueta: "No se pudo evaluar la técnica", color: "amarillo", problemas: [], aciertos: [], perdidaVelocidadPct: null,
      simetriaPct: null, ritmoIrregular: false, evaluables, confiable: false,
      avisoCamara: `No pude medir bien este ejercicio desde ese ángulo, así que no te marco errores (sería inventar). ${base.colocacion}`,
    };
  }
  return {
    perfil, reps, puntaje, etiqueta: puntaje === null ? "No se pudo evaluar" : etiquetaDePuntaje(nota),
    color: colorDePuntaje(nota), problemas: lista, aciertos, perdidaVelocidadPct, simetriaPct, ritmoIrregular, evaluables, confiable: true,
    avisoCamara: base.reconocido && !base.soloRelativo && !absolutos ? "No pude ver bien el recorrido del movimiento, así que no juzgué la amplitud. Probá con el teléfono de costado y más lejos, con el cuerpo entero en cuadro." : null,
  };
}

/** Frase corta para decir en voz alta justo después de una repetición (null si estuvo bien). */
export function consejoEnVivo(rep: RepTecnica | undefined): string | null {
  if (!rep) return null;
  const f = [...rep.fallos].filter((x) => x.texto).sort((a, b) => b.penalizacion - a.penalizacion)[0];
  return f ? f.texto : null;
}

/** Solo números (sin texto) para guardar junto a la serie y calibrar los umbrales con series reales. */
export function resumenNumerico(inf: InformeSerie) {
  return {
    patron: inf.perfil.patron, reconocido: inf.perfil.reconocido, senal: inf.perfil.senal, puntaje: inf.puntaje,
    perdidaVelocidadPct: inf.perdidaVelocidadPct, simetriaPct: inf.simetriaPct,
    reps: inf.reps.map((r) => [r.puntaje, r.valle === null ? null : Math.round(r.valle), r.pico === null ? null : Math.round(r.pico), r.duracionS, r.fallos.filter((f) => f.texto).map((f) => f.clave)]),
  };
}

/**
 * Qué hacer con la próxima serie, como lo diría un entrenador: según las repeticiones contra el rango del plan,
 * la calidad de la técnica, cuánto cayó la velocidad y cómo vino la serie anterior. Es doble progresión:
 * al llegar al tope del rango con buena técnica, se sube el peso.
 */
export function recomendacionDeSerie(d: {
  reps: number;
  repsMin?: number | null;
  repsMax?: number | null;
  puntaje: number | null;
  perdidaVelocidadPct: number | null;
  anterior?: { reps: number | null; peso: number | null } | null;
}): string[] {
  const out: string[] = [];
  const { reps, repsMin, repsMax, puntaje } = d;
  const buena = puntaje === null || puntaje >= 75;
  if (repsMin && repsMax && reps > 0) {
    if (reps >= repsMax && buena) out.push(`Llegaste al tope del rango (${repsMax}) con buena técnica: en la próxima serie subí un poco el peso (2,5 a 5 %) y volvé a ${repsMin}-${repsMax}.`);
    else if (reps >= repsMax) out.push("Llegaste a las repeticiones pero la técnica se puede mejorar: no subas el peso todavía, primero corregí lo que te marqué.");
    else if (reps >= repsMin) out.push(`Estás dentro del rango (${repsMin}-${repsMax}): mantené el peso e intentá sumar una repetición.`);
    else out.push(`Quedaste por debajo del rango (${repsMin}-${repsMax}): en la próxima serie bajá un poco el peso para entrar en el rango con buena técnica.`);
  }
  if (d.anterior?.reps && reps > 0) {
    const dif = reps - d.anterior.reps;
    const peso = d.anterior.peso ? ` con ${String(d.anterior.peso).replace(".", ",")} kg` : "";
    out.push(dif > 0 ? `Mejoraste: ${dif} ${dif === 1 ? "repetición" : "repeticiones"} más que en tu serie anterior (${d.anterior.reps}${peso}).` : dif < 0 ? `Hiciste ${-dif} ${dif === -1 ? "repetición" : "repeticiones"} menos que en la serie anterior (${d.anterior.reps}${peso}); es normal por la fatiga, descansá bien entre series.` : `Igualaste tu serie anterior (${d.anterior.reps}${peso}).`);
  }
  if (d.perdidaVelocidadPct !== null) {
    if (d.perdidaVelocidadPct >= 35) out.push("Terminaste muy cerca del fallo: descansá 2 a 3 minutos antes de la siguiente serie.");
    else if (d.perdidaVelocidadPct < 12 && repsMax && reps >= repsMax) out.push("La velocidad casi no cayó: te sobraba fuerza, hay margen para más peso.");
  }
  return out;
}
