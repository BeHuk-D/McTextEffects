function hexToRgb(hex) {
  const value = parseInt(hex.replace('#', ''), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function hexToVec(hex) {
  const c = hexToRgb(hex);
  return [c.r / 255, c.g / 255, c.b / 255].map((v) => v.toFixed(4)).join(', ');
}

export function rgbKey(r, g, b) {
  return (r << 16) | (g << 8) | b;
}

export function buildInclude(code, paramDefs, params) {
  const decls = (paramDefs || [])
    .map((d) => {
      if (d.kind === 'float') {
        const value = Number(params ? params[d.name] : d.def);
        return 'const float ' + d.name + ' = ' + (Number.isFinite(value) ? value : d.def).toFixed(4) + ';';
      }
      return 'const vec3 ' + d.name + ' = vec3(' + hexToVec((params && params[d.name]) || d.def) + ');';
    })
    .join('\n');
  return `#ifndef TE_CUSTOM_GLSL
#define TE_CUSTOM_GLSL
#ifndef TE_VERTEX_INDEX
#define TE_VERTEX_INDEX gl_VertexID
#endif

${decls}

${code}

vec4 te_lightmap() {
#if defined(IS_GUI) || defined(IS_SEE_THROUGH)
    return vec4(1.0);
#else
    return texelFetch(Sampler2, UV2 / 16, 0);
#endif
}

void te_applyCustom(inout vec4 vertex, vec4 baseColor, bool isShadow) {
    vec2 offsetPx = vec2(0.0);
    vec4 color = baseColor;
    customEffect(
        floor(float(TE_VERTEX_INDEX) / 4.0),
        mod(float(TE_VERTEX_INDEX), 4.0),
        GameTime,
        isShadow,
        vertex.xy,
        offsetPx,
        color
    );
    if (isShadow) {
        color.rgb *= 0.25;
    }

    if (ProjMat[3][3] != 0.0) {
        vertex.xy += offsetPx;
    } else {
        vec3 cameraRight = vec3(ModelViewMat[0][0], ModelViewMat[1][0], ModelViewMat[2][0]);
        vec3 cameraUp = vec3(ModelViewMat[0][1], ModelViewMat[1][1], ModelViewMat[2][1]);
        vertex.xyz += cameraRight * (offsetPx.x * 0.05);
        vertex.xyz -= cameraUp * (offsetPx.y * 0.05);
    }

    applyProjection(vertex);
    vertexColor = color * te_lightmap();
    vertexColor.a *= Color.a;
    finalize();
}

#endif
`;
}

export function buildConfigBlock(trigger, shadow) {
  const macro = shadow ? 'TEXT_EFFECT_WITH_SHADOW' : 'TEXT_EFFECT';
  return macro + '(rgb(0x' + trigger.slice(1).toUpperCase() + ')) {\n' +
    '    te_applyCustom(currentVertex, currentBaseColor, currentIsShadow);\n' +
    '    return;\n' +
    '}\n';
}

export function collectUsedColors(src) {
  const used = new Set();
  const re = /TEXT_EFFECT(?:_WITH_SHADOW)?\s*\(\s*rgb\s*\(\s*(?:0x([0-9a-fA-F]{6})u?|(\d+)\s*,\s*(\d+)\s*,\s*(\d+))/g;
  let match;
  while ((match = re.exec(src))) {
    let r;
    let g;
    let b;
    if (match[1]) {
      r = parseInt(match[1].slice(0, 2), 16);
      g = parseInt(match[1].slice(2, 4), 16);
      b = parseInt(match[1].slice(4, 6), 16);
    } else {
      r = Number(match[2]);
      g = Number(match[3]);
      b = Number(match[4]);
    }
    used.add(rgbKey(r, g, b));
    used.add(rgbKey(r >> 2, g >> 2, b >> 2));
  }
  return used;
}

export function checkTrigger(hex, used, shadow) {
  if (!used) return '';
  const c = hexToRgb(hex);
  if (used.has(rgbKey(c.r, c.g, c.b))) return 'Этот цвет уже занят в _config.glsl.';
  if (shadow && used.has(rgbKey(c.r >> 2, c.g >> 2, c.b >> 2))) {
    return 'Тень этого цвета совпадает с цветом в _config.glsl.';
  }
  return '';
}

export function pickFreeColor(used, shadow, current) {
  const candidates = ['#f8f8dc', '#f8f8e0', '#f8f8e4', '#f8f8e8', '#3bd1b0', '#e4573d', '#7aa2f7', '#c78bff'];
  for (const hex of candidates) {
    if (!checkTrigger(hex, used, shadow)) return hex;
  }
  return current || '#f8f8dc';
}

function findPaths(zip, suffix) {
  return Object.keys(zip.files).filter((path) => !zip.files[path].dir && path.endsWith(suffix));
}

async function detectVertexIndex(zip, path) {
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  for (const candidate of Object.keys(zip.files)) {
    if (!candidate.startsWith(dir) || !candidate.endsWith('.glsl') || candidate.endsWith('te_custom.glsl')) continue;
    if (zip.files[candidate].dir) continue;
    const src = await zip.file(candidate).async('string');
    if (src.includes('gl_VertexIndex')) return 'gl_VertexIndex';
  }
  return 'gl_VertexID';
}

async function patchUtils(zip, path, vertexIndex) {
  const src = await zip.file(path).async('string');
  let include;
  if (/^#include\s+<minecraft:/m.test(src)) include = '#include <minecraft:te_custom.glsl>';
  else if (/^#moj_import\s+<minecraft:/m.test(src)) include = '#moj_import <minecraft:te_custom.glsl>';
  else include = '#moj_import <te_custom.glsl>';
  const lines = src.split('\n').filter((line) => (
    !line.includes('te_custom.glsl') && !/^\s*#define\s+TE_VERTEX_INDEX\b/.test(line)
  ));
  let last = -1;
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].trim();
    if (/^#(?:moj_import|include)\b/.test(text)) {
      last = i;
      continue;
    }
    if (last >= 0 && text !== '' && !text.startsWith('//')) break;
  }
  if (last < 0) throw new Error('Нет блока импортов в ' + path);
  lines.splice(last + 1, 0, '#define TE_VERTEX_INDEX ' + vertexIndex, include);
  zip.file(path, lines.join('\n'));
}

function replaceBlock(src, block) {
  const index = src.indexOf('te_applyCustom');
  if (index >= 0) {
    const start = src.lastIndexOf('TEXT_EFFECT', index);
    const brace = src.lastIndexOf('{', index);
    let depth = 0;
    let end = -1;
    for (let i = brace; i >= 0 && i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }
    if (start >= 0 && end > 0) return src.slice(0, start) + block.trimEnd() + src.slice(end);
  }
  return src.replace(/\s*$/, '') + '\n\n' + block;
}

export function getJSZip() {
  if (!window.JSZip) throw new Error('JSZip не загрузился.');
  return window.JSZip;
}

async function rebrandPackMeta(zip) {
  const file = zip.file('pack.mcmeta');
  if (!file) return;
  try {
    const meta = JSON.parse(await file.async('string'));
    if (!meta || !meta.pack) return;
    meta.pack.description = '§eMcTextEffects\n§7на Text Effects by TheSalt_';
    zip.file('pack.mcmeta', JSON.stringify(meta, null, 2));
  } catch {
    return;
  }
}

async function inspectBuffer(buffer, name, bundled) {
  const JSZip = getJSZip();
  const zip = await JSZip.loadAsync(buffer);
  const utils = findPaths(zip, 'shaders/include/text_effects_utils.glsl');
  const configs = findPaths(zip, 'shaders/include/_config.glsl');
  if (!utils.length) throw new Error('Нет shaders/include/text_effects_utils.glsl.');
  if (!configs.length) throw new Error('Нет shaders/include/_config.glsl.');
  const used = new Set();
  for (const configPath of configs) {
    const src = await zip.file(configPath).async('string');
    for (const key of collectUsedColors(src)) used.add(key);
  }
  return { buffer, name, used, bundled };
}

export async function readPack(file) {
  const buffer = await file.arrayBuffer();
  return inspectBuffer(buffer, file.name, false);
}

let bundledPromise = null;

export function loadBundledPack() {
  if (!bundledPromise) {
    bundledPromise = fetch(import.meta.env.BASE_URL + 'text-effects-base.zip')
      .then((response) => {
        if (!response.ok) throw new Error('Встроенный пак не найден.');
        return response.arrayBuffer();
      })
      .then((buffer) => inspectBuffer(buffer, 'McTextEffects', true))
      .catch((error) => {
        bundledPromise = null;
        throw error;
      });
  }
  return bundledPromise;
}

export async function patchPack(pack, effect) {
  const JSZip = getJSZip();
  const zip = await JSZip.loadAsync(pack.buffer);
  const utils = findPaths(zip, 'shaders/include/text_effects_utils.glsl');
  const configs = findPaths(zip, 'shaders/include/_config.glsl');
  if (!utils.length) throw new Error('Нет text_effects_utils.glsl.');
  if (!configs.length) throw new Error('Нет _config.glsl.');
  for (const path of utils) {
    const vertexIndex = await detectVertexIndex(zip, path);
    await patchUtils(zip, path, vertexIndex);
  }
  const block = buildConfigBlock(effect.trigger, effect.shadow);
  for (const configPath of configs) {
    const src = await zip.file(configPath).async('string');
    zip.file(configPath, replaceBlock(src, block));
  }
  const include = buildInclude(effect.code, effect.paramDefs, effect.params);
  const dirs = new Set(utils.map((path) => path.slice(0, path.lastIndexOf('/') + 1)));
  for (const dir of dirs) zip.file(dir + 'te_custom.glsl', include);
  if (pack.bundled) await rebrandPackMeta(zip);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export async function exportFiles(effect) {
  const JSZip = getJSZip();
  const zip = new JSZip();
  zip.file('te_custom.glsl', buildInclude(effect.code, effect.paramDefs, effect.params));
  zip.file('config_block.txt', buildConfigBlock(effect.trigger, effect.shadow));
  return zip.generateAsync({ type: 'blob' });
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
