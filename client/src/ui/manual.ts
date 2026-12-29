/** How to play, for the device in hand. Shown in the menu, so the game itself needs no instructions on screen. */
export interface Chapter {
  readonly title: string
  /** What to use, and what it does. */
  readonly lines: readonly (readonly [string, string])[]
}

const TOUCH: readonly Chapter[] = [
  {
    title: 'A pie',
    lines: [
      ['Pulgar izquierdo', 'Apoyalo en cualquier lugar de la mitad izquierda y movelo: caminás. Llevalo hasta el borde del círculo y corrés.'],
      ['Deslizar la pantalla', 'Mirás alrededor. Con dos dedos acercás o alejás la cámara.'],
      ['⤒', 'Saltar, o trepar si hay algo adelante. En el agua, subir.'],
      ['Minimapa', 'Tocalo para ver toda la ciudad.'],
    ],
  },
  {
    title: 'Peleas y herramientas',
    lines: [
      ['👊', 'Piñas y patadas. En el agua, mantenelo para bucear.'],
      ['🛡', 'Mantenelo para cubrirte. Junto con ⤒, esquivás.'],
      ['Botón con lo que llevás en la mano', 'Tocalo y elegí: manos, revólver, cuchillo o aerosoles.'],
      ['FUEGO', 'Un toque le tira al que tenés adelante. Mantenelo para apuntar, arrastrá para mover la mira y soltá para disparar.'],
      ['PINTAR', 'Mantenelo cerca de una pared y arrastrá para dibujar.'],
    ],
  },
  {
    title: 'Autos, motos y bicis',
    lines: [
      ['Subir / Bajar', 'Aparece cuando estás al lado de un vehículo. Sirve con cualquiera, aunque tenga conductor.'],
      ['📱 Inclinar el celu', 'Doblás como con un volante. Con el pulgar derecho acelerás y con el izquierdo frenás o vas marcha atrás.'],
      ['🕹 Joystick', 'Arriba acelera, abajo frena o va marcha atrás, y a los lados dobla.'],
      ['Freno de mano', 'Bloquea atrás: mantenelo en una curva para derrapar.'],
      ['Cámara', 'Cambia entre la vista de atrás y la aérea.'],
      ['📻', 'Pasa a la radio siguiente. La última posición la apaga.'],
    ],
  },
  {
    title: 'Paramotor',
    lines: [
      ['Volar', 'Aparece al lado del paramotor. Joystick arriba para correr hasta despegar.'],
      ['En el aire', 'Arriba da gas, abajo frena y a los lados gira. «Picar» baja rápido.'],
    ],
  },
]

const KEYS: readonly Chapter[] = [
  {
    title: 'A pie',
    lines: [
      ['W A S D', 'Caminar. Con Shift, correr.'],
      ['Mouse', 'Hacé clic en el juego para mirar con el mouse, o arrastrá. La rueda acerca y aleja. Esc suelta el mouse.'],
      ['Espacio', 'Saltar, o trepar si hay algo adelante.'],
      ['C', 'Sacarse o ponerse la camiseta.'],
      ['M', 'Mapa de toda la ciudad.'],
    ],
  },
  {
    title: 'Peleas y herramientas',
    lines: [
      ['F o clic', 'Piñas y patadas. En el agua, mantenelo para bucear.'],
      ['X o clic derecho', 'Cubrirse. Junto con Espacio, esquivás.'],
      ['1 a 5, o Q', 'Manos, revólver, cuchillo y aerosoles.'],
      ['Clic y clic derecho', 'Con el revólver, disparar y apuntar. R lo recarga. Con el aerosol, mantené el clic para pintar.'],
    ],
  },
  {
    title: 'Autos, motos y bicis',
    lines: [
      ['E', 'Subir o bajar de cualquier vehículo, aunque tenga conductor. En marcha, te tirás.'],
      ['W y S', 'Acelerar, y frenar o ir marcha atrás.'],
      ['A y D', 'Doblar.'],
      ['Espacio', 'Freno de mano: mantenelo en una curva para derrapar.'],
      ['Shift', 'En moto, levantar una rueda. En bici, pedalear más fuerte.'],
      ['V', 'Cámara aérea.'],
      ['R y T', 'Radio siguiente y anterior.'],
    ],
  },
  {
    title: 'Paramotor',
    lines: [
      ['E', 'Ponértelo o sacártelo. Mantené W para correr hasta despegar.'],
      ['En el aire', 'W da gas, S frena, A y D giran y Shift baja rápido.'],
    ],
  },
]

const CITY: Chapter = {
  title: 'La ciudad',
  lines: [
    ['Colores', 'Importan los que llevás puestos: cada barrio es de alguien.'],
    ['Estrellas', 'Son las ganas que te tiene la policía. Que no te vean por un rato y se apagan.'],
    ['Hora y clima', 'Son los de Rosario en este momento.'],
  ],
}

export const manual = (touch: boolean): readonly Chapter[] => [...(touch ? TOUCH : KEYS), CITY]
