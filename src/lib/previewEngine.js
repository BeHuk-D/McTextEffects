const ATLAS_W = 512;
const FONT_CSS = '15px ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

const FRAG_SRC = `#version 300 es
precision highp float;
in vec4 vColor;
in vec2 vUV;
uniform sampler2D uAtlas;
out vec4 fragColor;
void main() {
    vec4 t = texture(uAtlas, vUV);
    if (t.a < 0.06) discard;
    fragColor = vec4(vColor.rgb, vColor.a * t.a);
}`;

function hexToRgb(hex) {
  const value = parseInt(hex.replace('#', ''), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function formatLog(log) {
  return String(log || '')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/ERROR:\s*\d+:(\d+):\s*(.*)/);
      return match ? 'Строка ' + match[1] + ': ' + match[2] : line.trim();
    })
    .join('\n');
}

export class PreviewEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.program = null;
    this.uCache = new Map();
    this.atlasTexture = null;
    this.atlas = null;
    this.layout = null;
    this.buffer = null;
    this.vertexCount = 0;
    this.scale = 1;
    this.originX = 0;
    this.originY = 0;
    this.dpr = 1;
    this.vw = 0;
    this.vh = 0;
    this.code = '';
    this.paramDefs = [];
    this.text = '';
    this.trigger = '#f8f8dc';
    this.shadow = true;
    this.params = {};
    this.error = '';
    this.available = Boolean(this.gl);
    this.reason = this.available ? '' : 'WebGL2 недоступен. Включи аппаратное ускорение в браузере.';
    if (this.gl) {
      this.gl.enable(this.gl.BLEND);
      this.gl.blendFunc(this.gl.SRC_ALPHA, this.gl.ONE_MINUS_SRC_ALPHA);
    }
  }

  update(next) {
    if (!this.gl) return this.error;
    let error = '';
    if (next.code !== this.code) {
      this.code = next.code;
      this.paramDefs = next.paramDefs || [];
      error = this.compile();
    }
    const sceneChanged = next.text !== this.text || next.trigger !== this.trigger;
    this.text = next.text;
    this.trigger = next.trigger;
    this.shadow = Boolean(next.shadow);
    this.params = next.params || {};
    if (sceneChanged) this.rebuildScene();
    if (error) this.error = error;
    return this.error;
  }

  buildVertexSource() {
    const decls = this.paramDefs
      .map((d) => (d.kind === 'float' ? 'uniform float ' + d.name + ';' : 'uniform vec3 ' + d.name + ';'))
      .join('\n');
    return `#version 300 es
precision highp float;
in vec2 aPos;
in vec4 aColor;
in vec2 aUV;
in float aChar;
in float aCorner;
in float aShadow;
uniform float uTime;
uniform vec2 uOrigin;
uniform vec2 uRes;
uniform float uScale;
uniform float uShadowEffect;
out vec4 vColor;
out vec2 vUV;
${decls}
#line 1
${this.code}
#line 9000
void main() {
    vec4 color = aColor;
    vec2 offsetPx = vec2(0.0);
    bool shadow = aShadow > 0.5;
    if (shadow) {
        color.rgb *= 0.25;
    }
    if (!shadow || uShadowEffect > 0.5) {
        vec4 effectColor = aColor;
        customEffect(aChar, aCorner, uTime, shadow, aPos, offsetPx, effectColor);
        if (shadow) {
            effectColor.rgb *= 0.25;
        }
        color = effectColor;
    }
    vec2 p = uOrigin + (aPos + offsetPx) * uScale;
    gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
    vColor = color;
    vUV = aUV;
}`;
  }

  compileStage(type, src) {
    const shader = this.gl.createShader(type);
    this.gl.shaderSource(shader, src);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      const log = this.gl.getShaderInfoLog(shader) || '';
      this.gl.deleteShader(shader);
      return { error: log };
    }
    return { shader };
  }

  compile() {
    const gl = this.gl;
    const vs = this.compileStage(gl.VERTEX_SHADER, this.buildVertexSource());
    if (vs.error) {
      this.error = 'Ошибка компиляции.\n' + formatLog(vs.error);
      return this.error;
    }
    const fs = this.compileStage(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (fs.error) {
      gl.deleteShader(vs.shader);
      this.error = 'Ошибка компиляции.\n' + formatLog(fs.error);
      return this.error;
    }
    const next = gl.createProgram();
    gl.attachShader(next, vs.shader);
    gl.attachShader(next, fs.shader);
    gl.linkProgram(next);
    gl.deleteShader(vs.shader);
    gl.deleteShader(fs.shader);
    if (!gl.getProgramParameter(next, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(next) || '';
      gl.deleteProgram(next);
      this.error = 'Ошибка линковки.\n' + formatLog(log);
      return this.error;
    }
    if (this.program) gl.deleteProgram(this.program);
    this.program = next;
    this.uCache.clear();
    this.error = '';
    gl.useProgram(this.program);
    const atlas = gl.getUniformLocation(this.program, 'uAtlas');
    if (atlas) gl.uniform1i(atlas, 0);
    return '';
  }

  uni(name) {
    if (!this.uCache.has(name)) this.uCache.set(name, this.gl.getUniformLocation(this.program, name));
    return this.uCache.get(name);
  }

  buildAtlas(text) {
    const measureCtx = document.createElement('canvas').getContext('2d');
    measureCtx.font = FONT_CSS;
    const metrics = measureCtx.measureText('Mg');
    const ascent = Math.ceil(metrics.fontBoundingBoxAscent || metrics.actualBoundingBoxAscent || 10);
    const descent = Math.ceil(metrics.fontBoundingBoxDescent || metrics.actualBoundingBoxDescent || 3);
    const cellH = ascent + descent + 4;
    const chars = Array.from(new Set(Array.from(' ' + text.replace(/\n/g, ''))));
    const advances = new Map(chars.map((ch) => [ch, Math.max(1, Math.ceil(measureCtx.measureText(ch).width))]));
    const maxAdvance = Math.max(7, ...Array.from(advances.values()));
    const cellW = maxAdvance + 2;
    const cols = Math.max(1, Math.floor(ATLAS_W / cellW));
    const rows = Math.max(1, Math.ceil(chars.length / cols));
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS_W;
    canvas.height = rows * cellH;
    const ctx = canvas.getContext('2d');
    ctx.font = FONT_CSS;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    const cells = new Map();
    chars.forEach((ch, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = col * cellW;
      const y = row * cellH;
      if (ch !== ' ') ctx.fillText(ch, x + 1, y + 2 + ascent);
      cells.set(ch, { x, y, w: cellW, h: cellH, pad: 1, advance: advances.get(ch) || cellW - 2 });
    });
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = image.data;
    for (let i = 0; i < px.length; i += 4) {
      px[i] = 255;
      px[i + 1] = 255;
      px[i + 2] = 255;
      px[i + 3] = px[i + 3] >= 110 ? 255 : 0;
    }
    ctx.putImageData(image, 0, 0);
    return { canvas, cells, cellW, cellH, ascent, h: canvas.height };
  }

  uploadAtlas() {
    if (!this.gl || !this.atlas) return;
    if (this.atlasTexture) this.gl.deleteTexture(this.atlasTexture);
    this.atlasTexture = this.gl.createTexture();
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.atlasTexture);
    this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, false);
    this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, this.atlas.canvas);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.NEAREST);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.NEAREST);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
  }

  buildLayout(text) {
    const lines = text.split('\n');
    const lineH = this.atlas.cellH + 2;
    const glyphs = [];
    let charId = 0;
    let maxW = 0;
    lines.forEach((line, lineIndex) => {
      let x = 0;
      for (const ch of line) {
        const cell = this.atlas.cells.get(ch) || this.atlas.cells.get('?') || this.atlas.cells.get(' ');
        const advance = cell.advance || cell.w;
        if (ch !== ' ') {
          glyphs.push({ x, y: lineIndex * lineH, w: advance, h: this.atlas.cellH, cell, charId });
          charId++;
        }
        x += advance;
      }
      maxW = Math.max(maxW, x);
    });
    return { glyphs, w: maxW, h: Math.max(lineH, lines.length * lineH) };
  }

  buildGeometry() {
    if (!this.gl || !this.layout) return;
    if (!this.buffer) this.buffer = this.gl.createBuffer();
    const c = hexToRgb(this.trigger);
    const r = c.r / 255;
    const g = c.g / 255;
    const b = c.b / 255;
    const verts = [];
    const pushGlyph = (glyph, shadow) => {
      const x0 = glyph.x;
      const x1 = glyph.x + glyph.w;
      const y0 = glyph.y;
      const y1 = glyph.y + glyph.h;
      const pad = glyph.cell.pad || 0;
      const u0 = (glyph.cell.x + pad) / ATLAS_W;
      const u1 = (glyph.cell.x + pad + glyph.w) / ATLAS_W;
      const v0 = glyph.cell.y / this.atlas.h;
      const v1 = (glyph.cell.y + glyph.cell.h) / this.atlas.h;
      const corners = [
        [x0, y0, 0, u0, v0],
        [x0, y1, 1, u0, v1],
        [x1, y1, 2, u1, v1],
        [x1, y0, 3, u1, v0]
      ];
      const order = [0, 1, 2, 0, 2, 3];
      const dx = shadow ? 1 : 0;
      const dy = shadow ? 1 : 0;
      for (const k of order) {
        const q = corners[k];
        verts.push(q[0] + dx, q[1] + dy, r, g, b, 1, q[3], q[4], glyph.charId, q[2], shadow ? 1 : 0);
      }
    };
    for (const glyph of this.layout.glyphs) pushGlyph(glyph, true);
    for (const glyph of this.layout.glyphs) pushGlyph(glyph, false);
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(verts), this.gl.DYNAMIC_DRAW);
    this.vertexCount = verts.length / 11;
  }

  rebuildScene() {
    if (!this.gl) return;
    this.atlas = this.buildAtlas(this.text || ' ');
    this.uploadAtlas();
    this.layout = this.buildLayout(this.text || ' ');
    this.buildGeometry();
    this.resize();
  }

  computePlacement() {
    if (!this.layout || !this.vw || !this.vh) return;
    const padding = 40 * this.dpr;
    const availW = Math.max(1, this.vw - padding * 2);
    const availH = Math.max(1, this.vh - padding * 2);
    const textW = Math.max(this.layout.w, this.atlas ? this.atlas.cellW : 1);
    const textH = Math.max(this.layout.h, 1);
    let s = Math.min(availW / textW, availH / textH, 8);
    s = Math.floor(s * 4) / 4;
    this.scale = Math.max(0.5, s);
    this.originX = (this.vw - this.layout.w * this.scale) / 2;
    this.originY = (this.vh - this.layout.h * this.scale) / 2;
  }

  resize() {
    if (!this.gl) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(2, Math.round(rect.width * this.dpr));
    const height = Math.max(2, Math.round(rect.height * this.dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.gl.viewport(0, 0, width, height);
    this.vw = width;
    this.vh = height;
    this.computePlacement();
  }

  render(time) {
    if (!this.gl) return;
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.program || !this.vertexCount || !this.atlasTexture) return;
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTexture);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const attrs = [['aPos', 2], ['aColor', 4], ['aUV', 2], ['aChar', 1], ['aCorner', 1], ['aShadow', 1]];
    let offset = 0;
    for (const [name, size] of attrs) {
      const loc = gl.getAttribLocation(this.program, name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 11 * 4, offset * 4);
      }
      offset += size;
    }
    gl.uniform1f(this.uni('uTime'), time);
    gl.uniform2f(this.uni('uOrigin'), this.originX, this.originY);
    gl.uniform2f(this.uni('uRes'), this.vw, this.vh);
    gl.uniform1f(this.uni('uScale'), this.scale);
    gl.uniform1f(this.uni('uShadowEffect'), this.shadow ? 1 : 0);
    for (const def of this.paramDefs) {
      const loc = this.uni(def.name);
      if (!loc) continue;
      if (def.kind === 'float') {
        const value = Number(this.params[def.name]);
        gl.uniform1f(loc, Number.isFinite(value) ? value : def.def);
      } else {
        const c = hexToRgb(this.params[def.name] || def.def || '#ffffff');
        gl.uniform3f(loc, c.r / 255, c.g / 255, c.b / 255);
      }
    }
    gl.drawArrays(gl.TRIANGLES, 0, this.vertexCount);
  }

  dispose() {
    if (!this.gl) return;
    if (this.program) this.gl.deleteProgram(this.program);
    if (this.atlasTexture) this.gl.deleteTexture(this.atlasTexture);
    if (this.buffer) this.gl.deleteBuffer(this.buffer);
    this.program = null;
    this.atlasTexture = null;
    this.buffer = null;
  }
}
