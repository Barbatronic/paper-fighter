/** Tout ce qui se règle dans le jeu. Les durées de combat sont en battements : 60 par seconde. */
export const RULES = {
  /** Manches à gagner pour remporter la partie. */
  winsNeeded: 3,
  roundSeconds: 45,
  fighterSeconds: 75,
  weaponSeconds: 35,
  /** Vie en plus, en morceaux de scotch, pour chaque manche de retard. */
  tape: 6,
  health: 100,

  walk: 5.4,
  jump: 17.5,
  gravity: 0.88,
  /** Un coup paré ne fait plus que cette part des dégâts. */
  guardLeak: 0.2,
  /** Rayon, en pixels, d'un poing ou d'un pied. */
  fist: 24,

  /** Mains nues : le coup rapide, puis le coup lourd (un coup de pied) qui perce la garde. */
  bare: { quick: { windup: 5, active: 5, recover: 10, damage: 6 }, heavy: { windup: 14, active: 5, recover: 18, damage: 10 } },
  /** Une arme va de « plume » (peu de crayon) à « enclume » (beaucoup de crayon). */
  weapon: {
    quick: { light: { windup: 9, active: 6, recover: 14, damage: 8 }, massive: { windup: 21, active: 8, recover: 28, damage: 21 } },
    heavy: { light: { windup: 17, active: 6, recover: 20, damage: 12 }, massive: { windup: 30, active: 7, recover: 32, damage: 27 } },
    /** Après un coup, l'arme se redessine : tant qu'elle n'est pas finie, on ne donne que des coups de pied. */
    reload: { light: 40, massive: 110 },
    /** Longueur de crayon pour une enclume. */
    massiveInk: 3600,
    /** Part de vitesse perdue avec une enclume en main. */
    drag: 0.25,
  },

  /** Longueur de crayon disponible par feuille. */
  ink: { fighter: 16000, weapon: 4500, /** Le bout de crayon laissé au perdant : une arme courte et légère. */ stub: 380 },
} as const;

/** Le terrain, en pixels du décor. */
export const ARENA = { width: 1280, height: 720, ground: 596, margin: 90 } as const;
