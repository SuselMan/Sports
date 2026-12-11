import React from 'react';
import Button from '@uikit/components/Button/Button';
import Input from '@uikit/components/Input/Input';
import Toggle from '@uikit/components/Toggle/Toggle';
import { healthSettings, saveHealthSettings, sendHealthData, localBackup, importBackup } from '../offline/healthExport';
import styles from './HealthConnection.module.css';

export default function HealthConnection() {
  const [settings, setSettings] = React.useState(healthSettings);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const backupInput = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const refresh = () => setSettings(healthSettings());
    window.addEventListener('kektrack-sync-state', refresh);
    return () => window.removeEventListener('kektrack-sync-state', refresh);
  }, []);

  const update = (patch: Partial<typeof settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveHealthSettings(next);
  };

  const send = async () => {
    setBusy(true);
    setMessage('Отправляю…');
    try {
      await sendHealthData(true);
      setSettings(healthSettings());
      setMessage('Данные получены проектом «Здоровье»');
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  };

  const saveBackup = async () => {
    try {
      const text = JSON.stringify(await localBackup(), null, 2);
      const native = (window as any).KektrackNative;
      if (native?.backup) {
        native.backup(text);
      } else {
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'kektrack-backup.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    } catch {
      setMessage('Не удалось создать копию');
    }
  };

  const restoreBackup: React.ChangeEventHandler<HTMLInputElement> = async (e) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      await importBackup(await file.text());
      setMessage('Копия восстановлена. Открой главную страницу для обновления.');
    } catch (err: any) {
      setMessage(err.message);
    }
  };

  return (
    <section className={styles.root}>
      <h2>Подключение к «Здоровью»</h2>
      <p>Упражнения, подходы и показатели попадут в общую активность и будут доступны при подготовке рекомендаций. Записи остаются на устройстве.</p>
      <div className={styles.switchRow}>
        <span>Отправлять данные</span>
        <Toggle
          aria-label="Отправлять данные"
          checked={settings.enabled}
          callback={() => update({ enabled: !settings.enabled })}
        />
      </div>
      <Input
        id="health-endpoint"
        label="Адрес подключения"
        type="url"
        placeholder="https://…/api/kektrack"
        value={settings.endpoint}
        onChange={(e) => update({ endpoint: e.target.value })}
      />
      <Input
        id="health-token"
        label="Токен подключения"
        type="password"
        autoComplete="off"
        value={settings.token}
        onChange={(e) => update({ token: e.target.value })}
      />
      <p>Адрес и отдельный токен находятся на странице «Подключить Kektrack» в твоём проекте здоровья.</p>
      <Button disabled={busy || !settings.enabled} onClick={send}>Отправить сейчас</Button>
      <p role="status">{message || settings.error || (settings.lastSent ? `Последняя отправка: ${new Date(settings.lastSent).toLocaleString('ru')}` : 'Данные ещё не отправлялись')}</p>
      <small>Автоотправка работает, пока приложение открыто, и при возвращении в него. Без сети продолжай записывать: история отправится при следующем подключении. После выключения отправки уже полученные записи остаются в «Здоровье».</small>
      <h3>Перенос и резервная копия</h3>
      <Button type="secondary" onClick={saveBackup}>Сохранить копию</Button>
      <Button type="secondary" onClick={() => backupInput.current?.click()}>Восстановить из JSON</Button>
      <input ref={backupInput} type="file" accept="application/json,.json" hidden onChange={restoreBackup} />
      <small>Копия содержит личные записи, без токена. История из браузера автоматически в APK не переносится: сохрани копию в веб-версии и восстанови здесь.</small>
    </section>
  );
}
