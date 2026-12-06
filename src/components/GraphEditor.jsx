import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getBezierPath,
  useNodesInitialized,
  useReactFlow
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { GRAPH_PRESETS, NODE_CATEGORIES, NODE_DEFS, TYPE_COLORS, reaches } from '../lib/nodes.js';

const ROW_START = 76;
const ROW_H = 30;

function typeLabel(type) {
  if (type === 'vec2') return 'вектор';
  if (type === 'vec4') return 'цвет';
  return 'число';
}

function NumberField({ value, onChange, step = 0.1 }) {
  return (
    <input
      className="mini-input nodrag"
      type="number"
      value={Number.isFinite(Number(value)) ? value : 0}
      step={step}
      onChange={(event) => onChange(Number(event.target.value))}
      onPointerDown={(event) => event.stopPropagation()}
    />
  );
}

function SettingField({ setting, value, onChange }) {
  if (setting.type === 'color') {
    const color = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
    return (
      <div className="node-field nodrag">
        <span className="node-field__name">{setting.label}</span>
        <input
          className="color-dot"
          type="color"
          value={color}
          aria-label={setting.label}
          onChange={(event) => onChange(event.target.value)}
          onPointerDown={(event) => event.stopPropagation()}
        />
        <input
          className="mini-input mini-input--hex"
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onPointerDown={(event) => event.stopPropagation()}
        />
      </div>
    );
  }
  if (setting.type === 'number') {
    return (
      <div className="node-field">
        <span className="node-field__name">{setting.label}</span>
        <NumberField
          value={value}
          step={setting.step}
          onChange={(next) => {
            let result = next;
            if (Number.isFinite(setting.min)) result = Math.max(setting.min, result);
            if (Number.isFinite(setting.max)) result = Math.min(setting.max, result);
            onChange(Number.isFinite(result) ? result : setting.def);
          }}
        />
      </div>
    );
  }
  return (
    <div className="node-field">
      <span className="node-field__name">{setting.label}</span>
      <input
        className="mini-input mini-input--text nodrag"
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onPointerDown={(event) => event.stopPropagation()}
      />
    </div>
  );
}

function EffectNode({ data, selected }) {
  const node = data.node;
  const def = NODE_DEFS[node.type];
  const inputs = def.inputs || [];
  const settings = def.settings || [];

  return (
    <div className={'effect-node' + (selected ? ' is-selected' : '') + (node.type === 'output' ? ' is-output' : '')}>
      {node.type !== 'output' && (
        <Handle type="source" position={Position.Right} id="out" className="port port-out" />
      )}
      <div className="effect-node__head">
        <div className="effect-node__title-row">
          <span className="effect-node__title">{def.title}</span>
          {node.type !== 'output' && (
            <button
              type="button"
              className="node-remove nodrag"
              aria-label={'Удалить узел ' + def.title}
              onClick={(event) => {
                event.stopPropagation();
                data.onDelete(node.id);
              }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              ×
            </button>
          )}
        </div>
        <div className="effect-node__desc">{def.desc}</div>
      </div>
      <div className="effect-node__body">
        {inputs.map((inp, index) => {
          const linked = data.connected.includes(inp.n);
          const type = inp.type || 'float';
          return (
            <div key={inp.n} className="node-row">
              <Handle
                type="target"
                position={Position.Left}
                id={inp.n}
                className="port"
                style={{
                  top: ROW_START + index * ROW_H,
                  background: TYPE_COLORS[type],
                  borderColor: TYPE_COLORS[type]
                }}
              />
              <span className="node-row__label">{inp.label || inp.n}</span>
              {linked ? (
                <span className="node-row__linked">связь</span>
              ) : type === 'float' ? (
                <NumberField
                  value={node.values[inp.n]}
                  onChange={(value) => data.onValue(node.id, inp.n, value)}
                />
              ) : (
                <span className="node-row__type">{typeLabel(type)}</span>
              )}
            </div>
          );
        })}
        {settings.map((setting) => {
          if (setting.type === 'colors') {
            const colors = Array.isArray(node.settings[setting.k]) ? node.settings[setting.k] : [];
            return (
              <div key={setting.k} className="node-field">
                <span className="node-field__name">{setting.label}</span>
                <span className="node-swatches">
                  {colors.slice(0, 6).map((color, index) => (
                    <span
                      key={index}
                      className="node-swatch"
                      style={{ background: color }}
                      title={color}
                    />
                  ))}
                </span>
              </div>
            );
          }
          return (
            <SettingField
              key={setting.k}
              setting={setting}
              value={node.settings[setting.k]}
              onChange={(value) => data.onSetting(node.id, setting.k, value)}
            />
          );
        })}
      </div>
    </div>
  );
}

function EffectEdge({ id: _id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data }) {
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition
  });
  return (
    <>
      <BaseEdge id={_id} path={path} markerEnd={markerEnd} className="effect-edge" />
      <EdgeLabelRenderer>
        <EdgeDelete labelX={labelX} labelY={labelY} onDelete={() => data && data.onDelete(_id)} />
      </EdgeLabelRenderer>
    </>
  );
}

function EdgeDelete({ labelX, labelY, onDelete }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      className={'edge-delete' + (hover ? ' is-hover' : '')}
      style={{ transform: 'translate(-50%, -50%) translate(' + labelX + 'px,' + labelY + 'px)' }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <button
        type="button"
        className="nodrag"
        aria-label="Удалить связь"
        onClick={(event) => {
          event.stopPropagation();
          onDelete();
        }}
      >
        ×
      </button>
    </div>
  );
}

const nodeTypes = { effect: EffectNode };
const edgeTypes = { effect: EffectEdge };

function NodePalette({ onAdd, onClose }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(NODE_CATEGORIES[0]);
  const items = useMemo(() => {
    const search = query.trim().toLowerCase();
    return Object.entries(NODE_DEFS).filter(([type, def]) => {
      if (type === 'output') return false;
      if (search) return (def.title + ' ' + def.desc).toLowerCase().includes(search);
      return def.cat === category;
    });
  }, [query, category]);

  return (
    <div className="node-palette">
      <div className="node-palette__head">
        <input
          className="search-input"
          type="search"
          placeholder="Найти узел"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
        />
        <button type="button" className="icon-button" aria-label="Закрыть" onClick={onClose}>×</button>
      </div>
      {!query && (
        <div className="palette-tabs">
          {NODE_CATEGORIES.map((name) => (
            <button
              key={name}
              type="button"
              className={'palette-tab' + (name === category ? ' is-active' : '')}
              onClick={() => setCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="palette-list">
        {items.map(([type, def]) => (
          <button key={type} type="button" className="palette-item" onClick={() => onAdd(type)}>
            <span className="palette-item__title">{def.title}</span>
            <span className="palette-item__desc">{def.desc}</span>
          </button>
        ))}
        {!items.length && <p className="palette-empty">Ничего не найдено.</p>}
      </div>
      <div className="palette-legend">
        <span><i style={{ background: TYPE_COLORS.float }} />число</span>
        <span><i style={{ background: TYPE_COLORS.vec2 }} />вектор</span>
        <span><i style={{ background: TYPE_COLORS.vec4 }} />цвет</span>
      </div>
    </div>
  );
}

function GraphInner({
  nodes,
  edges,
  types,
  selectedId,
  fitSignal,
  onSelect,
  onMoveNode,
  onDeleteNode,
  onDeleteEdge,
  onConnect,
  onAddNode,
  onLoadPreset
}) {
  const { screenToFlowPosition, fitView } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const fittedFor = useRef(-1);
  const graphRef = useRef(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const measuredReady = nodes.every((node) => node.measured && node.measured.width && node.measured.height);

  useEffect(() => {
    if (!nodesInitialized || !measuredReady || fittedFor.current === fitSignal) return undefined;
    const timer = requestAnimationFrame(() => {
      fitView({
        padding: '12%',
        duration: 260,
        minZoom: window.innerWidth < 700 ? 0.62 : 0.2
      });
      fittedFor.current = fitSignal;
    });
    return () => cancelAnimationFrame(timer);
  }, [fitSignal, fitView, nodesInitialized, measuredReady]);

  const connectedByNode = useMemo(() => {
    const map = new Map();
    for (const edge of edges) {
      const list = map.get(edge.to.node) || [];
      list.push(edge.to.port);
      map.set(edge.to.node, list);
    }
    return map;
  }, [edges]);

  const rfNodes = useMemo(() => nodes.map((node) => ({
    id: String(node.id),
    type: 'effect',
    position: { x: node.x, y: node.y },
    measured: node.measured,
    selected: node.id === selectedId,
    deletable: node.type !== 'output',
    data: {
      node,
      connected: connectedByNode.get(node.id) || [],
      onDelete: onDeleteNode,
      onSetting: (id, key, value) => {
        onMoveNode(id, { settingsPatch: { [key]: value } });
      },
      onValue: (id, key, value) => {
        onMoveNode(id, { valuesPatch: { [key]: value } });
      }
    }
  })), [nodes, selectedId, connectedByNode, onDeleteNode, onMoveNode]);

  const rfEdges = useMemo(() => edges.map((edge) => {
    const id = edge.from.node + '-out-' + edge.to.node + '-' + edge.to.port;
    return {
      id,
      source: String(edge.from.node),
      target: String(edge.to.node),
      sourceHandle: 'out',
      targetHandle: edge.to.port,
      type: 'effect',
      deletable: true,
      markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: '#788692' },
      data: { onDelete: onDeleteEdge }
    };
  }), [edges, onDeleteEdge]);

  const handleNodesChange = useCallback((changes) => {
    for (const change of changes) {
      if (change.type === 'position' && change.position) {
        onMoveNode(Number(change.id), { x: change.position.x, y: change.position.y });
      } else if (change.type === 'dimensions' && change.dimensions) {
        onMoveNode(Number(change.id), {
          measured: { width: change.dimensions.width, height: change.dimensions.height }
        });
      } else if (change.type === 'remove') {
        onDeleteNode(Number(change.id));
      }
    }
  }, [onMoveNode, onDeleteNode]);

  const handleEdgesChange = useCallback((changes) => {
    for (const change of changes) {
      if (change.type === 'remove') onDeleteEdge(change.id);
    }
  }, [onDeleteEdge]);

  const isValidConnection = useCallback((connection) => {
    if (!connection.source || !connection.target) return false;
    if (connection.source === connection.target) return false;
    const source = nodes.find((n) => n.id === Number(connection.source));
    const target = nodes.find((n) => n.id === Number(connection.target));
    if (!source || !target || source.type === 'output') return false;
    if (reaches(target.id, source.id, edges)) return false;
    const input = (NODE_DEFS[target.type].inputs || []).find((item) => item.n === connection.targetHandle);
    if (!input) return false;
    const sourceType = types[source.id];
    if (!sourceType) return true;
    const inputType = input.type || 'float';
    if (inputType === 'float') return sourceType === 'float';
    if (inputType === sourceType) return true;
    return Boolean(input.relax) && sourceType === 'float';
  }, [nodes, edges, types]);

  const addFromPalette = useCallback((type) => {
    const rect = graphRef.current ? graphRef.current.getBoundingClientRect() : null;
    const center = rect
      ? screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
      : { x: 200, y: 200 };
    const width = 250;
    const height = 140;
    const offsets = [
      [0, 0], [300, 0], [-300, 0], [0, 210], [0, -210],
      [300, 210], [-300, 210], [600, 0], [-600, 0], [0, 420]
    ];
    let point = { x: center.x - width / 2, y: center.y - 70 };
    for (const [dx, dy] of offsets) {
      const candidate = { x: center.x - width / 2 + dx, y: center.y - 70 + dy };
      const clash = nodes.some((node) => {
        const nodeWidth = (node.measured && node.measured.width) || 250;
        const nodeHeight = (node.measured && node.measured.height) || 120;
        return candidate.x < node.x + nodeWidth + 18 &&
          candidate.x + width + 18 > node.x &&
          candidate.y < node.y + nodeHeight + 18 &&
          candidate.y + height + 18 > node.y;
      });
      if (!clash) {
        point = candidate;
        break;
      }
    }
    onAddNode(type, point.x, point.y);
    setPaletteOpen(false);
  }, [nodes, onAddNode, screenToFlowPosition]);

  return (
    <div className="graph-shell" ref={graphRef}>
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onNodeClick={(_, node) => onSelect(Number(node.id))}
        onPaneClick={() => onSelect(null)}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        minZoom={0.25}
        maxZoom={1.6}
        snapToGrid
        snapGrid={[10, 10]}
        deleteKeyCode={['Backspace', 'Delete']}
      >
        <Background gap={22} size={1} color="#26333d" />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
      <div className="graph-toolbar">
        <button type="button" className="button button--small" onClick={() => setPaletteOpen((open) => !open)}>
          Добавить узел
        </button>
        <select
          className="select select--small"
          value=""
          aria-label="Загрузить пресет графа"
          onChange={(event) => {
            if (event.target.value) onLoadPreset(event.target.value);
          }}
        >
          <option value="">Пресет</option>
          {GRAPH_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>{preset.name}</option>
          ))}
        </select>
        <button
          type="button"
          className="button button--small button--ghost"
          onClick={() => fitView({
            padding: '12%',
            duration: 260,
            minZoom: window.innerWidth < 700 ? 0.62 : 0.2
          })}
        >
          Вписать
        </button>
      </div>
      {paletteOpen && <NodePalette onAdd={addFromPalette} onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}

export default function GraphEditor(props) {
  return (
    <ReactFlowProvider>
      <GraphInner {...props} />
    </ReactFlowProvider>
  );
}
