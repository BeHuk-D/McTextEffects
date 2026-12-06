import { makeNode } from './nodes.js';

export const STYLE_DEFS = {
  wave: {
    name: 'Волна',
    hint: 'Плавно колышется',
    motion: 'motionWave',
    color: 'single',
    speed: 1,
    strength: 5,
    spread: 2.4,
    color1: '#ffd166',
    controls: { speed: true, strength: true, spread: true }
  },
  bounce: {
    name: 'Прыжки',
    hint: 'Подскакивает и замирает',
    motion: 'motionBounce',
    color: 'single',
    speed: 1.2,
    strength: 6,
    spread: 3.2,
    color1: '#7ee0a8',
    controls: { speed: true, strength: true, spread: true }
  },
  pulse: {
    name: 'Пульс',
    hint: 'Сжимается и раздвигается',
    motion: 'motionPulse',
    color: 'pulse',
    speed: 1,
    strength: 3,
    spread: 0,
    color1: '#ffd166',
    color2: '#ff7a45',
    controls: { speed: true, strength: true, spread: false }
  },
  float: {
    name: 'Парение',
    hint: 'Медленно покачивается',
    motion: 'motionFloat',
    color: 'pulse',
    speed: 0.45,
    strength: 3,
    spread: 0.6,
    color1: '#8fd3ff',
    color2: '#c39bff',
    controls: { speed: true, strength: true, spread: true }
  },
  shake: {
    name: 'Дрожание',
    hint: 'Мелко трясётся',
    motion: 'motionShake',
    color: 'single',
    speed: 1.5,
    strength: 2,
    spread: 0.5,
    color1: '#f28b82',
    controls: { speed: true, strength: true, spread: true }
  },
  glitch: {
    name: 'Глитч',
    hint: 'Резко дёргается',
    motion: 'motionGlitch',
    color: 'single',
    speed: 1,
    strength: 2,
    spread: 0.2,
    color1: '#7de2ff',
    controls: { speed: true, strength: true, spread: true }
  },
  rainbow: {
    name: 'Радуга',
    hint: 'Переливается цветами',
    motion: null,
    color: 'rainbow',
    speed: 1,
    strength: 0,
    spread: 0,
    controls: { speed: true, strength: false, spread: false }
  },
  gradient: {
    name: 'Градиент',
    hint: 'Два цвета по высоте',
    motion: null,
    color: 'gradient',
    speed: 1,
    strength: 0,
    spread: 0,
    color1: '#ffd166',
    color2: '#ff5c8a',
    controls: { speed: false, strength: false, spread: false }
  },
  blink: {
    name: 'Мерцание',
    hint: 'Плавно гаснет и загорается',
    motion: null,
    color: 'fade',
    speed: 0.8,
    strength: 0,
    spread: 0,
    controls: { speed: true, strength: false, spread: false }
  }
};

export const STYLE_ORDER = ['wave', 'bounce', 'pulse', 'float', 'shake', 'glitch', 'rainbow', 'gradient', 'blink'];

export const DEFAULT_STANDARD = {
  style: 'wave',
  speed: 1,
  strength: 5,
  spread: 2.4,
  color1: '#ffd166',
  color2: '#ff7a45'
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function sanitizeStandard(raw) {
  const out = { ...DEFAULT_STANDARD };
  if (!raw || typeof raw !== 'object') return out;
  if (STYLE_DEFS[raw.style]) out.style = raw.style;
  if (Number.isFinite(Number(raw.speed))) out.speed = clamp(Number(raw.speed), 0.1, 4);
  if (Number.isFinite(Number(raw.strength))) out.strength = clamp(Number(raw.strength), 0, 16);
  if (Number.isFinite(Number(raw.spread))) out.spread = clamp(Number(raw.spread), 0, 10);
  if (/^#[0-9a-f]{6}$/i.test(raw.color1 || '')) out.color1 = raw.color1.toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(raw.color2 || '')) out.color2 = raw.color2.toLowerCase();
  return out;
}

export function standardPatch(styleId) {
  const def = STYLE_DEFS[styleId];
  if (!def) return {};
  return {
    style: styleId,
    speed: def.speed,
    strength: def.strength,
    spread: def.spread,
    color1: def.color1 || DEFAULT_STANDARD.color1,
    color2: def.color2 || DEFAULT_STANDARD.color2
  };
}

export function standardToGraph(standard) {
  const def = STYLE_DEFS[standard.style] || STYLE_DEFS.wave;
  const nodes = [];
  const edges = [];
  let id = 1;
  const add = (type, x, y, settings, values) => {
    const node = makeNode(type, x, y, settings, values, id++);
    nodes.push(node);
    return node;
  };

  const motionValues = {
    speed: standard.speed,
    amount: standard.strength,
    spread: standard.spread
  };
  const motion = def.motion ? add(def.motion, 80, 90, {}, motionValues) : null;

  let color = null;
  let fade = null;
  if (def.color === 'single') {
    color = add('colorTint', 80, 330, { color: standard.color1, alpha: 1 });
  } else if (def.color === 'pulse') {
    color = add('colorPulse', 80, 330, { color1: standard.color1, color2: standard.color2 }, { speed: standard.speed });
  } else if (def.color === 'rainbow') {
    color = add('colorRainbow', 80, 330, {}, { speed: standard.speed });
  } else if (def.color === 'gradient') {
    color = add('colorGradient', 80, 330, { color1: standard.color1, color2: standard.color2 });
  } else if (def.color === 'fade') {
    fade = add('colorFade', 380, 330, {}, { speed: standard.speed });
  }

  const out = add('output', 720, 190);
  if (motion) edges.push({ from: { node: motion.id, port: 'out' }, to: { node: out.id, port: 'offset' } });
  if (fade) {
    if (color) edges.push({ from: { node: color.id, port: 'out' }, to: { node: fade.id, port: 'c' } });
    edges.push({ from: { node: fade.id, port: 'out' }, to: { node: out.id, port: 'color' } });
  } else if (color) {
    edges.push({ from: { node: color.id, port: 'out' }, to: { node: out.id, port: 'color' } });
  }
  return { nodes, edges, nextId: id };
}
