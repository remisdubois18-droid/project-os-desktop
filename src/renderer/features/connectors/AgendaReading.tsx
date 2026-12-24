/**
 * Relevé de l'agenda d'un compte (Outlook, Google) sur une période, proposé comme réunions d'un projet : sorti de
 * `microsoft/MicrosoftPanel.tsx` (D-587) sans changement pour Outlook. Aucune ligne n'est retenue d'office : la personne coche,
 * puis accepte.
 */
import { useId, useState } from 'react';
import type { ConnectorAnalysis, M365AgendaEntry, M365AgendaReading, SyncChoices } from '../../../core/contracts/api/connectors';
import { agendaWhen } from '../../../core/connectors/microsoft/events';
import { toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { MoreHelp } from '../../components/MoreHelp';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { plural } from '../../components/text';
import { useRunner } from '../../components/use-runner';

const SENSITIVITY_LABELS: Record<M365AgendaEntry['sensitivity'], string> = { normal: 'normal', personal: 'personnel', private: 'privé', confidential: 'confidentiel' };

interface AgendaReadingRequest {
  projectId: string;
  from: string;
  to: string;
  filePath: string;
  includeSensitive?: true;
}

export function AgendaReading({ service, mark, accountId, read: readAgenda }: {
  /** Nom du service dans les phrases. */
  service: 'Outlook' | 'Google Agenda';
  /** Début des attributs de repérage (`data-<mark>-…`). */
  mark: 'm365' | 'google';
  accountId: string;
  read: (p: AgendaReadingRequest) => Promise<M365AgendaReading>;
}) {
  const uid = useId();
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  // DATA-N13 : date du jour du poste (et non en heure universelle, décalée d'un jour entre minuit et 1 ou 2 h à Paris).
  const today = toIsoDate(new Date());
  const [projectId, setProjectId] = useState('');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [filePath, setFilePath] = useState('');
  const [includeSensitive, setIncludeSensitive] = useState(false);
  const [reading, setReading] = useState<M365AgendaReading | null>(null);
  // Choix ligne à ligne et analyse qui leur correspond (son empreinte ne vaut qu'avec eux).
  const [choices, setChoices] = useState<SyncChoices>({});
  const [analysis, setAnalysis] = useState<ConnectorAnalysis | null>(null);
  const [consent, setConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const chosen = projectId || projects.data?.[0]?.id || '';
  const reset = () => {
    setReading(null);
    setAnalysis(null);
    setChoices({});
    setConsent(false);
    setNotice(null);
  };
  const choose = () =>
    run(async () => {
      const path = await call('shell.chooseSaveFile', { title: service === 'Outlook' ? 'Relevé de l’agenda Outlook' : 'Relevé de Google Agenda', defaultPath: service === 'Outlook' ? 'agenda-outlook.ics' : 'google-agenda.ics', filters: [{ name: 'Agenda iCalendar', extensions: ['ics'] }] });
      if (path) {
        setFilePath(path);
        reset();
      }
    });
  const read = () =>
    run(async () => {
      reset();
      const r = await readAgenda({ projectId: chosen, from, to, filePath, ...(includeSensitive ? { includeSensitive: true } : {}) });
      setReading(r);
      // Rien n'est retenu d'office : le relevé rend chaque événement nouveau « ne pas ajouter ».
      setChoices(r.choices);
      setAnalysis(r.analysis);
    });
  /** Retenir ou laisser une ligne : l'accord tombe, l'analyse est refaite avec les nouveaux choix. */
  const keep = (rowId: string, kept: boolean) =>
    run(async () => {
      if (!reading) return;
      const previous = choices;
      const next: SyncChoices = { ...choices, rows: { ...choices.rows, [rowId]: kept ? 'create' : 'skip' } };
      setConsent(false);
      // La case suit le geste tout de suite ; si l'analyse échoue, le choix précédent est rétabli (les choix montrés
      // et l'analyse, dont l'empreinte ne vaut qu'avec eux, restent toujours d'accord).
      setChoices(next);
      try {
        setAnalysis(await call('connectors.analyse', { id: reading.connectionId, choices: next }));
      } catch (e) {
        setChoices(previous);
        throw e;
      }
    });
  const apply = () =>
    run(async () => {
      if (!reading || !analysis) return;
      const sync = await call('connectors.apply', { id: reading.connectionId, fingerprint: analysis.fingerprint, choices });
      setNotice(`${plural(sync.counts.toProject, 'réunion ajoutée ou mise à jour', 'réunions ajoutées ou mises à jour')} dans le projet.`);
      setReading(null);
      setAnalysis(null);
      setChoices({});
      setConsent(false);
    });
  const toProject = analysis?.counts.toProject ?? 0;
  const whenOf = new Map((reading?.entries ?? []).filter((e) => e.rowId).map((e) => [e.rowId!, e]));
  return (
    <fieldset className="connectors-fieldset" {...{ [`data-${mark}-agenda`]: accountId }}>
      <legend>Proposer des réunions de mon agenda à un projet</legend>
      <FormField label="Projet" htmlFor={`${uid}-project`}>
        <select id={`${uid}-project`} value={chosen} onChange={(e) => { setProjectId(e.target.value); reset(); }}>
          {(projects.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </FormField>
      <div className="connectors-line">
        <FormField label="Du" htmlFor={`${uid}-from`}>
          <input id={`${uid}-from`} type="date" value={from} onChange={(e) => { setFrom(e.target.value); reset(); }} />
        </FormField>
        <FormField label="Au" htmlFor={`${uid}-to`} hint="Dates comprises ; 366 jours au plus.">
          <input id={`${uid}-to`} type="date" value={to} onChange={(e) => { setTo(e.target.value); reset(); }} />
        </FormField>
      </div>
      <label className="connectors-check">
        <input type="checkbox" checked={includeSensitive} onChange={(e) => { setIncludeSensitive(e.target.checked); reset(); }} /> Lire aussi mes événements privés, personnels ou confidentiels
      </label>
      <MoreHelp lead="Rien n’entre dans le projet sans que vous l’ayez coché, puis accepté.">
        <p>Par défaut, les événements marqués « privé », « personnel » ou « confidentiel » dans {service} sont écartés : ils ne sont ni enregistrés dans le relevé ni montrés ici.</p>
        <p>Le relevé est enregistré dans un fichier d’agenda (.ics) que vous choisissez, hors de l’Espace de travail.</p>
      </MoreHelp>
      <div className="connectors-actions">
        <Button disabled={busy} onClick={() => void choose()}>
          Choisir le fichier du relevé…
        </Button>
        <Button disabled={busy || !chosen || !filePath || !from || !to} onClick={() => void read()}>
          Lire mon agenda
        </Button>
        <span className="small muted">{filePath || 'Aucun fichier choisi.'}</span>
      </div>
      {reading && analysis && (
        <div aria-label="Réunions lues dans l’agenda" className="connectors-form" {...{ [`data-${mark}-reading`]: true }}>
          <p className="small">
            {plural(reading.events, 'événement lu', 'événements lus')} du {reading.from} au {reading.to} (heures en {reading.timeZone}).
            {reading.skipped > 0 ? ` ${plural(reading.skipped, 'événement illisible ignoré', 'événements illisibles ignorés')}.` : ''}
          </p>
          {reading.withheld > 0 && (
            <p className="small" role="status" {...{ [`data-${mark}-withheld`]: true }}>
              {plural(reading.withheld, 'événement privé, personnel ou confidentiel écarté', 'événements privés, personnels ou confidentiels écartés')} : ni enregistré dans le relevé, ni montré ici.
            </p>
          )}
          {reading.alreadyInProject > 0 && (
            <p className="small" role="status" {...{ [`data-${mark}-linked`]: true }}>
              {plural(reading.alreadyInProject, 'événement non reproposé', 'événements non reproposés')} : créé par une invitation envoyée depuis une réunion de ce projet (pas de doublon).
            </p>
          )}
          {[...reading.problems, ...analysis.problems, ...analysis.warnings].map((p) => (
            <p key={p} className="small" role="status">
              {p}
            </p>
          ))}
          <table className="table" aria-label="Réunions proposées">
            <thead>
              <tr>
                <th>Retenir</th>
                <th>Date et heure</th>
                <th>Événement</th>
                <th>Ce qui sera fait</th>
              </tr>
            </thead>
            <tbody>
              {analysis.rows.map((row) => {
                const entry = whenOf.get(row.id);
                const choosable = row.allowed.includes('create') && row.allowed.includes('skip');
                return (
                  <tr key={row.id}>
                    <td>
                      {choosable ? (
                        <input type="checkbox" aria-label={`Retenir « ${row.title} »`} disabled={busy} checked={(choices.rows?.[row.id] ?? row.decision) === 'create'} onChange={(e) => void keep(row.id, e.target.checked)} />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{entry ? agendaWhen(entry) : '—'}</td>
                    <td>
                      {row.title}
                      {entry && entry.sensitivity !== 'normal' ? ` (${SENSITIVITY_LABELS[entry.sensitivity]})` : ''}
                    </td>
                    <td>
                      {row.status === 'create' ? 'Nouvelle réunion' : row.status === 'update' ? 'Réunion déjà dans le projet : mise à jour' : row.status === 'unchanged' ? 'Déjà dans le projet, inchangée' : row.status === 'skip' ? 'Non retenu (rien n’est fait)' : row.status === 'signal' ? 'Signalé (rien n’est fait)' : row.status === 'error' ? `Erreur : ${row.errors.join(' ')}` : 'Rien'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {toProject > 0 && analysis.problems.length === 0 ? (
            <>
              <label className="connectors-check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> J’accepte que {plural(toProject, 'réunion soit ajoutée ou mise à jour', 'réunions soient ajoutées ou mises à jour')} dans ce projet.
              </label>
              <div className="connectors-actions">
                <Button variant="primary" disabled={busy || !consent} onClick={() => void apply()}>
                  Ajouter au projet
                </Button>
              </div>
            </>
          ) : (
            <p className="small">Rien n’est retenu pour l’instant : cochez les événements à ajouter au projet.</p>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="small">
          {notice}
        </p>
      )}
      <ErrorBanner error={error} />
    </fieldset>
  );
}
