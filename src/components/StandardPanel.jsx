import { useEffect, useState } from 'react';
import { STYLE_DEFS, STYLE_ORDER } from '../lib/standard.js';

function Slider({ label, value, min, max, step, display, onChange }) {
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <label className="slider-field">
      <span className="slider-field__head">
        <span>{label}</span>
        <span className="slider-field__value">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--fill': percent + '%' }}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function ColorField({ label, value, onChange }) {
  const [draft, setDraft] = useState(value.toUpperCase());

  useEffect(() => {
    setDraft(value.toUpperCase());
  }, [value]);

  return (
    <label className="color-setting">
      <span className="field-label">{label}</span>
      <span className="color-setting__row">
        <input
          className="color-dot color-dot--large"
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}
          onChange={(event) => onChange(event.target.value)}
        />
        <input
          className="field-input"
          type="text"
          value={draft}
          onChange={(event) => {
            const next = event.target.value.trim();
            setDraft(next);
            if (/^#[0-9a-f]{6}$/i.test(next)) onChange(next.toLowerCase());
          }}
          onBlur={() => {
            if (!/^#[0-9a-f]{6}$/i.test(draft)) setDraft(value.toUpperCase());
          }}
        />
      </span>
    </label>
  );
}

export default function StandardPanel({ standard, onChange, onChangeStyle, onOpenAdvanced }) {
  const def = STYLE_DEFS[standard.style] || STYLE_DEFS.wave;
  const controls = def.controls;

  return (
    <aside className="panel standard-panel">
      <div className="panel__head">
        <h2 className="panel__title">Стиль</h2>
      </div>

      <div className="style-grid">
        {STYLE_ORDER.map((id) => {
          const item = STYLE_DEFS[id];
          return (
            <button
              key={id}
              type="button"
              className={'style-card' + (id === standard.style ? ' is-active' : '')}
              onClick={() => onChangeStyle(id)}
            >
              <span className="style-card__name">{item.name}</span>
              <span className="style-card__hint">{item.hint}</span>
            </button>
          );
        })}
      </div>

      {(controls.speed || controls.strength || controls.spread) && (
        <div className="settings-group">
          {controls.speed && (
            <Slider
              label="Скорость"
              value={standard.speed}
              min={0.1}
              max={4}
              step={0.05}
              display={standard.speed.toFixed(2) + '×'}
              onChange={(value) => onChange({ speed: value })}
            />
          )}
          {controls.strength && (
            <Slider
              label="Сила"
              value={standard.strength}
              min={0}
              max={16}
              step={0.5}
              display={standard.strength.toFixed(1) + ' px'}
              onChange={(value) => onChange({ strength: value })}
            />
          )}
          {controls.spread && (
            <Slider
              label="Разброс по буквам"
              value={standard.spread}
              min={0}
              max={10}
              step={0.1}
              display={standard.spread.toFixed(1)}
              onChange={(value) => onChange({ spread: value })}
            />
          )}
        </div>
      )}

      {(def.color === 'single' || def.color === 'pulse' || def.color === 'gradient') && (
        <div className="settings-group">
          <ColorField
            label={def.color === 'gradient' ? 'Цвет сверху' : 'Цвет'}
            value={standard.color1}
            onChange={(value) => onChange({ color1: value })}
          />
          {(def.color === 'pulse' || def.color === 'gradient') && (
            <ColorField
              label={def.color === 'gradient' ? 'Цвет снизу' : 'Второй цвет'}
              value={standard.color2}
              onChange={(value) => onChange({ color2: value })}
            />
          )}
        </div>
      )}

      <div className="panel__foot">
        <button type="button" className="button button--block button--ghost" onClick={onOpenAdvanced}>
          Открыть в расширенном
        </button>
      </div>
    </aside>
  );
}
