import { NODE_DEFS, TYPE_COLORS, typeLabel } from '../lib/nodes.js';

function NumberInput({ value, step, min, max, onChange }) {
  return (
    <input
      className="field-input"
      type="number"
      value={Number.isFinite(Number(value)) ? value : 0}
      step={step == null ? 0.1 : step}
      min={min}
      max={max}
      onChange={(event) => {
        let next = Number(event.target.value);
        if (!Number.isFinite(next)) return;
        if (Number.isFinite(min)) next = Math.max(min, next);
        if (Number.isFinite(max)) next = Math.min(max, next);
        onChange(next);
      }}
    />
  );
}

export default function NodeInspector({
  node,
  edges,
  types,
  onChangeSetting,
  onChangeValue,
  onDelete,
  onClose
}) {
  if (!node) {
    return (
      <div className="inspector">
        <div className="inspector-empty">
          <p>Выбери узел на схеме, чтобы изменить его настройки.</p>
        </div>
      </div>
    );
  }

  const def = NODE_DEFS[node.type];
  const connected = new Set(
    edges.filter((edge) => edge.to.node === node.id).map((edge) => edge.to.port)
  );
  const settings = def.settings || [];
  const outType = types ? types[node.id] : undefined;
  const outgoing = edges.filter((edge) => edge.from.node === node.id).length;

  return (
    <div className="inspector">
      <div className="inspector__head">
        <div>
          <h2 className="inspector__title">{def.title}</h2>
          <p className="inspector__desc">{def.desc}</p>
        </div>
        <button type="button" className="icon-button" aria-label="Закрыть инспектор" onClick={onClose}>×</button>
      </div>

      {settings.length > 0 && (
        <section className="inspector__section">
          <h3 className="section-title">Настройки</h3>
          {settings.map((setting) => {
            if (setting.type === 'colors') {
              const colors = Array.isArray(node.settings[setting.k]) ? node.settings[setting.k] : [];
              return (
                <div key={setting.k} className="inspector-field inspector-field--colors">
                  <span className="field-label">{setting.label}</span>
                  <div className="color-list">
                    {colors.map((color, index) => (
                      <div className="color-row" key={index}>
                        <input
                          className="color-dot color-dot--large"
                          type="color"
                          value={color}
                          aria-label={'Цвет ' + (index + 1)}
                          onChange={(event) => {
                            const next = colors.slice();
                            next[index] = event.target.value;
                            onChangeSetting(node.id, setting.k, next);
                          }}
                        />
                        <input
                          className="field-input"
                          type="text"
                          value={color}
                          onChange={(event) => {
                            const next = colors.slice();
                            next[index] = event.target.value;
                            onChangeSetting(node.id, setting.k, next);
                          }}
                        />
                        {colors.length > 1 && (
                          <button
                            type="button"
                            className="icon-button icon-button--small"
                            aria-label={'Убрать цвет ' + (index + 1)}
                            onClick={() => {
                              const next = colors.slice();
                              next.splice(index, 1);
                              onChangeSetting(node.id, setting.k, next);
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                    {colors.length < 8 && (
                      <button
                        type="button"
                        className="button button--tiny button--ghost"
                        onClick={() => {
                          const next = colors.concat(colors[colors.length - 1] || '#ffffff');
                          onChangeSetting(node.id, setting.k, next);
                        }}
                      >
                        Добавить цвет
                      </button>
                    )}
                  </div>
                </div>
              );
            }
            if (setting.type === 'color') {
              return (
                <div key={setting.k} className="inspector-field">
                  <label className="field-label" htmlFor={'setting-' + setting.k}>{setting.label}</label>
                  <div className="color-field">
                    <input
                      id={'setting-' + setting.k}
                      className="color-dot color-dot--large"
                      type="color"
                      value={/^#[0-9a-f]{6}$/i.test(node.settings[setting.k]) ? node.settings[setting.k] : '#ffffff'}
                      onChange={(event) => onChangeSetting(node.id, setting.k, event.target.value)}
                    />
                    <input
                      className="field-input"
                      type="text"
                      value={node.settings[setting.k]}
                      onChange={(event) => onChangeSetting(node.id, setting.k, event.target.value)}
                    />
                  </div>
                </div>
              );
            }
            if (setting.type === 'number') {
              return (
                <div key={setting.k} className="inspector-field">
                  <label className="field-label" htmlFor={'setting-' + setting.k}>{setting.label}</label>
                  <NumberInput
                    value={node.settings[setting.k]}
                    step={setting.step}
                    min={setting.min}
                    max={setting.max}
                    onChange={(value) => onChangeSetting(node.id, setting.k, value)}
                  />
                </div>
              );
            }
            return (
              <div key={setting.k} className="inspector-field">
                <label className="field-label" htmlFor={'setting-' + setting.k}>{setting.label}</label>
                <input
                  id={'setting-' + setting.k}
                  className="field-input"
                  type="text"
                  value={node.settings[setting.k]}
                  onChange={(event) => onChangeSetting(node.id, setting.k, event.target.value)}
                />
              </div>
            );
          })}
        </section>
      )}

      <section className="inspector__section">
        <h3 className="section-title">Входы</h3>
        {(def.inputs || []).map((input) => {
          const type = input.type || 'float';
          const isConnected = connected.has(input.n);
          return (
            <div key={input.n} className="inspector-field">
              <span className="field-label">
                <i className="type-dot" style={{ background: TYPE_COLORS[type] }} />
                {input.label || input.n}
                <span className={'node-kind node-kind--' + type}>{typeLabel(type)}</span>
              </span>
              {isConnected ? (
                <span className="field-static">подключено</span>
              ) : type === 'float' ? (
                <NumberInput
                  value={node.values[input.n]}
                  onChange={(value) => onChangeValue(node.id, input.n, value)}
                />
              ) : (
                <span className="field-static">связь</span>
              )}
            </div>
          );
        })}
        {!(def.inputs || []).length && <p className="inspector-note">У этого узла нет входов.</p>}
      </section>

      {node.type !== 'output' && (
        <section className="inspector__section">
          <h3 className="section-title">Выход</h3>
          <div className="inspector-field">
            <span className="field-label">
              <i className="type-dot" style={{ background: TYPE_COLORS[outType] || TYPE_COLORS.float }} />
              Результат
              <span className={'node-kind node-kind--' + (outType || 'unknown')}>{typeLabel(outType)}</span>
            </span>
            <span className="field-static">{outgoing ? 'подключён' : 'не подключён'}</span>
          </div>
        </section>
      )}

      {node.type !== 'output' && (
        <button
          type="button"
          className="button button--danger button--block"
          onClick={() => onDelete(node.id)}
        >
          Удалить узел
        </button>
      )}
    </div>
  );
}
