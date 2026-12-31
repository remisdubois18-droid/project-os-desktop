/**
 * Dépôt automatique d'un rapport dans un dossier (D-1545) : une ligne sous les outils du rapport une fois réglé, et sa fenêtre. Tant que
 * personne ne s'en sert, seule la boîte « Exporter… » en parle.
 */
import { useId, useState } from 'react';
import type { ReportDeposit } from '../../../../core/contracts/api/portfolio-reports';
import { monthDayText, rhythmText, WEEKDAYS } from '../../../../core/domain/flow-times';
import { call, toApiError, type ApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { formatDateTime, nearDay, weekdayOf } from '../../../components/dates';
import { SCREEN_EXPORT_FORMATS_LABELS } from '../../../components/print/ScreenExportDialog';
import { useToast } from '../../../components/toast';
import { Button, ErrorBanner, Modal } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';

export const DEPOSIT_ENTRY = 'Le déposer tout seul dans un dossier, chaque semaine ou chaque mois…';

export function useReportDeposit(reportId: string): ReportDeposit | null {
  const q = useQuery(() => call('portfolio.reportDeposits'), [], (n) => n.some((x) => x.entityKind === 'portfolio_report'));
  return q.data?.find((d) => d.reportId === reportId) ?? null;
}

const FORMATS = { pdf: 'en PDF', xlsx: 'en Excel' } as const;
/** Le nom suffit sur la ligne ; le chemin entier est au survol, et dans la fenêtre. */
const folderName = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
const dayOf = (moment: string) => `${weekdayOf(moment.slice(0, 10))} ${nearDay(moment.slice(0, 10))}`;

export function DepositLine({ deposit: d, settled, onSettings }: { deposit: ReportDeposit; settled: () => Promise<void>; onSettings: () => void }) {
  const toast = useToast();
  const { run, busy } = useRunner({ once: true });
  const [error, setError] = useState<ApiError | null>(null);
  const now = () =>
    run(async () => {
      setError(null);
      try {
        await settled();
        toast.success(`Rapport déposé : ${(await call('portfolio.depositReport', { reportId: d.reportId })).path}`);
      } catch (e) {
        setError(toApiError(e));
      }
    });
  return (
    <div className="report-deposit" data-testid="report-deposit">
      <p>
        Déposé tout seul {FORMATS[d.format]}, {rhythmText(d.every, d.at)}, dans « <span title={d.folder}>{folderName(d.folder)}</span> ».
        {d.nextAt && ` Prochain dépôt : ${dayOf(d.nextAt)}.`}
        {d.last && ` Dernier : ${formatDateTime(d.last.at)}.`}
      </p>
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void now()}>
        {busy ? 'Dépôt en cours…' : 'Déposer maintenant'}
      </Button>
      <Button size="sm" variant="ghost" onClick={onSettings}>
        Régler le dépôt…
      </Button>
      {error ? (
        <ErrorBanner error={error} />
      ) : (
        d.problem && (
          <p className="banner banner-warning" role="status">
            Le rapport n’a pas été déposé le {formatDateTime(d.problem.at)}. {d.problem.message} Un nouvel essai se fera tout seul.
          </p>
        )
      )}
    </div>
  );
}

const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export function DepositDialog({ reportId, name, deposit, filtered, settled, onClose }: { reportId: string; name: string; deposit: ReportDeposit | null; /** Filtres posés à l'écran, que le dépôt ne reprend pas. */ filtered: boolean; settled: () => Promise<void>; onClose: () => void }) {
  const id = useId();
  const toast = useToast();
  const { run, busy, error } = useRunner({ once: true });
  const [format, setFormat] = useState(deposit?.format ?? 'pdf');
  const [folder, setFolder] = useState<string | null>(null);
  const [unit, setUnit] = useState(deposit?.every.unit ?? 'week');
  const [weekday, setWeekday] = useState(deposit?.every.unit === 'week' ? deposit.every.days[0]! : 0);
  const [monthDay, setMonthDay] = useState(deposit?.every.unit === 'month' ? deposit.every.day : 1);
  const [at, setAt] = useState(deposit?.at ?? '08:00');
  const shown = folder ?? deposit?.folder ?? null;

  const choose = () =>
    run(async () => {
      const chosen = await call('shell.chooseDirectory', { title: 'Dossier où déposer le rapport', purpose: 'reportDeposit', ...(shown ? { defaultPath: shown } : {}) });
      if (chosen) setFolder(chosen);
    });
  const save = () =>
    run(async () => {
      await settled();
      await call('portfolio.setReportDeposit', { reportId, format, at, every: unit === 'week' ? { unit, days: [weekday] } : { unit, day: monthDay }, ...(folder ? { folderPath: folder } : {}) });
      toast.success('Dépôt automatique enregistré');
      onClose();
    });
  const stop = () =>
    run(async () => {
      await call('portfolio.stopReportDeposit', { reportId });
      toast.success('Dépôt arrêté. Les fichiers déjà déposés restent où ils sont.');
      onClose();
    });

  return (
    <Modal
      title="Déposer le rapport tout seul"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          {deposit && (
            <Button disabled={busy} onClick={() => void stop()}>
              Arrêter le dépôt
            </Button>
          )}
          <Button variant="primary" disabled={busy || !shown || !at} onClick={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="report-deposit-form">
        <p className="muted">Project OS écrit le rapport « {name} » dans un dossier, au jour que vous choisissez. Chaque dépôt est un nouveau fichier, daté.</p>
        <fieldset className="screen-export-formats">
          <legend>Format du fichier</legend>
          {(['pdf', 'xlsx'] as const).map((f) => (
            <label key={f} className="checkbox">
              <input type="radio" name={`${id}-format`} checked={format === f} onChange={() => setFormat(f)} />
              {SCREEN_EXPORT_FORMATS_LABELS[f].label}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Dossier</legend>
          {shown && <p className="report-deposit-folder">{shown}</p>}
          <Button size="sm" disabled={busy} onClick={() => void choose()}>
            {shown ? 'Changer de dossier…' : 'Choisir le dossier…'}
          </Button>
        </fieldset>
        <fieldset>
          <legend>Quand</legend>
          <span className="report-deposit-when">
            <select aria-label="Rythme" value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)}>
              <option value="week">chaque semaine</option>
              <option value="month">chaque mois</option>
            </select>
            {unit === 'week' ? (
              <select aria-label="Jour de la semaine" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
                {WEEKDAYS.map((word, d) => (
                  <option key={word} value={d}>
                    le {word}
                  </option>
                ))}
              </select>
            ) : (
              <select aria-label="Jour du mois" value={monthDay} onChange={(e) => setMonthDay(Number(e.target.value))}>
                {MONTH_DAYS.map((d) => (
                  <option key={d} value={d}>
                    {monthDayText(d)}
                  </option>
                ))}
              </select>
            )}
            <span>à</span>
            <input type="time" aria-label="Heure" value={at} onChange={(e) => setAt(e.target.value)} />
          </span>
        </fieldset>
        <ul className="small muted">
          <li>Toute personne qui ouvre ce dossier peut lire le rapport, sans mot de passe. Il part sans être relu.</li>
          <li>Project OS doit être ouvert et déverrouillé. Sinon, le dépôt se fait à la prochaine ouverture.</li>
          <li>Ce réglage ne vaut que sur cet ordinateur. Les anciens fichiers ne sont jamais effacés.</li>
          {filtered && <li>Les filtres posés à l’écran n’y seront pas. Pour les garder : « Modifier », puis « Garder ces filtres dans le rapport ».</li>}
        </ul>
        <ErrorBanner error={error} />
      </div>
    </Modal>
  );
}
