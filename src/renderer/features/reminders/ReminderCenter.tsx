/**
 * Centre de notifications (A4, UC-15) : bouton « Rappels » avec le nombre, panneau « Rappels du jour » (retards, jalons,
 * réunions, échéances proches, décisions) et réglages des rappels de ce poste. Il ne fait que lire : aucune écriture au
 * nom d'un compte ; seuls les réglages du poste s'écrivent (`shell.setReminderSettings`). Pas d'acquittement ni de report :
 * la liste du jour est recalculée à chaque lecture, au changement de données et à minuit.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { ReminderFrequency, ReminderSettings } from '../../../core/contracts/api/shell';
import type { Reminders } from '../../../core/reminders/compute';
import { call, onAppEvent, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';
import { useNavigation, type Route } from '../../shell/navigation';
import { cancelReminders, loadRemindersShared, localToday, type RemindersLoad } from './data';
import {
  NO_SKIPPED,
  REMINDERS_EMPTY,
  SETTINGS_NOTE,
  SETTINGS_UNAVAILABLE,
  STATION_NOTE,
  badgeName,
  centerGroups,
  lineMeta,
  lineRoute,
  skippedMessages,
  todayInWords,
  type Skipped,
} from './reminders-model';
import './reminders.css';

export interface SettingsView {
  /** Faux hors application de bureau (`shell.getReminderSettings` non pris en charge). */
  available: boolean;
  enabled: boolean;
  frequency: ReminderFrequency;
}

const UNAVAILABLE: SettingsView = { available: false, enabled: true, frequency: 'launch' };

/** Panneau (présentation seule, rendu statique testé). */
export function ReminderPanel({
  reminders,
  today,
  settings,
  skipped,
  onOpen,
  onSettings,
  settingsError,
  onClose,
}: {
  reminders: Reminders;
  today: string;
  settings: SettingsView;
  skipped: Skipped;
  onOpen: (route: Route) => void;
  onSettings: (patch: Partial<ReminderSettings>) => void;
  settingsError: ApiError | null;
  onClose?: () => void;
}) {
  const groups = centerGroups(reminders);
  const missing = skippedMessages(skipped);
  const name = useId();
  const off = !settings.available;
  return (
    <div className="reminders-panel" data-testid="reminders-panel">
      <div className="reminders-head">
        <div>
          <h2>Rappels du jour</h2>
          <p className="muted small reminders-date">{todayInWords(today)}</p>
        </div>
        {onClose && (
          <Button size="sm" onClick={onClose}>
            Fermer
          </Button>
        )}
      </div>
      {missing.map((m) => (
        <div key={m} className="banner banner-info" role="status">
          {m}
        </div>
      ))}
      {groups.length === 0 && missing.length === 0 && <p role="status">{REMINDERS_EMPTY}</p>}
      {groups.map((g) => (
        <section key={g.key} className="reminders-group" aria-label={g.label} data-group={g.key}>
          <h3>
            {g.label} ({g.lines.length})
          </h3>
          <ul className="reminders-list">
            {g.lines.map((l) => (
              <li key={`${l.group}:${l.itemId ?? l.phaseKey}`}>
                <button type="button" className="reminders-line" data-reminder-ref={l.ref ?? undefined} onClick={() => onOpen(lineRoute(l))}>
                  {l.ref && <span className="ref">{l.ref}</span>}
                  {l.title}
                  <span className="reminders-meta">{lineMeta(l)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <fieldset className="reminders-settings" data-testid="reminders-settings">
        <legend>Réglages des rappels</legend>
        <label className="reminders-choice">
          <input type="checkbox" checked={settings.enabled} disabled={off} onChange={(e) => onSettings({ enabled: e.target.checked })} />
          Notification de bureau
        </label>
        <label className="reminders-choice">
          <input type="radio" name={name} checked={settings.frequency === 'launch'} disabled={off} onChange={() => onSettings({ frequency: 'launch' })} />
          Au lancement de l’application
        </label>
        <label className="reminders-choice">
          <input type="radio" name={name} checked={settings.frequency === 'daily'} disabled={off} onChange={() => onSettings({ frequency: 'daily' })} />
          Une fois par jour
        </label>
        {off && <p className="muted small reminders-note">{SETTINGS_UNAVAILABLE}</p>}
        <p className="muted small reminders-note">{SETTINGS_NOTE}</p>
        <p className="muted small reminders-note">{STATION_NOTE}</p>
        <ErrorBanner error={settingsError} />
      </fieldset>
    </div>
  );
}

const EMPTY_LOAD: RemindersLoad = {
  today: '',
  reminders: { groups: [], counts: { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0 }, total: 0 },
  skipped: NO_SKIPPED,
  boardProjects: [],
};

export function ReminderCenter() {
  const { navigate } = useNavigation();
  const [data, setData] = useState<RemindersLoad | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<SettingsView>(UNAVAILABLE);
  const [settingsError, setSettingsError] = useState<ApiError | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const dayRef = useRef('');

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const read = (fresh: boolean) => {
      loadRemindersShared(fresh).then(
        (d) => {
          if (!live) return;
          dayRef.current = d.today;
          setData(d);
          setError(null);
        },
        (e) => {
          // Chargement dépassé par un plus récent (ou espace quitté) : le suivant s'affiche, rien n'est dit.
          if (!live || (e instanceof Error && e.name === 'SupersededLoadError')) return;
          setError(toApiError(e));
        },
      );
    };
    read(false);
    const off = onAppEvent('data.changed', () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => read(true), 400);
    });
    // Minuit, application ouverte : la date change, la liste est recalculée.
    const midnight = setInterval(() => {
      if (dayRef.current && localToday() !== dayRef.current) read(true);
    }, 30_000);
    return () => {
      live = false;
      off();
      clearInterval(midnight);
      if (timer) clearTimeout(timer);
      cancelReminders();
    };
  }, []);

  const readSettings = () =>
    call('shell.getReminderSettings').then(
      (s) => setSettings({ available: true, enabled: s.enabled, frequency: s.frequency }),
      () => setSettings(UNAVAILABLE),
    );
  useEffect(() => {
    void readSettings();
  }, [open]);

  // Le changement s'applique tout de suite à l'écran ; la valeur écrite par le poste le confirme, une erreur est dite et le réglage relu.
  const change = (patch: Partial<ReminderSettings>) => {
    setSettingsError(null);
    setSettings((prev) => ({ ...prev, ...patch }));
    call('shell.setReminderSettings', patch).then(
      (s) => setSettings({ available: true, enabled: s.enabled, frequency: s.frequency }),
      (e) => {
        setSettingsError(toApiError(e));
        void readSettings();
      },
    );
  };

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const view = data ?? EMPTY_LOAD;
  const total = view.reminders.total;
  return (
    <div
      className="reminders"
      data-testid="reminder-center"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          close();
        }
      }}
    >
      <button
        type="button"
        ref={button}
        className="btn btn-secondary btn-sm reminders-button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={badgeName(total)}
        data-testid="reminders-button"
        onClick={() => setOpen((v) => !v)}
      >
        Rappels
        <span className="reminders-count" aria-hidden="true">
          {total}
        </span>
      </button>
      {open && (
        <div id={panelId} role="region" aria-label="Rappels du jour">
          {error && <ErrorBanner error={error} />}
          {data ? (
            <ReminderPanel
              reminders={data.reminders}
              today={data.today}
              settings={settings}
              skipped={data.skipped}
              settingsError={settingsError}
              onSettings={change}
              onClose={close}
              onOpen={(route) => {
                setOpen(false);
                navigate(route);
              }}
            />
          ) : (
            !error && <div className="reminders-panel">Chargement…</div>
          )}
        </div>
      )}
    </div>
  );
}
