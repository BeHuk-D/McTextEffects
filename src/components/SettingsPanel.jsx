import { useEffect, useRef, useState } from 'react';

export default function SettingsPanel({
  text,
  trigger,
  shadow,
  onText,
  onTrigger,
  onShadow,
  pack,
  packError,
  packBusy,
  baseLoading,
  colorWarning,
  onImport,
  onExport,
  onExportFiles,
  exportBusy,
  command,
  onToast,
  hideScene
}) {
  const fileRef = useRef(null);
  const commandRef = useRef(null);
  const [triggerText, setTriggerText] = useState(trigger.toUpperCase());

  useEffect(() => {
    setTriggerText(trigger.toUpperCase());
  }, [trigger]);

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(command);
      onToast('Команда скопирована');
    } catch {
      const range = document.createRange();
      if (commandRef.current) {
        range.selectNodeContents(commandRef.current);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
      onToast('Текст выделен. Нажми Ctrl+C.');
    }
  };

  return (
    <aside className="panel settings-panel">
      {!hideScene && <section className="panel-section">
        <h2 className="panel__title">Сцена</h2>
        <label className="field">
          <span className="field-label">Текст</span>
          <textarea
            className="field-input field-textarea"
            rows={3}
            value={text}
            onChange={(event) => onText(event.target.value)}
          />
        </label>
        <label className="field">
          <span className="field-label">Цвет-триггер</span>
          <span className="color-setting__row">
            <input
              className="color-dot color-dot--large"
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(trigger) ? trigger : '#ffffff'}
              onChange={(event) => onTrigger(event.target.value)}
            />
            <input
              className="field-input"
              type="text"
              value={triggerText}
              onChange={(event) => {
                const value = event.target.value.trim();
                setTriggerText(value);
                if (/^#[0-9a-f]{6}$/i.test(value)) onTrigger(value.toLowerCase());
              }}
              onBlur={() => {
                if (!/^#[0-9a-f]{6}$/i.test(triggerText)) setTriggerText(trigger.toUpperCase());
              }}
            />
          </span>
        </label>
        {colorWarning && <p className="warn">{colorWarning}</p>}
        <label className="check-field">
          <input type="checkbox" checked={shadow} onChange={(event) => onShadow(event.target.checked)} />
          <span>Тень с эффектом</span>
        </label>
      </section>}

      <section className="panel-section">
        <h2 className="panel__title">Ресурспак</h2>
        <input
          ref={fileRef}
          className="sr-only"
          type="file"
          accept=".zip,application/zip"
          onChange={(event) => {
            const file = event.target.files && event.target.files[0];
            event.target.value = '';
            if (file) onImport(file);
          }}
        />
        <div className="pack-row">
          <span className={'pack-name' + (pack ? '' : ' is-empty')}>
            {pack
              ? pack.bundled ? 'Встроенный Text_Effects' : pack.name
              : baseLoading ? 'Загружаю встроенный Text_Effects' : 'Ресурспак не загружен'}
          </span>
          <button
            type="button"
            className="button button--small button--ghost"
            onClick={() => fileRef.current && fileRef.current.click()}
            disabled={packBusy}
          >
            {packBusy ? 'Читаю' : pack ? 'Заменить' : 'Загрузить'}
          </button>
        </div>
        {packError && <p className="warn">{packError}</p>}
        <p className="note">
          {pack && pack.bundled
            ? 'Экспорт соберёт полный ресурспак Text_Effects с твоим эффектом.'
            : pack
              ? 'Экспорт соберёт копию этого пака с эффектом.'
              : baseLoading
                ? 'Готовлю встроенный Text_Effects.'
                : 'Встроенный пак не загрузился. Выбери свой zip.'}
        </p>
        <button
          type="button"
          className="button button--primary button--block"
          onClick={onExport}
          disabled={exportBusy || (baseLoading && !pack) || Boolean(colorWarning)}
        >
          {exportBusy ? 'Собираю' : 'Скачать ресурспак'}
        </button>
        {pack && (
          <button
            type="button"
            className="button button--ghost button--block button--spaced"
            onClick={onExportFiles}
            disabled={exportBusy}
          >
            Только GLSL и конфиг
          </button>
        )}
      </section>

      <section className="panel-section">
        <h2 className="panel__title">Команда</h2>
        <div className="command-row">
          <code ref={commandRef} className="command">{command}</code>
          <button type="button" className="button button--small button--ghost" onClick={copyCommand}>
            Копировать
          </button>
        </div>
      </section>
    </aside>
  );
}
