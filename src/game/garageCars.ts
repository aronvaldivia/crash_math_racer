export interface GarageCarSpec {
  id: string;
  name: string;
  tagline: string;
  badges: [string, string, string];
  defaultColorHex: number;
  defaultColorCss: string;
  maxHp: number;
  displayTopKmh: number;
  // Gameplay multipliers (balanced around 1.0)
  speedMult: number;
  accelMult: number;
  turnMult: number;
  // 0..10 visual bars matching showroom spec column
  stats: {
    speed: number;
    accel: number;
    handling: number;
    durability: number;
    grip: number;
    braking: number;
  };
  wingStyle: 'ducktail' | 'gt' | 'heavy' | 'aero' | 'drift';
}

export const GARAGE_CARS: GarageCarSpec[] = [
  {
    id: 'apex-gtr',
    name: 'APEX GT-R',
    tagline: 'Equilibrio total entre velocidad punta y empuje',
    badges: ['SUPER', 'RC 354', 'AWD'],
    defaultColorHex: 0xf97316,
    defaultColorCss: '#fb923c',
    maxHp: 160,
    displayTopKmh: 223,
    speedMult: 1.0,
    accelMult: 1.0,
    turnMult: 1.0,
    stats: {
      speed: 8.2,
      accel: 7.8,
      handling: 7.6,
      durability: 7.4,
      grip: 7.5,
      braking: 7.8,
    },
    wingStyle: 'gt',
  },
  {
    id: 'viper-aero',
    name: 'VIPER AERO',
    tagline: 'Chasis ultraligero con alerón de alta carga',
    badges: ['PRO', 'AERO', 'RWD'],
    defaultColorHex: 0x15803d,
    defaultColorCss: '#22c55e',
    maxHp: 145,
    displayTopKmh: 236,
    speedMult: 1.06,
    accelMult: 1.04,
    turnMult: 1.05,
    stats: {
      speed: 9.4,
      accel: 8.4,
      handling: 8.5,
      durability: 6.1,
      grip: 8.2,
      braking: 8.0,
    },
    wingStyle: 'aero',
  },
  {
    id: 'titan-ram',
    name: 'TITAN HEAVY',
    tagline: 'Blindaje reforzado ideal para choques y Derby',
    badges: ['HEAVY', 'V8', '4X4'],
    defaultColorHex: 0x1d4ed8,
    defaultColorCss: '#3b82f6',
    maxHp: 195,
    displayTopKmh: 212,
    speedMult: 0.96,
    accelMult: 0.94,
    turnMult: 0.94,
    stats: {
      speed: 7.1,
      accel: 6.9,
      handling: 6.6,
      durability: 9.6,
      grip: 7.8,
      braking: 7.2,
    },
    wingStyle: 'heavy',
  },
  {
    id: 'volt-sprint',
    name: 'VOLT SPRINT',
    tagline: 'Aceleración eléctrica instantánea en salidas',
    badges: ['EV', 'TURBO', 'AWD'],
    defaultColorHex: 0x0284c7,
    defaultColorCss: '#38bdf8',
    maxHp: 155,
    displayTopKmh: 227,
    speedMult: 1.02,
    accelMult: 1.12,
    turnMult: 1.02,
    stats: {
      speed: 8.5,
      accel: 9.6,
      handling: 8.0,
      durability: 7.0,
      grip: 8.4,
      braking: 8.8,
    },
    wingStyle: 'ducktail',
  },
  {
    id: 'nova-drift',
    name: 'NOVA DRIFT',
    tagline: 'Dirección ágil y derrapes largos sin perder ritmo',
    badges: ['DRIFT', 'SPEC-R', 'RWD'],
    defaultColorHex: 0xb91c1c,
    defaultColorCss: '#ef4444',
    maxHp: 165,
    displayTopKmh: 221,
    speedMult: 0.99,
    accelMult: 1.03,
    turnMult: 1.12,
    stats: {
      speed: 8.0,
      accel: 8.2,
      handling: 9.5,
      durability: 7.6,
      grip: 9.1,
      braking: 8.5,
    },
    wingStyle: 'drift',
  },
];

export function getGarageCarById(id: string): GarageCarSpec {
  return GARAGE_CARS.find((c) => c.id === id) ?? GARAGE_CARS[0];
}
