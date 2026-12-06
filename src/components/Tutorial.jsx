import { useEffect, useMemo, useRef, useState } from 'react';

const REPO_URL = 'https://github.com/BeHuk-D/McTextEffects';

const STANDARD_STEPS = [
  {
    selector: '.mode-switch',
    title: 'Два режима',
    text: 'Стандартный даёт готовые стили и простые настройки. Расширенный открывает схему из узлов.'
  },
  {
    selector: '.style-grid',
    title: 'Выбери стиль',
    text: 'Девять готовых движений и цветовых эффектов. Начни с «Волны» или «Пульса».'
  },
  {
    selector: '.settings-group',
    title: 'Настрой характер',
    text: 'Скорость, сила и разброс по буквам. Цвета меняются чуть ниже.'
  },
  {
    selector: '.preview__head',
    title: 'Проверь в предпросмотре',
    text: 'Текст двигается в реальном времени. Кнопка «Пауза» останавливает кадр.'
  },
  {
    selector: '.settings-panel .color-setting',
    title: 'Цвет-триггер',
    text: 'Этот цвет запускает эффект в игре. Готовая команда для проверки уже собрана ниже.'
  },
  {
    selector: '.settings-panel .button--primary',
    title: 'Скачай ресурспак',
    text: 'Кнопка собирает полный zip с эффектом. Положи его в папку resourcepacks.'
  }
];

const ADVANCED_STEPS = [
  {
    selector: '.graph-column__head',
    title: 'Схема эффекта',
    text: 'ПКМ по пустому месту открывает добавление узла. Связи тянутся от выхода к входу.'
  },
  {
    selector: '.graph-toolbar',
    title: 'Добавляй узлы',
    text: 'Кнопка «Добавить узел» и пресеты графа. ПКМ по схеме ставит узел прямо под курсор.'
  },
  {
    selector: '.effect-node',
    title: 'Входы и выходы',
    text: 'У каждого порта подписан тип: число, вектор или цвет. Цвет точки совпадает с типом.'
  },
  {
    selector: '.advanced-side__body',
    title: 'Настрой выбранный узел',
    text: 'Кликни по узлу, чтобы открыть его настройки. Во вкладке «Параметры» собраны ползунки из узлов «Ползунок».'
  },
  {
    selector: '.side-tabs',
    title: 'Пак и GLSL',
    text: 'Во вкладке «Пак» лежит экспорт ресурспака, а в «GLSL» — готовый код эффекта.'
  }
];

function placeTooltip(rect) {
  const width = Math.min(344, window.innerWidth - 24);
  let left = rect.left + rect.width / 2 - width / 2;
  left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
  const below = rect.bottom + 250 < window.innerHeight;
  const top = below ? rect.bottom + 14 : Math.max(12, rect.top - 240);
  return { left, top, width };
}

export default function Tutorial({ open, track, onStartTrack, onClose }) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState(null);
  const [tip, setTip] = useState(null);
  const nextRef = useRef(null);
  const steps = useMemo(() => {
    if (track === 'standard') return STANDARD_STEPS;
    if (track === 'advanced') return ADVANCED_STEPS;
    return [];
  }, [track]);
  const welcome = track === 'welcome';

  useEffect(() => {
    setStep(0);
  }, [track, open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || welcome) {
      setRect(null);
      setTip(null);
      return undefined;
    }
    const current = steps[step];
    if (!current) return undefined;
    let attempts = 0;
    let timer = 0;
    const measure = () => {
      const target = document.querySelector(current.selector);
      if (!target) {
        setRect(null);
        setTip(null);
        attempts++;
        if (attempts < 12) timer = setTimeout(measure, 120);
        return;
      }
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
      requestAnimationFrame(() => {
        const box = target.getBoundingClientRect();
        if (box.width < 2 || box.height < 2) {
          timer = setTimeout(measure, 120);
          return;
        }
        setRect(box);
        setTip(placeTooltip(box));
      });
    };
    timer = setTimeout(measure, 120);
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [open, welcome, steps, step]);

  useEffect(() => {
    if (open && nextRef.current) nextRef.current.focus();
  }, [open, step, track]);

  if (!open) return null;

  if (welcome) {
    return (
      <div className="tutorial-root">
        <div className="tutorial-blocker" />
        <div className="tutorial-welcome" role="dialog" aria-modal="true" aria-labelledby="tutorial-welcome-title">
          <h2 id="tutorial-welcome-title" className="tutorial-welcome__title">McTextEffects</h2>
          <p className="tutorial-welcome__lead">
            Собери эффект текста для Minecraft и скачай готовый ресурспак.
          </p>
          <div className="tutorial-tracks">
            <button type="button" className="tutorial-track" onClick={() => onStartTrack('standard')}>
              <span className="tutorial-track__name">Стандартный режим</span>
              <span className="tutorial-track__hint">Готовые стили и ползунки. Без узлов и математики.</span>
            </button>
            <button type="button" className="tutorial-track" onClick={() => onStartTrack('advanced')}>
              <span className="tutorial-track__name">Расширенный режим</span>
              <span className="tutorial-track__hint">Схема из узлов для своих эффектов.</span>
            </button>
          </div>
          <div className="tutorial-welcome__foot">
            <button type="button" className="button button--ghost button--small" onClick={onClose}>
              Пропустить
            </button>
            <a className="tutorial-source" href={REPO_URL} target="_blank" rel="noreferrer">
              Открытый исходный код на GitHub ↗
            </a>
          </div>
        </div>
      </div>
    );
  }

  const current = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="tutorial-root">
      <div className="tutorial-blocker" />
      {rect && (
        <div
          className="tutorial-ring"
          style={{ left: rect.left - 4, top: rect.top - 4, width: rect.width + 8, height: rect.height + 8 }}
        />
      )}
      <div
        className={'tutorial-tip' + (tip ? '' : ' tutorial-tip--center')}
        style={tip ? { left: tip.left, top: tip.top, width: tip.width } : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
      >
        <span className="tutorial-count">{step + 1} из {steps.length}</span>
        <h2 id="tutorial-title" className="tutorial-title">{current.title}</h2>
        <p className="tutorial-text">{current.text}</p>
        <div className="tutorial-actions">
          <button type="button" className="button button--ghost button--small" onClick={onClose}>
            Пропустить
          </button>
          <div className="tutorial-nav">
            {step > 0 && (
              <button type="button" className="button button--small" onClick={() => setStep((value) => value - 1)}>
                Назад
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              className="button button--primary button--small"
              onClick={() => {
                if (last) onClose();
                else setStep((value) => value + 1);
              }}
            >
              {last ? 'Готово' : 'Далее'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
