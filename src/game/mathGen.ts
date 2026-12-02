import type { MathCard, PowerType } from './types.ts';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface GeneratedOp {
  question: string;
  answer: number;
  opSymbol: '+' | '-' | '×' | '÷';
}

function generateOperation(kind: 'add' | 'sub' | 'mul' | 'div'): GeneratedOp {
  if (kind === 'add') {
    const a = randInt(12, 58);
    const b = randInt(8, 39);
    return { question: `${a} + ${b}`, answer: a + b, opSymbol: '+' };
  }
  if (kind === 'sub') {
    const b = randInt(9, 34);
    const ans = randInt(11, 55);
    const a = ans + b;
    return { question: `${a} - ${b}`, answer: ans, opSymbol: '-' };
  }
  if (kind === 'mul') {
    const a = randInt(3, 12);
    const b = randInt(3, 11);
    return { question: `${a} × ${b}`, answer: a * b, opSymbol: '×' };
  }
  // Exact division only
  const divisor = randInt(3, 11);
  const quotient = randInt(3, 12);
  const dividend = divisor * quotient;
  return { question: `${dividend} ÷ ${divisor}`, answer: quotient, opSymbol: '÷' };
}

function generateChoices(answer: number): number[] {
  const set = new Set<number>([answer]);
  const offsets = [-10, -4, -3, -2, -1, 1, 2, 3, 4, 10];
  let safety = 0;
  while (set.size < 3 && safety < 40) {
    safety++;
    const off = offsets[randInt(0, offsets.length - 1)];
    const candidate = answer + off;
    if (candidate > 0 && candidate !== answer) {
      set.add(candidate);
    }
  }
  while (set.size < 3) {
    set.add(answer + set.size + 1);
  }
  return shuffle(Array.from(set));
}

export const POWER_META: Record<
  PowerType,
  { title: string; short: string; subtitle: string; accentColor: string }
> = {
  nitro: {
    title: 'NITRO TURBO',
    short: 'NITRO',
    subtitle: '+65% Velocidad (5s)',
    accentColor: '#38bdf8',
  },
  shield: {
    title: 'EMBESTIDA TITAN',
    short: 'ESCUDO',
    subtitle: 'Escudo + 2.2x Daño (6s)',
    accentColor: '#f59e0b',
  },
  repair: {
    title: 'REPARACIÓN',
    short: '+60 HP',
    subtitle: '+60 HP al instante',
    accentColor: '#22c55e',
  },
  torpedo: {
    title: 'TORPEDO',
    short: 'TORPEDO',
    subtitle: 'Explota y lentea -30% (1s)',
    accentColor: '#fb7185',
  },
  fire: {
    title: 'PRENDER FUEGO',
    short: 'FUEGO',
    subtitle: 'Quema y golpea costados (6s)',
    accentColor: '#f97316',
  },
  blink: {
    title: 'SALTO BLINK',
    short: 'BLINK',
    subtitle: 'Salta sobre 3 carros y esquiva',
    accentColor: '#c084fc',
  },
  meteor: {
    title: 'METEORO GLOBAL',
    short: 'METEORO',
    subtitle: 'Clic en minimapa · cae en 2.0s',
    accentColor: '#ef4444',
  },
  thunder: {
    title: 'TRUENO GLOBAL',
    short: 'TRUENO',
    subtitle: 'Clic en minimapa · rayo -30% en 1.5s',
    accentColor: '#eab308',
  },
};

export function generateRandomPowerPack(
  count = 3,
  existing: PowerType[] = []
): PowerType[] {
  const powers: PowerType[] = [
    'nitro',
    'shield',
    'repair',
    'torpedo',
    'fire',
    'blink',
    'meteor',
    'thunder',
  ];
  const counts: Record<PowerType, number> = {
    nitro: 0,
    shield: 0,
    repair: 0,
    torpedo: 0,
    fire: 0,
    blink: 0,
    meteor: 0,
    thunder: 0,
  };
  for (let i = 0; i < existing.length; i++) {
    counts[existing[i]] += 1;
  }

  const pack: PowerType[] = [];
  for (let i = 0; i < count; i++) {
    const eligible = powers.filter((p) => {
      const maxAllowed = p === 'nitro' ? 1 : 2;
      return counts[p] < maxAllowed;
    });
    const picked = eligible[randInt(0, eligible.length - 1)];
    counts[picked] += 1;
    pack.push(picked);
  }
  return pack;
}

export function generateSingleMathCard(): MathCard {
  const ops: Array<'add' | 'sub' | 'mul' | 'div'> = ['add', 'sub', 'mul', 'div'];
  const op = generateOperation(ops[randInt(0, ops.length - 1)]);
  return {
    powerType: 'nitro',
    title: 'PACK x3 PODERES',
    subtitle: '3 poderes aleatorios',
    accentColor: '#38bdf8',
    question: op.question,
    answer: op.answer,
    choices: generateChoices(op.answer),
    opSymbol: op.opSymbol,
  };
}
