import { useEffect, useMemo, useRef, useState } from 'react';
import AdvancedPanel from './components/AdvancedPanel.jsx';
import PreviewPane from './components/PreviewPane.jsx';
import SettingsPanel from './components/SettingsPanel.jsx';
import StandardPanel from './components/StandardPanel.jsx';
import Tutorial from './components/Tutorial.jsx';
import {
  NODE_DEFS,
  defaultGraph,
  generateGraphCode,
  makeNode,
  presetGraph,
  reaches,
  sanitizeGraph,
  uniqueParamName
} from './lib/nodes.js';
import { sanitizeStandard, standardPatch, standardToGraph } from './lib/standard.js';
import {
  checkTrigger,
  downloadBlob,
  exportFiles,
  loadBundledPack,
  patchPack,
  pickFreeColor,
  readPack
} from './lib/pack.js';

const STORE_KEY = 'te-studio-v2';
const OLD_STORE_KEY = 'te-lab-v1';
const TUTORIAL_KEY = 'mctexteffects-tutorial-v1';
const REPO_URL = 'https://github.com/BeHuk-D/McTextEffects';

function loadInitial() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
  } catch {
    saved = null;
  }
  if (!saved) {
    try {
      const old = JSON.parse(localStorage.getItem(OLD_STORE_KEY) || 'null');
      if (old && old.graph) saved = old;
    } catch {
      saved = null;
    }
  }
  const standard = sanitizeStandard(saved && saved.standard);
  const graph = sanitizeGraph(saved && saved.graph) || defaultGraph();
  const mode = saved && (saved.mode === 'advanced' || saved.mode === 'nodes') ? 'advanced' : 'standard';
  const text = saved && typeof saved.text === 'string' ? saved.text : 'С Новым годом!';
  const trigger = saved && /^#[0-9a-f]{6}$/i.test(saved.trigger || '')
    ? saved.trigger.toLowerCase()
    : '#f8f8dc';
  const shadow = saved && typeof saved.shadow === 'boolean' ? saved.shadow : true;
  const params = saved && saved.params && typeof saved.params === 'object' ? saved.params : {};
  return { standard, graph, mode, text, trigger, shadow, params };
}

function parseEdgeId(id) {
  const text = String(id);
  const split = text.indexOf('-out-');
  if (split < 0) return null;
  const from = Number(text.slice(0, split));
  const rest = text.slice(split + 5);
  const dash = rest.indexOf('-');
  if (dash < 0) return null;
  const to = Number(rest.slice(0, dash));
  const port = rest.slice(dash + 1);
  if (!Number.isFinite(from) || !Number.isFinite(to) || !port) return null;
  return { from, to, port };
}

export default function App() {
  const [initial] = useState(loadInitial);
  const [mode, setMode] = useState(initial.mode);
  const [standard, setStandard] = useState(initial.standard);
  const [graph, setGraph] = useState(initial.graph);
  const [text, setText] = useState(initial.text);
  const [trigger, setTrigger] = useState(initial.trigger);
  const [shadow, setShadow] = useState(initial.shadow);
  const [params, setParams] = useState(initial.params);
  const [selectedId, setSelectedId] = useState(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [pack, setPack] = useState(null);
  const [packError, setPackError] = useState('');
  const [baseError, setBaseError] = useState('');
  const [packBusy, setPackBusy] = useState(false);
  const [baseLoading, setBaseLoading] = useState(true);
  const [exportBusy, setExportBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [tutorialOpen, setTutorialOpen] = useState(() => {
    try {
      return !localStorage.getItem(TUTORIAL_KEY);
    } catch {
      return true;
    }
  });
  const [tutorialTrack, setTutorialTrack] = useState('welcome');
  const toastTimer = useRef(0);

  const showToast = (message, duration = 2800) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), duration);
  };

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useEffect(() => {
    let cancelled = false;
    loadBundledPack()
      .then((loaded) => {
        if (!cancelled) setPack((current) => current || loaded);
      })
      .catch((error) => {
        if (!cancelled) {
          setBaseError('Встроенный ресурспак не загрузился. ' + (error && error.message ? error.message : ''));
        }
      })
      .finally(() => {
        if (!cancelled) setBaseLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({
          mode,
          standard,
          graph,
          text,
          trigger,
          shadow,
          params
        }));
      } catch {
        return;
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [mode, standard, graph, text, trigger, shadow, params]);

  const effectiveGraph = useMemo(() => (
    mode === 'standard' ? standardToGraph(standard) : graph
  ), [mode, standard, graph]);

  const generated = useMemo(() => {
    try {
      const result = generateGraphCode(effectiveGraph.nodes, effectiveGraph.edges);
      return { ...result, error: '' };
    } catch (error) {
      return {
        code: '',
        types: {},
        paramDefs: [],
        error: error && error.message ? error.message : 'Не удалось собрать эффект.'
      };
    }
  }, [effectiveGraph]);

  const paramKey = generated.paramDefs.map((d) => d.name + ':' + d.min + ':' + d.max + ':' + d.kind).join('|');

  useEffect(() => {
    setParams((previous) => {
      const next = { ...previous };
      let changed = false;
      for (const def of generated.paramDefs) {
        if (def.kind === 'float') {
          const value = Number(next[def.name]);
          if (!Number.isFinite(value)) {
            next[def.name] = def.def;
            changed = true;
          } else {
            const clamped = Math.min(def.max, Math.max(def.min, value));
            if (clamped !== value) {
              next[def.name] = clamped;
              changed = true;
            }
          }
        }
      }
      return changed ? next : previous;
    });
  }, [paramKey, generated.paramDefs]);

  const colorWarning = pack ? checkTrigger(trigger, pack.used, shadow) : '';
  const command = '/title @a title {"text":' + JSON.stringify(text) + ',"color":"' + trigger.toUpperCase() + '"}';
  const selectedNode = graph.nodes.find((node) => node.id === selectedId) || null;

  const updateNode = (id, patch) => {
    setGraph((current) => ({
      ...current,
      nodes: current.nodes.map((node) => {
        if (node.id !== id) return node;
        let next = node;
        if (Number.isFinite(patch.x) || Number.isFinite(patch.y)) {
          next = {
            ...next,
            x: Number.isFinite(patch.x) ? patch.x : next.x,
            y: Number.isFinite(patch.y) ? patch.y : next.y
          };
        }
        if (patch.settingsPatch) next = { ...next, settings: { ...next.settings, ...patch.settingsPatch } };
        if (patch.valuesPatch) next = { ...next, values: { ...next.values, ...patch.valuesPatch } };
        if (patch.measured) next = { ...next, measured: patch.measured };
        return next;
      })
    }));
  };

  const deleteNode = (id) => {
    setGraph((current) => {
      const node = current.nodes.find((item) => item.id === id);
      if (!node || node.type === 'output') return current;
      return {
        ...current,
        nodes: current.nodes.filter((item) => item.id !== id),
        edges: current.edges.filter((edge) => edge.from.node !== id && edge.to.node !== id)
      };
    });
    setSelectedId((current) => (current === id ? null : current));
  };

  const deleteEdge = (id) => {
    const parsed = parseEdgeId(id);
    if (!parsed) return;
    setGraph((current) => ({
      ...current,
      edges: current.edges.filter((edge) => (
        !(edge.from.node === parsed.from && edge.to.node === parsed.to && edge.to.port === parsed.port)
      ))
    }));
  };

  const addNode = (type, x, y) => {
    if (type === 'output') return;
    const id = graph.nextId;
    const settings = type === 'param' ? { name: uniqueParamName(graph.nodes) } : null;
    const node = makeNode(type, x, y, settings, null, id);
    setGraph((current) => ({
      ...current,
      nodes: current.nodes.concat(node),
      nextId: current.nextId + 1
    }));
    setSelectedId(id);
  };

  const connect = (connection) => {
    if (!connection || !connection.source || !connection.target) return;
    const sourceId = Number(connection.source);
    const targetId = Number(connection.target);
    const port = connection.targetHandle;
    if (sourceId === targetId || !port) return;
    const source = graph.nodes.find((node) => node.id === sourceId);
    const target = graph.nodes.find((node) => node.id === targetId);
    if (!source || !target || source.type === 'output') return;
    const input = (NODE_DEFS[target.type].inputs || []).find((item) => item.n === port);
    if (!input) return;
    if (reaches(targetId, sourceId, graph.edges)) {
      showToast('Такая связь замкнёт схему в кольцо.');
      return;
    }
    const sourceType = generated.types[sourceId];
    const inputType = input.type || 'float';
    if (sourceType) {
      const compatible = inputType === 'float'
        ? sourceType === 'float'
        : sourceType === inputType || (input.relax && sourceType === 'float');
      if (!compatible) {
        showToast('Эти точки не соединяются: ' + inputType + ' и ' + sourceType + '.');
        return;
      }
    }
    setGraph((current) => ({
      ...current,
      edges: current.edges
        .filter((edge) => !(edge.to.node === targetId && edge.to.port === port))
        .concat({ from: { node: sourceId, port: 'out' }, to: { node: targetId, port } })
    }));
  };

  const loadPreset = (presetId) => {
    setGraph(presetGraph(presetId));
    setSelectedId(null);
    setFitSignal((value) => value + 1);
  };

  const convertStandard = () => {
    setGraph(standardToGraph(standard));
    setMode('advanced');
    setSelectedId(null);
    setFitSignal((value) => value + 1);
  };

  const changeStyle = (styleId) => {
    setStandard((current) => ({ ...current, ...standardPatch(styleId) }));
  };

  const openTutorial = () => {
    setTutorialTrack('welcome');
    setTutorialOpen(true);
  };

  const closeTutorial = () => {
    setTutorialOpen(false);
    try {
      localStorage.setItem(TUTORIAL_KEY, '1');
    } catch {
      return;
    }
  };

  const startTutorialTrack = (track) => {
    setMode(track === 'advanced' ? 'advanced' : 'standard');
    if (track === 'advanced') setFitSignal((value) => value + 1);
    setTutorialTrack(track);
  };

  const changeTrigger = (value) => {
    if (/^#[0-9a-f]{6}$/i.test(value)) setTrigger(value.toLowerCase());
  };

  const reconcileTrigger = (nextPack, nextShadow) => {
    const warning = checkTrigger(trigger, nextPack.used, nextShadow);
    if (!warning) return;
    const free = pickFreeColor(nextPack.used, nextShadow, trigger);
    setTrigger(free);
    showToast('Цвет был занят. Выбран ' + free.toUpperCase(), 4200);
  };

  const importPack = async (file) => {
    setPackBusy(true);
    setPackError('');
    try {
      const loaded = await readPack(file);
      setPack(loaded);
      reconcileTrigger(loaded, shadow);
    } catch (error) {
      setPackError('Пак не загружен. ' + (error && error.message ? error.message : 'Неизвестная ошибка.'));
    } finally {
      setPackBusy(false);
    }
  };

  const effectPayload = () => ({
    code: generated.code,
    paramDefs: generated.paramDefs,
    params,
    trigger,
    shadow
  });

  const doExport = async () => {
    if (generated.error) {
      showToast('Сначала исправь схему: ' + generated.error, 5200);
      return;
    }
    setExportBusy(true);
    try {
      let activePack = pack;
      if (!activePack) {
        activePack = await loadBundledPack();
        setPack(activePack);
      }
      const warning = checkTrigger(trigger, activePack.used, shadow);
      if (warning) {
        showToast(warning, 4200);
        return;
      }
      const effect = effectPayload();
      const blob = await patchPack(activePack, effect);
      const name = activePack.bundled
        ? 'McTextEffects_custom.zip'
        : activePack.name.replace(/\.zip$/i, '') + '_custom.zip';
      downloadBlob(blob, name);
      showToast('Ресурспак готов');
    } catch (error) {
      showToast('Экспорт не удался. ' + (error && error.message ? error.message : ''), 6000);
    } finally {
      setExportBusy(false);
    }
  };

  const doExportFiles = async () => {
    if (generated.error) {
      showToast('Сначала исправь схему: ' + generated.error, 5200);
      return;
    }
    if (colorWarning) {
      showToast(colorWarning, 4200);
      return;
    }
    setExportBusy(true);
    try {
      const blob = await exportFiles(effectPayload());
      downloadBlob(blob, 'te_custom.zip');
      showToast('Файлы готовы');
    } catch (error) {
      showToast('Экспорт не удался. ' + (error && error.message ? error.message : ''), 6000);
    } finally {
      setExportBusy(false);
    }
  };

  const previewProps = {
    code: generated.code,
    paramDefs: generated.paramDefs,
    params,
    text,
    trigger,
    shadow,
    playing,
    onTogglePlay: () => setPlaying((value) => !value)
  };

  const settingsProps = {
    text,
    trigger,
    shadow,
    onText: setText,
    onTrigger: changeTrigger,
    onShadow: (value) => {
      setShadow(value);
      if (pack) reconcileTrigger(pack, value);
    },
    pack,
    packError: packError || (!pack ? baseError : ''),
    packBusy,
    baseLoading,
    colorWarning,
    onImport: importPack,
    onExport: doExport,
    onExportFiles: doExportFiles,
    exportBusy,
    command,
    onToast: showToast,
    params,
    onChangeSetting: (id, key, value) => updateNode(id, { settingsPatch: { [key]: value } }),
    onChangeValue: (id, key, value) => updateNode(id, { valuesPatch: { [key]: value } })
  };

  const sceneProps = {
    text,
    trigger,
    shadow,
    onText: setText,
    onTrigger: changeTrigger,
    onShadow: settingsProps.onShadow
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand__name">McTextEffects</span>
          <a className="brand__source" href={REPO_URL} target="_blank" rel="noreferrer">
            Открытый исходный код на GitHub ↗
          </a>
        </div>
        <button
          type="button"
          className="button button--small button--ghost header-tutorial"
          aria-label="Обучение"
          onClick={openTutorial}
        >
          Обучение
        </button>
        <div className="mode-switch" role="group" aria-label="Режим редактора">
          <button
            type="button"
            className={'mode-button' + (mode === 'standard' ? ' is-active' : '')}
            onClick={() => setMode('standard')}
          >
            Стандартный
          </button>
          <button
            type="button"
            className={'mode-button' + (mode === 'advanced' ? ' is-active' : '')}
            onClick={() => {
              setMode('advanced');
              setFitSignal((value) => value + 1);
            }}
          >
            Расширенный
          </button>
        </div>
        <button
          type="button"
          className="button button--primary header-export"
          onClick={doExport}
          disabled={exportBusy}
        >
          {exportBusy ? 'Собираю' : 'Экспорт'}
        </button>
      </header>

      {mode === 'standard' ? (
        <main className="workspace workspace--standard">
          <StandardPanel
            standard={standard}
            onChange={(patch) => setStandard((current) => ({ ...current, ...patch }))}
            onChangeStyle={changeStyle}
            onOpenAdvanced={convertStandard}
          />
          <section className="stage-column">
            <PreviewPane {...previewProps} />
            {generated.error && <p className="warn stage-warn">{generated.error}</p>}
          </section>
          <SettingsPanel {...settingsProps} />
        </main>
      ) : (
        <AdvancedPanel
          graph={graph}
          generated={generated}
          selectedNode={selectedNode}
          fitSignal={fitSignal}
          previewProps={previewProps}
          scene={sceneProps}
          settingsProps={settingsProps}
          onSelect={setSelectedId}
          onMoveNode={updateNode}
          onDeleteNode={deleteNode}
          onDeleteEdge={deleteEdge}
          onConnect={connect}
          onAddNode={addNode}
          onLoadPreset={loadPreset}
          onConvertStandard={convertStandard}
          onParam={(name, value) => setParams((current) => ({ ...current, [name]: value }))}
          onToast={showToast}
        />
      )}

      <Tutorial
        open={tutorialOpen}
        track={tutorialTrack}
        onStartTrack={startTutorialTrack}
        onClose={closeTutorial}
      />

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
