import { useState } from 'react';
import GraphEditor from './GraphEditor.jsx';
import NodeInspector from './NodeInspector.jsx';
import PreviewPane from './PreviewPane.jsx';
import SettingsPanel from './SettingsPanel.jsx';

function SceneBar({ text, trigger, shadow, onText, onTrigger, onShadow }) {
  return (
    <div className="scene-bar">
      <input
        className="field-input scene-bar__text"
        type="text"
        value={text}
        aria-label="Текст"
        onChange={(event) => onText(event.target.value)}
      />
      <label className="scene-bar__color" title="Цвет-триггер">
        <input
          className="color-dot"
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(trigger) ? trigger : '#ffffff'}
          aria-label="Цвет-триггер"
          onChange={(event) => onTrigger(event.target.value)}
        />
        <span>{trigger.toUpperCase()}</span>
      </label>
      <label className="scene-bar__check">
        <input type="checkbox" checked={shadow} onChange={(event) => onShadow(event.target.checked)} />
        <span>Тень</span>
      </label>
    </div>
  );
}

function ParamPanel({ paramDefs, params, onChange }) {
  if (!paramDefs.length) {
    return (
      <div className="param-panel">
        <p className="inspector-note">
          Добавь узел «Ползунок», чтобы менять значение в игре без правки кода.
        </p>
      </div>
    );
  }
  return (
    <div className="param-panel">
      {paramDefs.map((def) => (
        <label key={def.name} className="slider-field">
          <span className="slider-field__head">
            <code>{def.name}</code>
            <span className="slider-field__value">{Number(params[def.name] ?? def.def).toFixed(2)}</span>
          </span>
          <input
            type="range"
            min={def.min}
            max={def.max}
            step={(def.max - def.min) / 200}
            value={Number(params[def.name] ?? def.def)}
            onChange={(event) => onChange(def.name, Number(event.target.value))}
          />
        </label>
      ))}
    </div>
  );
}

export default function AdvancedPanel({
  graph,
  generated,
  selectedNode,
  fitSignal,
  previewProps,
  scene,
  settingsProps,
  onSelect,
  onMoveNode,
  onDeleteNode,
  onDeleteEdge,
  onConnect,
  onAddNode,
  onLoadPreset,
  onConvertStandard,
  onParam,
  onToast
}) {
  const [tab, setTab] = useState('node');

  return (
    <main className="workspace workspace--advanced">
      <section className="graph-column">
        <div className="graph-column__head">
          <h2 className="graph-column__title">Схема эффекта</h2>
          <button type="button" className="button button--small button--ghost" onClick={onConvertStandard}>
            Собрать из стандартного
          </button>
        </div>
        <GraphEditor
          nodes={graph.nodes}
          edges={graph.edges}
          types={generated.types}
          selectedId={selectedNode ? selectedNode.id : null}
          fitSignal={fitSignal}
          onSelect={onSelect}
          onMoveNode={onMoveNode}
          onDeleteNode={onDeleteNode}
          onDeleteEdge={onDeleteEdge}
          onConnect={onConnect}
          onAddNode={onAddNode}
          onLoadPreset={onLoadPreset}
        />
        {generated.error && <div className="graph-error">{generated.error}</div>}
      </section>

      <aside className="advanced-side">
        <PreviewPane {...previewProps} compact />
        <SceneBar {...scene} />
        <div className="side-tabs" role="tablist" aria-label="Панели редактора">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'node'}
            className={'side-tab' + (tab === 'node' ? ' is-active' : '')}
            onClick={() => setTab('node')}
          >
            Узел
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'params'}
            className={'side-tab' + (tab === 'params' ? ' is-active' : '')}
            onClick={() => setTab('params')}
          >
            Параметры
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pack'}
            className={'side-tab' + (tab === 'pack' ? ' is-active' : '')}
            onClick={() => setTab('pack')}
          >
            Пак
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'glsl'}
            className={'side-tab' + (tab === 'glsl' ? ' is-active' : '')}
            onClick={() => setTab('glsl')}
          >
            GLSL
          </button>
        </div>
        <div className="advanced-side__body">
          {tab === 'node' && (
            <NodeInspector
              node={selectedNode}
              edges={graph.edges}
              types={generated.types}
              onChangeSetting={settingsProps.onChangeSetting}
              onChangeValue={settingsProps.onChangeValue}
              onDelete={onDeleteNode}
              onClose={() => onSelect(null)}
            />
          )}
          {tab === 'params' && (
            <ParamPanel
              paramDefs={generated.paramDefs}
              params={settingsProps.params}
              onChange={onParam}
            />
          )}
          {tab === 'pack' && <SettingsPanel {...settingsProps} hideScene />}
          {tab === 'glsl' && (
            <div className="code-panel">
              <div className="code-panel__head">
                <span className="section-title">Сгенерированный GLSL</span>
                <button
                  type="button"
                  className="button button--tiny button--ghost"
                  onClick={() => {
                    navigator.clipboard.writeText(generated.code || '')
                      .then(() => onToast('GLSL скопирован'))
                      .catch(() => onToast('Не удалось скопировать'));
                  }}
                >
                  Копировать
                </button>
              </div>
              <pre className="code-block"><code>{generated.code || '// Пока пусто'}</code></pre>
            </div>
          )}
        </div>
      </aside>
    </main>
  );
}
