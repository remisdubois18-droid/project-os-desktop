/**
 * Panneau « Données envoyées à l’IA » de la section « Services d’IA » (UC-41, tranche T15 ; décision D3 du
 * propriétaire). L'administrateur coche les données qui peuvent partir vers un service d'IA **en plus du minimum** :
 * textes longs, personnes, montants — aucune cochée d'avance. Une donnée cochée ne part vers une connexion qu'après un
 * accord donné ici pour cette connexion (case décochée d'avance, destination nommée). Le panneau dit aussi ce que
 * l'assistant « Projet » n'envoie jamais, que lui seul est concerné — « Réunion — résumé », « Réunion — actions » et la
 * transcription par un service extérieur envoient une transcription entière ou un enregistrement, sous leur propre
 * accord —, et, en espace d'équipe, que le réglage n'est pas encore partagé entre les postes (un poste où il n'a pas été
 * fait n'envoie aucune de ces données).
 *
 * Lectures faites seulement avec le droit (`callIfAllowed`) ; un compte sans le droit de régler voit l'état, cases
 * inactives. Rien n'est enregistré sans le bouton.
 */
import { useId, useState } from 'react';
import type { DataClassAccordState, DataClassesState } from '../../../core/contracts/api/assistantSettings';
import { classNouns, DATA_SETTINGS_NEVER, DATA_SETTINGS_SCOPE, type DataClassKey } from '../../../core/providers/data-classes';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, isAllowed } from '../../components/permissions';
import { Button, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import { MoreHelp } from '../../components/MoreHelp';

export const DATA_SETTINGS_INTRO =
  'Par défaut, l’assistant « Projet » n’envoie que le minimum : le nom du projet et son étape ; pour chaque élément des types choisis, sa référence, son type, son titre, son état, son étape et ses dates. Cochez ici ce qui peut partir en plus. Ce choix vaut pour tous les comptes.';
export const DATA_SETTINGS_STATION_ONLY =
  'En espace d’équipe, ce réglage n’est pas encore partagé entre les postes : il vaut pour ce poste seulement. Sur un poste où il n’a pas été fait, aucune de ces trois données n’est envoyée.';
// Phrases de portée : dans le cœur (`data-classes.ts`), où un essai les relit avec le guide.
export { DATA_SETTINGS_NEVER, DATA_SETTINGS_SCOPE };

/** Résumé d'une phrase du réglage, repris par le panneau de l'assistant du projet. */
export function dataClassesSummary(state: Pick<DataClassesState, 'classes'>): string {
  const allowed = state.classes.filter((c) => c.allowed).map((c) => c.key);
  return allowed.length === 0
    ? 'Données choisies par l’administrateur : le minimum seul. Textes longs, personnes et montants sont retirés avant l’envoi.'
    : `Données choisies par l’administrateur : le minimum, plus ${classNouns(allowed)}. Le reste est retiré avant l’envoi.`;
}

function AccordRow({ accord, canSet, onDone }: { accord: DataClassAccordState; canSet: boolean; onDone: () => void }) {
  const uid = useId();
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const wanted: DataClassKey[] = [...accord.covered, ...accord.missing];
  const send = (classes: DataClassKey[]) => {
    setBusy(true);
    setError(null);
    call('assistantSettings.acceptDataClasses', { configId: accord.configId, classes, consent: true }).then(
      () => {
        setBusy(false);
        setOk(false);
        onDone();
      },
      (e: unknown) => {
        setBusy(false);
        setError(toApiError(e));
      },
    );
  };
  return (
    <li data-class-accord={accord.configId}>
      <strong>{accord.label}</strong> — {accord.destination}. {accord.sendsOutside ? 'Les données quittent ce poste.' : 'Les données restent sur ce poste.'}
      {accord.missing.length === 0 ? (
        <div className="small" data-accord-state="covered">
          {accord.covered.length === 0
            ? 'Aucune donnée cochée : rien à accorder.'
            : `Accord donné (${classNouns(accord.covered)})${accord.by && accord.at ? ` par ${accord.by}, le ${formatDateTime(accord.at)}` : ''}.`}
        </div>
      ) : (
        <div className="small" data-accord-state="missing">
          <span className="providers-error">
            Accord manquant ({classNouns(accord.missing)}) : les demandes de l’assistant « Projet » par cette connexion sont refusées, rien n’est envoyé.
          </span>
          {canSet && (
            <>
              <label className="providers-check" htmlFor={`${uid}-ok`}>
                <input id={`${uid}-ok`} type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
                <span>
                  J’accepte l’envoi de ces données des éléments ({classNouns(wanted)}) vers {accord.destination}.
                </span>
              </label>
              <div className="providers-actions">
                <Button size="sm" variant="primary" disabled={!ok || busy} onClick={() => send(wanted)}>
                  Donner l’accord
                </Button>
              </div>
            </>
          )}
        </div>
      )}
      {canSet && accord.covered.length > 0 && accord.missing.length === 0 && (
        <div className="providers-actions">
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => send([])}>
            Retirer l’accord
          </Button>
        </div>
      )}
      <ErrorBanner error={error} />
    </li>
  );
}

export function DataSettingsPanel() {
  const uid = useId();
  const state = useQuery(() => callIfAllowed('assistantSettings.dataClasses', undefined), []);
  const right = useQuery(() => isAllowed('assistantSettings.setDataClasses'), []);
  const [draft, setDraft] = useState<DataClassKey[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [saved, setSaved] = useState(false);

  // Sans le droit de lire le réglage, rien n'est montré (et rien n'est demandé).
  if (state.data === null) return null;
  const data = state.data;
  const canSet = right.data === true;
  const current = data ? data.classes.filter((c) => c.allowed).map((c) => c.key) : [];
  const chosen = draft ?? current;
  const changed = data !== undefined && (chosen.length !== current.length || chosen.some((k) => !current.includes(k)));

  const toggle = (key: DataClassKey, on: boolean) => {
    setSaved(false);
    setDraft(on ? [...chosen.filter((k) => k !== key), key] : chosen.filter((k) => k !== key));
  };
  const save = () => {
    setBusy(true);
    setError(null);
    call('assistantSettings.setDataClasses', { classes: chosen }).then(
      () => {
        setBusy(false);
        setDraft(null);
        setSaved(true);
        state.reload();
      },
      (e: unknown) => {
        setBusy(false);
        setError(toApiError(e));
      },
    );
  };

  return (
    <section className="card" aria-labelledby={`${uid}-title`} data-data-settings>
      <h2 id={`${uid}-title`}>Données envoyées à l’IA</h2>
      {/* Audit de simplicité (S3) : une phrase visible, le détail replié. */}
      <MoreHelp lead="Par défaut, l’assistant n’envoie que le minimum ; cochez ce qui peut partir en plus.">
        <p>{DATA_SETTINGS_INTRO}</p>
        <p>{DATA_SETTINGS_SCOPE}</p>
        <p>{DATA_SETTINGS_NEVER}</p>
      </MoreHelp>
      {data?.stationOnly && (
        <p className="small" role="note" data-station-only>
          {DATA_SETTINGS_STATION_ONLY}
        </p>
      )}
      <ErrorBanner error={state.error ?? error} />
      {!data ? (
        <Spinner />
      ) : (
        <>
          <fieldset className="providers-assistant-choices" disabled={!canSet || busy}>
            <legend>En plus du minimum</legend>
            {data.classes.map((c) => (
              <div key={c.key} className="providers-assistant-choice">
                <label className="providers-check" htmlFor={`${uid}-${c.key}`}>
                  <input id={`${uid}-${c.key}`} type="checkbox" data-class={c.key} checked={chosen.includes(c.key)} onChange={(e) => toggle(c.key, e.target.checked)} />
                  <span>
                    <strong>{c.label}</strong> — {c.description}.
                  </span>
                </label>
              </div>
            ))}
          </fieldset>
          {canSet ? (
            <div className="providers-actions">
              <Button size="sm" variant="primary" disabled={!changed || busy} onClick={save}>
                Enregistrer le réglage
              </Button>
              {changed && <span className="small muted">Réglage modifié, non enregistré.</span>}
              {saved && !changed && (
                <span className="small" role="status">
                  Réglage enregistré.
                </span>
              )}
            </div>
          ) : (
            <p className="small muted">Seul un administrateur peut changer ce réglage.</p>
          )}
          <p className="small muted" data-setting-state>
            {data.setAt ? `Dernier réglage : le ${formatDateTime(data.setAt)}${data.setBy ? `, par ${data.setBy}` : ''}.` : 'Jamais réglé sur ce poste : le minimum seul.'}
          </p>
          {current.length > 0 && (
            <div>
              <strong className="small">Accord de chaque connexion pour ces données</strong>
              {data.accords.length === 0 ? (
                <p className="small muted">Aucune connexion activée ne nomme l’assistant « Projet » : rien ne part.</p>
              ) : (
                <ul className="providers-list">
                  {data.accords.map((a) => (
                    <AccordRow key={`${a.configId}-${a.at ?? ''}-${a.missing.join('+')}`} accord={a} canSet={canSet} onDone={() => state.reload()} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
