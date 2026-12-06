export const TYPE_RANK = { float: 1, vec2: 2, vec4: 3 };
export const TYPE_COLORS = { float: '#d8b06a', vec2: '#8fbfa0', vec4: '#c58bd8' };
export const NODE_CATEGORIES = ['Движение', 'Цвет', 'Входы', 'Значения', 'Параметры', 'Математика', 'Векторы', 'Спец'];

export function typeLabel(type) {
  if (type === 'vec2') return 'вектор';
  if (type === 'vec4') return 'цвет';
  if (type === 'float') return 'число';
  return 'тип не определён';
}

const RESERVED = new Set([
  'void', 'float', 'int', 'uint', 'bool', 'vec2', 'vec3', 'vec4', 'ivec2', 'ivec3', 'ivec4',
  'mat2', 'mat3', 'mat4', 'sampler2D', 'if', 'else', 'for', 'while', 'do', 'return', 'break',
  'continue', 'const', 'uniform', 'in', 'out', 'inout', 'true', 'false', 'discard', 'struct',
  'charId', 'corner', 'time', 'isShadow', 'vertexPos', 'offsetPx', 'color', 'colorIn', 'shadowV',
  'GameTime', 'Position', 'UV0', 'Color', 'ProjMat', 'customEffect', 'main',
  'te_hash', 'te_noise', 'te_palette', 'sin', 'cos', 'abs', 'fract', 'floor', 'mod', 'pow', 'max',
  'min', 'clamp', 'mix', 'step', 'smoothstep', 'length', 'texture', 'dot', 'normalize'
]);

export function fmtNum(value) {
  const n = Number(value);
  return (Number.isFinite(n) ? n : 0).toFixed(4);
}

function asType(v, type, title) {
  if (v.type === type) return v.expr;
  if (v.type === 'float') return type + '(' + v.expr + ')';
  throw new Error('«' + title + '»: ' + v.type + ' нельзя привести к ' + type);
}

function binType(a, b, title) {
  if (a.type !== 'float' && b.type !== 'float' && a.type !== b.type) {
    throw new Error('«' + title + '»: ' + a.type + ' и ' + b.type + ' несовместимы');
  }
  return TYPE_RANK[a.type] >= TYPE_RANK[b.type] ? a.type : b.type;
}

function binaryNode(title, op, desc) {
  return {
    title,
    desc,
    cat: 'Математика',
    inputs: [{ n: 'a', def: 0 }, { n: 'b', def: 1 }],
    gen: (v, node, ctx) => {
      const t = binType(v.a, v.b, ctx.title);
      return { type: t, expr: '(' + asType(v.a, t, ctx.title) + ' ' + op + ' ' + asType(v.b, t, ctx.title) + ')' };
    }
  };
}

function unaryNode(title, fn, desc) {
  return {
    title,
    desc,
    cat: 'Математика',
    inputs: [{ n: 'x', def: 0 }],
    gen: (v) => ({ type: v.x.type, expr: fn(v.x.expr) })
  };
}

function callNode(title, fn, desc) {
  return {
    title,
    desc,
    cat: 'Математика',
    inputs: [{ n: 'a', def: 0 }, { n: 'b', def: 1 }],
    gen: (v, node, ctx) => {
      const t = binType(v.a, v.b, ctx.title);
      return { type: t, expr: fn + '(' + asType(v.a, t, ctx.title) + ', ' + asType(v.b, t, ctx.title) + ')' };
    }
  };
}

function motionNode(title, desc, fn, amountDefault = 5) {
  return {
    title,
    desc,
    cat: 'Движение',
    inputs: [
      { n: 'speed', label: 'Скорость', type: 'float', def: 1 },
      { n: 'amount', label: 'Сила', type: 'float', def: amountDefault },
      { n: 'spread', label: 'По буквам', type: 'float', def: 0.8 }
    ],
    gen: (v) => ({ type: 'vec2', expr: fn(v.speed.expr, v.amount.expr, v.spread.expr) })
  };
}

function phase(speed, spread) {
  return '(time * 2400.0 * ' + speed + ' + charId * ' + spread + ')';
}

function colorExpr(hex, alpha = 1) {
  const valid = /^#[0-9a-f]{6}$/i.test(String(hex || ''));
  const n = parseInt(valid ? hex.slice(1) : 'ffffff', 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 'vec4(' + r.toFixed(4) + ', ' + g.toFixed(4) + ', ' + b.toFixed(4) + ', ' + fmtNum(alpha) + ')';
}

export const NODE_DEFS = {
  motionWave: motionNode('Волна', 'Плавное движение вверх и вниз', (s, a, p) =>
    'vec2(0.0, -sin(' + phase(s, p) + ') * ' + a + ')'),
  motionBounce: motionNode('Прыжки', 'Подскок вверх с паузой', (s, a, p) =>
    'vec2(0.0, -max(sin(' + phase(s, p) + '), 0.0) * ' + a + ')'),
  motionFloat: motionNode('Парение', 'Медленное плавное покачивание', (s, a, p) =>
    'vec2(0.0, -sin(' + phase(s, p) + ') * ' + a + ')', 3),
  motionShake: motionNode('Дрожание', 'Случайное мелкое смещение', (s, a, p) => {
    const t = 'floor(time * 2400.0 * ' + s + ' + charId * ' + p + ')';
    const nx = '(fract(sin(dot(vec2(charId, ' + t + '), vec2(12.9898, 78.233))) * 43758.5453) - 0.5)';
    const ny = '(fract(sin(dot(vec2(charId + 31.7, ' + t + ' + 7.3), vec2(12.9898, 78.233))) * 43758.5453) - 0.5)';
    return 'vec2(' + nx + ', ' + ny + ') * ' + a;
  }, 2),
  motionPulse: motionNode('Пульс', 'Буквы раздвигаются и сжимаются', (s, a, p) => {
    const ph = phase(s, p);
    return 'vec2(((corner == 0.0 || corner == 1.0) ? -1.0 : 1.0), ((corner == 0.0 || corner == 3.0) ? -1.0 : 1.0)) * ' + a + ' * (sin(' + ph + ') * 0.5 + 0.5)';
  }, 3),
  motionGlitch: motionNode('Глитч', 'Редкие резкие сдвиги', (s, a, p) => {
    const tick = 'floor(time * 2400.0 * ' + s + ' + charId * ' + p + ')';
    const r = 'fract(sin(' + tick + ' * 12.9898 + charId * 78.233) * 43758.5453)';
    return 'vec2((step(0.72, ' + r + ') * (' + r + ' - 0.5) * ' + a + ' * 3.0), (step(0.86, ' + r + ') * (' + r + ' - 0.5) * ' + a + ' * 1.5))';
  }, 3),

  colorTint: {
    title: 'Один цвет',
    desc: 'Заменить цвет текста',
    cat: 'Цвет',
    settings: [
      { k: 'color', label: 'Цвет', type: 'color', def: '#ffd166' },
      { k: 'alpha', label: 'Альфа', type: 'number', def: 1, min: 0, max: 1, step: 0.01 }
    ],
    gen: (v, node) => ({ type: 'vec4', expr: colorExpr(node.settings.color, node.settings.alpha) })
  },
  colorPulse: {
    title: 'Пульс цвета',
    desc: 'Плавное переливание между двумя цветами',
    cat: 'Цвет',
    settings: [
      { k: 'color1', label: 'Цвет 1', type: 'color', def: '#ffd166' },
      { k: 'color2', label: 'Цвет 2', type: 'color', def: '#ff7a45' }
    ],
    inputs: [{ n: 'speed', label: 'Скорость', type: 'float', def: 1 }],
    gen: (v, node) => ({
      type: 'vec4',
      expr: 'mix(' + colorExpr(node.settings.color1) + ', ' + colorExpr(node.settings.color2) + ', sin(' + phase(v.speed.expr, '0.2') + ') * 0.5 + 0.5)'
    })
  },
  colorRainbow: {
    title: 'Радуга',
    desc: 'Непрерывная смена оттенков',
    cat: 'Цвет',
    inputs: [{ n: 'speed', label: 'Скорость', type: 'float', def: 1 }],
    gen: (v) => {
      const h = '(time * 2400.0 * ' + v.speed.expr + ' * 0.001 + charId * 0.35)';
      return {
        type: 'vec4',
        expr: 'vec4(0.5 + 0.5 * cos(' + h + '), 0.5 + 0.5 * cos(' + h + ' + 2.0944), 0.5 + 0.5 * cos(' + h + ' + 4.1888), 1.0)'
      };
    }
  },
  colorGradient: {
    title: 'Градиент',
    desc: 'Два цвета сверху вниз по букве',
    cat: 'Цвет',
    settings: [
      { k: 'color1', label: 'Сверху', type: 'color', def: '#ffd166' },
      { k: 'color2', label: 'Снизу', type: 'color', def: '#ff5c8a' }
    ],
    gen: (v, node) => ({
      type: 'vec4',
      expr: 'mix(' + colorExpr(node.settings.color1) + ', ' + colorExpr(node.settings.color2) + ', ((corner == 1.0 || corner == 2.0) ? 1.0 : 0.0))'
    })
  },
  colorFade: {
    title: 'Мерцание',
    desc: 'Плавно приглушает цвет',
    cat: 'Цвет',
    inputs: [
      { n: 'c', type: 'vec4', def: 'colorIn' },
      { n: 'speed', label: 'Скорость', type: 'float', def: 1 }
    ],
    gen: (v) => ({
      type: 'vec4',
      expr: 'vec4((' + v.c.expr + ').rgb, (' + v.c.expr + ').a * mix(0.2, 1.0, smoothstep(0.35, 0.65, sin(' + phase(v.speed.expr, '0.0') + ') * 0.5 + 0.5)))'
    })
  },

  inTime: { title: 'Время', desc: 'Игровое время', cat: 'Входы', inputs: [], gen: () => ({ type: 'float', expr: 'time' }) },
  inChar: { title: 'Номер буквы', desc: 'Индекс глифа в строке', cat: 'Входы', inputs: [], gen: () => ({ type: 'float', expr: 'charId' }) },
  inCorner: { title: 'Угол буквы', desc: 'Угол квада, 0–3', cat: 'Входы', inputs: [], gen: () => ({ type: 'float', expr: 'corner' }) },
  inShadow: { title: 'Тень', desc: '1 на проходе тени', cat: 'Входы', inputs: [], gen: () => ({ type: 'float', expr: 'shadowV' }) },
  inPos: { title: 'Позиция', desc: 'Позиция вершины', cat: 'Входы', inputs: [], gen: () => ({ type: 'vec2', expr: 'vertexPos' }) },
  inColor: { title: 'Цвет текста', desc: 'Исходный цвет глифа', cat: 'Входы', inputs: [], gen: () => ({ type: 'vec4', expr: 'colorIn' }) },

  num: {
    title: 'Число',
    desc: 'Постоянное значение',
    cat: 'Значения',
    settings: [{ k: 'value', label: 'Значение', type: 'number', def: 0, step: 0.1 }],
    gen: (v, node) => ({ type: 'float', expr: fmtNum(node.settings.value) })
  },
  vec2c: {
    title: 'Смещение X/Y',
    desc: 'Постоянное смещение в пикселях',
    cat: 'Значения',
    settings: [
      { k: 'x', label: 'X', type: 'number', def: 0, step: 0.1 },
      { k: 'y', label: 'Y', type: 'number', def: 0, step: 0.1 }
    ],
    gen: (v, node) => ({ type: 'vec2', expr: 'vec2(' + fmtNum(node.settings.x) + ', ' + fmtNum(node.settings.y) + ')' })
  },
  colorc: {
    title: 'Цвет',
    desc: 'Постоянный цвет',
    cat: 'Значения',
    settings: [
      { k: 'color', label: 'Цвет', type: 'color', def: '#ffffff' },
      { k: 'alpha', label: 'Альфа', type: 'number', def: 1, min: 0, max: 1, step: 0.01 }
    ],
    gen: (v, node) => ({ type: 'vec4', expr: colorExpr(node.settings.color, node.settings.alpha) })
  },
  param: {
    title: 'Ползунок',
    desc: 'Параметр, который можно крутить в игре',
    cat: 'Параметры',
    settings: [
      { k: 'name', label: 'Имя', type: 'text', def: 'param' },
      { k: 'min', label: 'Мин', type: 'number', def: 0, step: 0.1 },
      { k: 'max', label: 'Макс', type: 'number', def: 10, step: 0.1 }
    ],
    gen: (v, node) => ({ type: 'float', expr: paramMeta(node).name })
  },

  add: binaryNode('Сложить', '+', 'Сложить два числа или вектора'),
  sub: binaryNode('Вычесть', '-', 'Вычесть одно из другого'),
  mul: binaryNode('Умножить', '*', 'Умножить значения'),
  div: binaryNode('Разделить', '/', 'Разделить значения'),
  mod: callNode('Остаток', 'mod', 'Остаток от деления'),
  pow: callNode('Степень', 'pow', 'Возвести в степень'),
  max: callNode('Максимум', 'max', 'Большее из двух'),
  min: callNode('Минимум', 'min', 'Меньшее из двух'),
  sin: unaryNode('Синус', (x) => 'sin(' + x + ')', 'Плавная волна от -1 до 1'),
  cos: unaryNode('Косинус', (x) => 'cos(' + x + ')', 'Плавная волна со сдвигом'),
  abs: unaryNode('Модуль', (x) => 'abs(' + x + ')', 'Убрать знак'),
  fract: unaryNode('Дробная часть', (x) => 'fract(' + x + ')', 'Оставить только дробную часть'),
  floor: unaryNode('Округлить вниз', (x) => 'floor(' + x + ')', 'Отбросить дробную часть'),
  neg: unaryNode('Отрицание', (x) => '(-' + x + ')', 'Поменять знак'),

  clamp: {
    title: 'Ограничить',
    desc: 'Держать значение в диапазоне',
    cat: 'Математика',
    inputs: [{ n: 'x', def: 0 }, { n: 'lo', label: 'мин', type: 'float', def: 0 }, { n: 'hi', label: 'макс', type: 'float', def: 1 }],
    gen: (v) => ({ type: v.x.type, expr: 'clamp(' + v.x.expr + ', ' + v.lo.expr + ', ' + v.hi.expr + ')' })
  },
  mix: {
    title: 'Смешать',
    desc: 'Смешать два значения',
    cat: 'Математика',
    inputs: [{ n: 'a', def: 0 }, { n: 'b', def: 1 }, { n: 't', label: 't', def: 0.5 }],
    gen: (v, node, ctx) => {
      const t = binType(v.a, v.b, ctx.title);
      const amount = v.t.type === 'float' ? v.t.expr : asType(v.t, t, ctx.title);
      return { type: t, expr: 'mix(' + asType(v.a, t, ctx.title) + ', ' + asType(v.b, t, ctx.title) + ', ' + amount + ')' };
    }
  },
  step: {
    title: 'Порог',
    desc: '0 или 1 по порогу',
    cat: 'Математика',
    inputs: [{ n: 'edge', label: 'порог', type: 'float', def: 0.5 }, { n: 'x', def: 0 }],
    gen: (v) => ({ type: v.x.type, expr: 'step(' + v.edge.expr + ', ' + v.x.expr + ')' })
  },
  smoothstep: {
    title: 'Плавный порог',
    desc: 'Мягкий переход между значениями',
    cat: 'Математика',
    inputs: [{ n: 'e0', label: 'от', type: 'float', def: 0 }, { n: 'e1', label: 'до', type: 'float', def: 1 }, { n: 'x', def: 0 }],
    gen: (v) => ({ type: v.x.type, expr: 'smoothstep(' + v.e0.expr + ', ' + v.e1.expr + ', ' + v.x.expr + ')' })
  },
  length: {
    title: 'Длина',
    desc: 'Длина вектора',
    cat: 'Математика',
    inputs: [{ n: 'x', def: 0 }],
    gen: (v) => ({ type: 'float', expr: v.x.type === 'float' ? 'abs(' + v.x.expr + ')' : 'length(' + v.x.expr + ')' })
  },
  select: {
    title: 'Выбор',
    desc: 'Выбрать одно из двух',
    cat: 'Математика',
    inputs: [{ n: 'cond', label: 'условие', type: 'float', def: 0 }, { n: 'a', def: 1 }, { n: 'b', def: 0 }],
    gen: (v, node, ctx) => {
      const t = binType(v.a, v.b, ctx.title);
      return { type: t, expr: 'mix(' + asType(v.b, t, ctx.title) + ', ' + asType(v.a, t, ctx.title) + ', step(0.5, ' + v.cond.expr + '))' };
    }
  },
  remap: {
    title: 'Пересчёт',
    desc: 'Растянуть диапазон',
    cat: 'Математика',
    inputs: [
      { n: 'x', def: 0 },
      { n: 'inMin', label: 'от', type: 'float', def: 0 },
      { n: 'inMax', label: 'до', type: 'float', def: 1 },
      { n: 'outMin', label: 'в от', type: 'float', def: 0 },
      { n: 'outMax', label: 'в до', type: 'float', def: 1 }
    ],
    gen: (v) => ({
      type: 'float',
      expr: '(' + v.outMin.expr + ' + (' + v.x.expr + ' - ' + v.inMin.expr + ') * (' + v.outMax.expr + ' - ' + v.outMin.expr + ') / max(' + v.inMax.expr + ' - ' + v.inMin.expr + ', 0.0001))'
    })
  },

  vx: { title: 'X', desc: 'Взять X из вектора', cat: 'Векторы', inputs: [{ n: 'v', type: 'vec2', def: 'vec2(0.0)' }], gen: (v) => ({ type: 'float', expr: '(' + v.v.expr + ').x' }) },
  vy: { title: 'Y', desc: 'Взять Y из вектора', cat: 'Векторы', inputs: [{ n: 'v', type: 'vec2', def: 'vec2(0.0)' }], gen: (v) => ({ type: 'float', expr: '(' + v.v.expr + ').y' }) },
  vz: { title: 'Z', desc: 'Взять Z из цвета', cat: 'Векторы', inputs: [{ n: 'v', type: 'vec4', def: 'colorIn' }], gen: (v) => ({ type: 'float', expr: '(' + v.v.expr + ').z' }) },
  vw: { title: 'W', desc: 'Взять W из цвета', cat: 'Векторы', inputs: [{ n: 'v', type: 'vec4', def: 'colorIn' }], gen: (v) => ({ type: 'float', expr: '(' + v.v.expr + ').w' }) },
  compose2: {
    title: 'Собрать вектор',
    desc: 'Собрать X/Y в vec2',
    cat: 'Векторы',
    inputs: [{ n: 'x', type: 'float', def: 0 }, { n: 'y', type: 'float', def: 0 }],
    gen: (v) => ({ type: 'vec2', expr: 'vec2(' + v.x.expr + ', ' + v.y.expr + ')' })
  },

  vr: { title: 'R', desc: 'Красный канал', cat: 'Цвет', inputs: [{ n: 'c', type: 'vec4', def: 'colorIn' }], gen: (v) => ({ type: 'float', expr: '(' + v.c.expr + ').r' }) },
  vg: { title: 'G', desc: 'Зелёный канал', cat: 'Цвет', inputs: [{ n: 'c', type: 'vec4', def: 'colorIn' }], gen: (v) => ({ type: 'float', expr: '(' + v.c.expr + ').g' }) },
  vb: { title: 'B', desc: 'Синий канал', cat: 'Цвет', inputs: [{ n: 'c', type: 'vec4', def: 'colorIn' }], gen: (v) => ({ type: 'float', expr: '(' + v.c.expr + ').b' }) },
  va: { title: 'A', desc: 'Альфа-канал', cat: 'Цвет', inputs: [{ n: 'c', type: 'vec4', def: 'colorIn' }], gen: (v) => ({ type: 'float', expr: '(' + v.c.expr + ').a' }) },
  composeColor: {
    title: 'Собрать цвет',
    desc: 'Собрать RGBA',
    cat: 'Цвет',
    inputs: [
      { n: 'r', type: 'float', def: 1 }, { n: 'g', type: 'float', def: 1 },
      { n: 'b', type: 'float', def: 1 }, { n: 'a', type: 'float', def: 1 }
    ],
    gen: (v) => ({ type: 'vec4', expr: 'vec4(' + v.r.expr + ', ' + v.g.expr + ', ' + v.b.expr + ', ' + v.a.expr + ')' })
  },
  colorMix: {
    title: 'Смешать цвета',
    desc: 'Переход между двумя цветами',
    cat: 'Цвет',
    settings: [
      { k: 'color1', label: 'Цвет 1', type: 'color', def: '#ff5c5c' },
      { k: 'color2', label: 'Цвет 2', type: 'color', def: '#5f8fdf' }
    ],
    inputs: [{ n: 't', label: 't', type: 'float', def: 0.5 }],
    gen: (v, node) => ({
      type: 'vec4',
      expr: 'mix(' + colorExpr(node.settings.color1) + ', ' + colorExpr(node.settings.color2) + ', clamp(' + v.t.expr + ', 0.0, 1.0))'
    })
  },
  palette: {
    title: 'Палитра',
    desc: 'Цвета по индексу',
    cat: 'Цвет',
    settings: [{ k: 'colors', label: 'Цвета', type: 'colors', def: ['#ff5c5c', '#5fbf7f', '#5f8fdf', '#e2b455'] }],
    inputs: [{ n: 'index', label: 'индекс', type: 'float', def: 0 }],
    gen: (v, node, ctx) => {
      ctx.helper('palette');
      const colors = node.settings.colors.slice(0, 8);
      while (colors.length < 8) colors.push(colors[colors.length - 1] || '#ffffff');
      const args = colors.map((c) => colorExpr(c)).join(', ');
      return { type: 'vec4', expr: 'te_palette(' + v.index.expr + ', ' + args + ')' };
    }
  },
  setAlpha: {
    title: 'Прозрачность',
    desc: 'Заменить альфу',
    cat: 'Цвет',
    inputs: [{ n: 'c', type: 'vec4', def: 'colorIn' }, { n: 'a', label: 'альфа', type: 'float', def: 1 }],
    gen: (v) => ({ type: 'vec4', expr: 'vec4((' + v.c.expr + ').rgb, ' + v.a.expr + ')' })
  },

  phase: {
    title: 'Фаза',
    desc: 'Скорость и разброс по буквам',
    cat: 'Спец',
    inputs: [
      { n: 'time', label: 'время', type: 'float', def: 0 },
      { n: 'index', label: 'индекс', type: 'float', def: 0 },
      { n: 'speed', label: 'скорость', type: 'float', def: 1 },
      { n: 'spread', label: 'разброс', type: 'float', def: 1 }
    ],
    gen: (v) => ({
      type: 'float',
      expr: '(' + v.time.expr + ' * ' + v.speed.expr + ' * 1000.0 + ' + v.index.expr + ' * ' + v.spread.expr + ')'
    })
  },
  random: {
    title: 'Случайное',
    desc: 'Случайное число от 0 до 1',
    cat: 'Спец',
    inputs: [{ n: 'seed', label: 'зерно', type: 'vec2', def: 'vec2(0.0)' }],
    gen: (v, node, ctx) => {
      ctx.helper('hash');
      return { type: 'float', expr: 'te_hash(' + v.seed.expr + ')' };
    }
  },
  noise: {
    title: 'Шум',
    desc: 'Плавное случайное значение',
    cat: 'Спец',
    inputs: [{ n: 'x', def: 0 }],
    gen: (v, node, ctx) => {
      ctx.helper('noise');
      return { type: 'float', expr: 'te_noise(' + v.x.expr + ')' };
    }
  },

  output: {
    title: 'Выход',
    desc: 'Смещение и цвет текста',
    cat: '',
    inputs: [
      { n: 'offset', label: 'Смещение', type: 'vec2', def: 'vec2(0.0)', relax: true },
      { n: 'color', label: 'Цвет', type: 'vec4', def: 'colorIn', relax: true }
    ]
  }
};

export const GRAPH_HELPERS = {
  hash: 'float te_hash(vec2 p) {\n    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);\n}',
  noise: 'float te_noise(float x) {\n    float i = floor(x);\n    float f = fract(x);\n    return mix(te_hash(vec2(i, 0.0)), te_hash(vec2(i + 1.0, 0.0)), smoothstep(0.0, 1.0, f));\n}',
  palette: 'vec4 te_palette(float i, vec4 c0, vec4 c1, vec4 c2, vec4 c3, vec4 c4, vec4 c5, vec4 c6, vec4 c7) {\n    int n = int(mod(floor(i + 0.5), 8.0));\n    if (n == 0) return c0;\n    if (n == 1) return c1;\n    if (n == 2) return c2;\n    if (n == 3) return c3;\n    if (n == 4) return c4;\n    if (n == 5) return c5;\n    if (n == 6) return c6;\n    return c7;\n}'
};

export function sanitizeParamName(raw) {
  let name = String(raw == null ? '' : raw).trim().replace(/[^A-Za-z0-9_]/g, '_');
  if (!name) name = 'param';
  if (/^[0-9]/.test(name)) name = 'p_' + name;
  if (RESERVED.has(name) || /^n\d+$/.test(name)) name = 'p_' + name;
  return name;
}

export function paramMeta(node) {
  const name = sanitizeParamName(node.settings.name);
  let min = Number(node.settings.min);
  let max = Number(node.settings.max);
  if (!Number.isFinite(min)) min = 0;
  if (!Number.isFinite(max)) max = 10;
  if (max < min) {
    const t = min;
    min = max;
    max = t;
  }
  if (max - min < 0.000001) max = min + 1;
  return { name, min, max };
}

export function nodeDefaults(type) {
  const def = NODE_DEFS[type];
  const settings = {};
  for (const s of def.settings || []) {
    settings[s.k] = s.type === 'colors' ? (s.def || ['#ffffff']).slice() : s.def;
  }
  const values = {};
  for (const inp of def.inputs || []) {
    if (!inp.type || inp.type === 'float') values[inp.n] = inp.def == null ? 0 : inp.def;
  }
  return { settings, values };
}

export function makeNode(type, x, y, settings, values, id) {
  const base = nodeDefaults(type);
  return {
    id,
    type,
    x,
    y,
    settings: Object.assign(base.settings, settings || {}),
    values: Object.assign(base.values, values || {})
  };
}

export function uniqueParamName(nodes) {
  const taken = new Set(nodes.filter((n) => n.type === 'param').map((n) => sanitizeParamName(n.settings.name)));
  if (!taken.has('param')) return 'param';
  let i = 2;
  while (taken.has('param' + i)) i++;
  return 'param' + i;
}

export function reaches(fromId, toId, edgeList) {
  const stack = [fromId];
  const seen = new Set();
  while (stack.length) {
    const id = stack.pop();
    if (id === toId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const e of edgeList) if (e.from.node === id) stack.push(e.to.node);
  }
  return false;
}

function buildGraph(spec) {
  const nodes = [];
  const edges = [];
  let id = 1;
  const add = (type, x, y, settings, values) => {
    const node = makeNode(type, x, y, settings, values, id++);
    nodes.push(node);
    return node;
  };
  const link = (from, to, port) => {
    edges.push({ from: { node: from.id, port: 'out' }, to: { node: to.id, port } });
  };
  const motion = spec.motion ? add(spec.motion, 70, 70, {}, spec.motionValues) : null;
  const color = spec.color ? add(spec.color, 70, 280, spec.colorSettings || {}) : null;
  const fade = spec.fade ? add('colorFade', 360, 280, {}, spec.fadeValues) : null;
  const out = add('output', 650, 150);
  if (motion) link(motion, out, 'offset');
  if (fade) {
    if (color) link(color, fade, 'c');
    link(fade, out, 'color');
  } else if (color) {
    link(color, out, 'color');
  }
  return { nodes, edges, nextId: id };
}

export const GRAPH_PRESETS = [
  {
    id: 'wave',
    name: 'Волна',
    build: () => buildGraph({
      motion: 'motionWave',
      motionValues: { speed: 1, amount: 5, spread: 2.4 },
      color: 'colorTint',
      colorSettings: { color: '#ffd166', alpha: 1 }
    })
  },
  {
    id: 'bounce',
    name: 'Прыжки',
    build: () => buildGraph({
      motion: 'motionBounce',
      motionValues: { speed: 1.2, amount: 6, spread: 3.2 },
      color: 'colorTint',
      colorSettings: { color: '#7ee0a8', alpha: 1 }
    })
  },
  {
    id: 'pulse',
    name: 'Пульс',
    build: () => buildGraph({
      motion: 'motionPulse',
      motionValues: { speed: 1, amount: 3, spread: 0 },
      color: 'colorPulse',
      colorSettings: { color1: '#ffd166', color2: '#ff7a45' },
      fadeValues: { speed: 1 }
    })
  },
  {
    id: 'rainbow',
    name: 'Радуга',
    build: () => buildGraph({
      color: 'colorRainbow',
      colorSettings: {}
    })
  },
  {
    id: 'gradient',
    name: 'Градиент',
    build: () => buildGraph({
      color: 'colorGradient',
      colorSettings: { color1: '#ffd166', color2: '#ff5c8a' }
    })
  },
  {
    id: 'shake',
    name: 'Дрожание',
    build: () => buildGraph({
      motion: 'motionShake',
      motionValues: { speed: 1.5, amount: 2, spread: 0.5 },
      color: 'colorTint',
      colorSettings: { color: '#f28b82', alpha: 1 }
    })
  },
  {
    id: 'float',
    name: 'Парение',
    build: () => buildGraph({
      motion: 'motionFloat',
      motionValues: { speed: 0.45, amount: 3, spread: 0.6 },
      color: 'colorPulse',
      colorSettings: { color1: '#8fd3ff', color2: '#c39bff' }
    })
  },
  {
    id: 'blink',
    name: 'Мерцание',
    build: () => buildGraph({
      fade: true,
      fadeValues: { speed: 0.8 }
    })
  },
  {
    id: 'glitch',
    name: 'Глитч',
    build: () => buildGraph({
      motion: 'motionGlitch',
      motionValues: { speed: 1, amount: 2, spread: 0.2 },
      color: 'colorTint',
      colorSettings: { color: '#7de2ff', alpha: 1 }
    })
  }
];

export function presetGraph(id) {
  const preset = GRAPH_PRESETS.find((p) => p.id === id) || GRAPH_PRESETS[0];
  return preset.build();
}

export function defaultGraph() {
  return presetGraph('wave');
}

export function sanitizeGraph(raw) {
  if (!raw || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return null;
  const nodes = [];
  const ids = new Set();
  let nextId = 1;
  for (const item of raw.nodes) {
    if (!item || typeof item !== 'object' || !Object.prototype.hasOwnProperty.call(NODE_DEFS, item.type)) continue;
    const id = Math.floor(Number(item.id));
    if (!Number.isFinite(id) || ids.has(id)) continue;
    ids.add(id);
    nextId = Math.max(nextId, id + 1);
    const base = nodeDefaults(item.type);
    const node = {
      id,
      type: item.type,
      x: Number.isFinite(item.x) ? item.x : 40,
      y: Number.isFinite(item.y) ? item.y : 40,
      settings: base.settings,
      values: base.values
    };
    if (item.settings && typeof item.settings === 'object') {
      for (const s of NODE_DEFS[item.type].settings || []) {
        const val = item.settings[s.k];
        if (s.type === 'number') {
          if (Number.isFinite(Number(val))) node.settings[s.k] = Number(val);
        } else if (s.type === 'color') {
          if (typeof val === 'string' && /^#[0-9a-f]{6}$/i.test(val)) node.settings[s.k] = val.toLowerCase();
        } else if (s.type === 'colors') {
          if (Array.isArray(val)) {
            const list = val.filter((c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 8).map((c) => c.toLowerCase());
            if (list.length) node.settings[s.k] = list;
          }
        } else if (typeof val === 'string' && val) {
          node.settings[s.k] = val;
        }
      }
    }
    if (item.values && typeof item.values === 'object') {
      for (const inp of NODE_DEFS[item.type].inputs || []) {
        if (inp.type && inp.type !== 'float') continue;
        const val = item.values[inp.n];
        if (Number.isFinite(Number(val))) node.values[inp.n] = Number(val);
      }
    }
    if (node.type === 'param') node.settings.name = sanitizeParamName(node.settings.name);
    nodes.push(node);
  }
  if (!nodes.length) return null;

  const outputs = nodes.filter((n) => n.type === 'output');
  const output = outputs[0];
  if (!output) nodes.push(makeNode('output', 650, 150, {}, {}, nextId++));
  for (const extra of outputs.slice(1)) nodes.splice(nodes.indexOf(extra), 1);

  const edges = [];
  const occupied = new Set();
  for (const e of raw.edges) {
    if (!e || !e.from || !e.to) continue;
    const from = nodes.find((n) => n.id === Number(e.from.node));
    const to = nodes.find((n) => n.id === Number(e.to.node));
    if (!from || !to || from.type === 'output' || from.id === to.id) continue;
    const port = String(e.to.port || '');
    if (!(NODE_DEFS[to.type].inputs || []).some((inp) => inp.n === port)) continue;
    const key = to.id + ':' + port;
    if (occupied.has(key)) continue;
    if (reaches(to.id, from.id, edges)) continue;
    occupied.add(key);
    edges.push({ from: { node: from.id, port: 'out' }, to: { node: to.id, port } });
  }
  return { nodes, edges, nextId };
}

export function generateGraphCode(nodes, edges) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const output = nodes.find((n) => n.type === 'output');
  if (!output) throw new Error('Нет узла «Выход».');
  const incoming = new Map();
  for (const e of edges) {
    if (!byId.has(e.from.node) || !byId.has(e.to.node)) continue;
    if (!incoming.has(e.to.node)) incoming.set(e.to.node, []);
    incoming.get(e.to.node).push(e);
  }
  const marks = new Map();
  const order = [];
  const visit = (node) => {
    const mark = marks.get(node.id);
    if (mark === 2) return;
    if (mark === 1) throw new Error('В графе есть цикл.');
    marks.set(node.id, 1);
    for (const e of incoming.get(node.id) || []) {
      const src = byId.get(e.from.node);
      if (src) visit(src);
    }
    marks.set(node.id, 2);
    order.push(node);
  };
  visit(output);

  const resolved = new Map();
  const helpers = new Set();
  const inputValue = (node, inp) => {
    const def = NODE_DEFS[node.type];
    const edge = (incoming.get(node.id) || []).find((e) => e.to.port === inp.n);
    if (edge) {
      const src = resolved.get(edge.from.node);
      if (!src) throw new Error('«' + def.title + '»: нет значения на входе «' + (inp.label || inp.n) + '».');
      if (inp.type && src.type !== inp.type) {
        if (inp.relax && src.type === 'float' && inp.type === 'vec2') return { type: 'vec2', expr: 'vec2(' + src.expr + ')' };
        if (inp.relax && src.type === 'float' && inp.type === 'vec4') return { type: 'vec4', expr: 'vec4(vec3(' + src.expr + '), 1.0)' };
        throw new Error('«' + def.title + '»: на входе «' + (inp.label || inp.n) + '» нужен ' + inp.type + ', пришёл ' + src.type + '.');
      }
      return src;
    }
    if (inp.type === 'vec2') return { type: 'vec2', expr: inp.def || 'vec2(0.0)' };
    if (inp.type === 'vec4') return { type: 'vec4', expr: inp.def || 'vec4(1.0)' };
    const raw = node.values ? node.values[inp.n] : undefined;
    return { type: 'float', expr: fmtNum(raw === undefined ? inp.def : raw) };
  };

  const defs = [];
  let counter = 1;
  for (const node of order) {
    if (node.type === 'output') continue;
    const def = NODE_DEFS[node.type];
    if (!def) throw new Error('Неизвестный узел: ' + node.type);
    const vals = {};
    for (const inp of def.inputs || []) vals[inp.n] = inputValue(node, inp);
    const ctx = {
      title: def.title,
      helper: (name) => {
        helpers.add(name);
        if (name === 'noise') helpers.add('hash');
      }
    };
    const res = def.gen(vals, node, ctx);
    const name = 'n' + counter++;
    defs.push(res.type + ' ' + name + ' = ' + res.expr + ';');
    resolved.set(node.id, { type: res.type, expr: name });
  }

  const off = inputValue(output, NODE_DEFS.output.inputs[0]);
  const col = inputValue(output, NODE_DEFS.output.inputs[1]);
  const offExpr = off.type === 'vec2' ? off.expr : 'vec2(' + off.expr + ')';
  const colExpr = col.type === 'vec4' ? col.expr : 'vec4(vec3(' + col.expr + '), 1.0)';

  const notes = [];
  const paramDefs = [];
  const seen = new Set();
  for (const node of nodes) {
    if (node.type !== 'param') continue;
    const meta = paramMeta(node);
    if (seen.has(meta.name)) continue;
    seen.add(meta.name);
    const def = Math.min(meta.max, Math.max(meta.min, 1));
    notes.push('// @param ' + meta.name + ' ' + fmtNum(def) + ' ' + fmtNum(meta.min) + ' ' + fmtNum(meta.max));
    paramDefs.push({ kind: 'float', name: meta.name, def, min: meta.min, max: meta.max });
  }
  const helperText = ['hash', 'noise', 'palette'].filter((name) => helpers.has(name)).map((name) => GRAPH_HELPERS[name]).join('\n\n');

  const body = [
    '    vec4 colorIn = color;',
    '    float shadowV = isShadow ? 1.0 : 0.0;',
    ...defs.map((line) => '    ' + line),
    '    offsetPx = ' + offExpr + ';',
    '    color = ' + colExpr + ';'
  ].join('\n');
  const func = 'void customEffect(float charId, float corner, float time, bool isShadow,\n' +
    '                  vec2 vertexPos, inout vec2 offsetPx, inout vec4 color) {\n' +
    body + '\n}';
  const parts = [];
  if (notes.length) parts.push(notes.join('\n'));
  if (helperText) parts.push(helperText);
  parts.push(func);

  const types = {};
  resolved.forEach((val, id) => { types[id] = val.type; });
  return { code: parts.join('\n\n') + '\n', types, paramDefs };
}
