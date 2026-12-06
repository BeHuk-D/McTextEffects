import { useEffect, useRef, useState } from 'react';
import { PreviewEngine } from '../lib/previewEngine.js';

export default function PreviewPane({
  code,
  paramDefs,
  params,
  text,
  trigger,
  shadow,
  playing,
  onTogglePlay,
  compact
}) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const timeRef = useRef(0);
  const playingRef = useRef(playing);
  const [engineError, setEngineError] = useState('');
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const engine = new PreviewEngine(canvas);
    engineRef.current = engine;
    if (!engine.available) {
      setAvailable(false);
      return undefined;
    }
    const observer = new ResizeObserver(() => engine.resize());
    observer.observe(canvas.parentElement);
    engine.resize();
    let frameId = 0;
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playingRef.current) timeRef.current = (timeRef.current + dt / 1200) % 1;
      engine.render(timeRef.current);
      frameId = requestAnimationFrame(frame);
    };
    frameId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const error = engine.update({ code, paramDefs, params, text, trigger, shadow });
    setEngineError(error || '');
    engine.render(timeRef.current);
  }, [code, paramDefs, params, text, trigger, shadow]);

  return (
    <section className={'preview' + (compact ? ' preview--compact' : '')}>
      <div className="preview__head">
        <h2 className="preview__title">Предпросмотр</h2>
        <button type="button" className="button button--small button--ghost" onClick={onTogglePlay}>
          {playing ? 'Пауза' : 'Продолжить'}
        </button>
      </div>
      <div className="preview__stage">
        <canvas ref={canvasRef} className="preview__canvas" aria-label="Предпросмотр эффекта текста" />
        {!available && (
          <p className="preview__fallback">WebGL2 недоступен. Включи аппаратное ускорение в браузере.</p>
        )}
        {available && engineError && (
          <div className="preview__error">
            <pre>{engineError}</pre>
          </div>
        )}
      </div>
    </section>
  );
}
