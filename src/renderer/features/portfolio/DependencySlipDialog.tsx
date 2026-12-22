/**
 * Simuler un glissement entre projets (mandat D-288, tranche l4-4 ; situation 10 ; S10-b en partie, S10-a ; UC-21, UC-16).
 * Ouverte depuis l'onglet « Dépendances » du projet amont, sur un élément dont dépend un élément d'un autre projet : on choisit de combien de jours
 * de travail il glisse (1 à 130), et la fenêtre montre, projet par projet, les éléments et jalons repoussés avant et après, ceux qui ne bougent pas
 * (et pourquoi), la fin de chaque projet avant et après, la source de chaque lien suivi, puis la charge portée aujourd'hui par les éléments déplacés
 * et, sous elle, la charge de chaque personne après le glissement (tranche l4-4b : tableau `Comparison` de la simulation de charge).
 * Tout vient du noyau (`simulateDependencySlip`) et de la charge partagée d'aujourd'hui, par `slip-load.ts` : **aucun calcul à l'écran**, **rien
 * n'est écrit**. Un élément ou un projet que le compte ne lit pas n'est jamais nommé. Au clavier : le champ a le focus à l'ouverture, Entrée lance la
 * simulation, Échap ferme ; l'issue est annoncée (`aria-live`).
 */
import { useState, type FormEvent } from 'react';
import { codedRef } from '../../../core/domain/qualified-ref';
import { SLIP_MAX_DAYS, SLIP_MIN_DAYS, SLIP_NOTHING_WRITTEN, SLIP_UNREAD } from '../../../core/portfolio/dependency-slip';
import { Button, Modal } from '../../components/ui';
import { todayIso } from './shared';
import { loadDependencySlip, parseSlipDays, screenSlipReads, type SlipLoadAfter, type SlipOutcome, type SlipReads } from './slip-load';
import { Comparison } from './WorkloadScenarioDialog';

/** Tranche l4-4b : colonnes de la comparaison (état actuel, puis le glissement simulé). */
const AFTER_COLUMNS = ['Aujourd’hui', 'Après glissement'];
/** Relance 1 (N1) : une seule phrase, en haut et en bas, quand la lecture de la charge partagée d'aujourd'hui a échoué. */
export const SLIP_WORKLOAD_FAILED = 'Lecture de la charge partagée en échec : charge portée et charge après glissement non calculées. Rien n’est écrit ; réessayez.';
/** Relance 1 (C1) : charge des éléments déplacés comptée aujourd'hui, mais portée par aucune personne planifiée (ni personne nommée). */
export const SLIP_AFTER_NOT_COMPARED =
  'La charge après glissement n’est pas comparée : aujourd’hui, la charge des éléments déplacés n’est portée par aucune personne planifiée (non planifiée ou en retard, sans personne nommée).';

/**
 * Tranche l4-4b (S10-b) : charge de chaque personne après le glissement, par unité — le tableau `Comparison` de la simulation de charge, rendu tel
 * que le moteur le calcule (capacité, semaine en cours, périodes en surcharge, avant et après) ; lecture non rendue ou en échec : dite.
 */
function LoadAfter({ after, carried }: { after: SlipLoadAfter[] | 'failed' | null; carried: number }) {
  if (after === 'failed') return <p className="portfolio-flag portfolio-flag-danger">{SLIP_WORKLOAD_FAILED}</p>;
  if (after === null) return <p className="muted small">Charge après glissement non calculée : la charge partagée n’est pas lue par votre compte.</p>;
  if (after.length === 0)
    return carried > 0 ? (
      <p className="portfolio-flag portfolio-flag-warning" data-slip="non-comparee">
        {SLIP_AFTER_NOT_COMPARED}
      </p>
    ) : (
      <p className="muted small">Aucune charge n’est comptée sur les éléments déplacés : rien à comparer.</p>
    );
  return (
    <>
      {after.map((a) => (
        // Relance 1 (N8) : chaque comparaison porte son unité, dans son titre et dans son nom accessible.
        <section key={a.unit} data-slip-after={a.unit} data-slip-after-state={a.state} aria-labelledby={`slip-apres-${a.unit}`}>
          <h5 id={`slip-apres-${a.unit}`}>Comparaison — unité « {a.unit} »</h5>
          {a.state === 'ok' ? (
            <Comparison result={a.result} columns={AFTER_COLUMNS} period="week" />
          ) : a.state === 'hidden' ? (
            <p className="portfolio-flag portfolio-flag-warning">
              Charge après glissement ({a.unit}) : non rendue pour votre compte, qui ne lit pas la charge partagée ou pas tous les éléments des projets concernés.
            </p>
          ) : (
            <p className="portfolio-flag portfolio-flag-danger">Charge après glissement ({a.unit}) : la lecture a échoué. Rien n’est écrit ; réessayez.</p>
          )}
        </section>
      ))}
    </>
  );
}

/** Phrase annoncée (`aria-live`) : en cours, échec, refus ou résumé de la simulation. */
export function slipAnnouncement(busy: boolean, outcome: SlipOutcome | null): string {
  if (busy) return 'Simulation…';
  if (!outcome) return '';
  if (outcome.kind === 'failed') return 'Simulation impossible : le projet de départ n’a pas pu être lu.';
  return outcome.result.status === 'refused' ? outcome.result.text : outcome.result.summary;
}

/** Issue d'une simulation, rendue telle que le noyau la calcule. */
export function SlipOutcomeView({ outcome }: { outcome: SlipOutcome }) {
  if (outcome.kind === 'failed') {
    return (
      <p className="portfolio-flag portfolio-flag-danger" data-slip="echec">
        Simulation impossible : le projet de départ n’a pas pu être lu. Rien n’est écrit ; réessayez.
      </p>
    );
  }
  const r = outcome.result;
  if (r.status === 'refused') {
    return (
      <p className="portfolio-flag portfolio-flag-warning" data-slip="refus">
        {r.text}
      </p>
    );
  }
  return (
    <div data-slip="resultat">
      <p>
        <strong>{r.summary}</strong>
      </p>
      {r.projects.map((p) => (
        <section key={p.projectId} className="portfolio-block" data-slip-project={p.projectName} aria-label={`Projet ${p.projectName}`}>
          <h4>{p.projectName}</h4>
          <p data-slip="fin">{p.endText}</p>
          <ul>
            {p.moves.map((m) => (
              <li key={m.itemId} data-slip-move={m.ref} data-slip-role={m.role}>
                {m.ref} {m.title} : {m.text}
                {m.mention && <span className="muted small"> ({m.mention})</span>}
              </li>
            ))}
            {p.kept.map((k) => (
              <li key={`garde:${k.itemId}`} data-slip-kept={k.ref} className="portfolio-flag portfolio-flag-warning">
                {k.ref} {k.title} : {k.text}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {r.links.length > 0 && (
        <div className="table-wrap">
          <table className="table portfolio-deps" data-slip="liens">
            <caption>Liens suivis depuis les éléments qui glissent, et leur source</caption>
            <thead>
              <tr>
                <th scope="col">Amont</th>
                <th scope="col">Aval (dépend de l’amont)</th>
                <th scope="col">Source du lien</th>
                <th scope="col">Effet</th>
              </tr>
            </thead>
            <tbody>
              {r.links.map((l) => (
                <tr key={l.linkId} data-slip-link={l.linkId} data-slip-outcome={l.outcome}>
                  <td>
                    {codedRef(l.pred, l.pred.ref)} {l.pred.title}
                    <div className="muted small">Projet {l.pred.projectName}</div>
                  </td>
                  <td>
                    {l.succ ? (
                      <>
                        {codedRef(l.succ, l.succ.ref)} {l.succ.title}
                        <div className="muted small">Projet {l.succ.projectName}</div>
                      </>
                    ) : (
                      <span className="muted">Élément {SLIP_UNREAD}</span>
                    )}
                    {l.crossProject && <span className="portfolio-flag">entre projets</span>}
                  </td>
                  <td>{l.source}</td>
                  <td>{l.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {r.notes.length > 0 && (
        <ul className="muted small" data-slip="notes">
          {r.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <section className="portfolio-block" data-slip="charge" aria-labelledby="slip-charge-title">
        <h4 id="slip-charge-title">Charge portée par les éléments déplacés (aujourd’hui)</h4>
        {outcome.after === 'failed' ? (
          <p className="portfolio-flag portfolio-flag-danger">{SLIP_WORKLOAD_FAILED}</p>
        ) : outcome.load === null ? (
          <p className="muted small">Charge partagée non lue par votre compte.</p>
        ) : outcome.load.length === 0 ? (
          <p className="muted small">Aucune charge comptée sur les éléments déplacés.</p>
        ) : (
          <ul>
            {outcome.load.map((c) => (
              <li key={`${c.unit}:${c.resource}`} data-slip-load={c.resource}>
                {c.text}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="portfolio-block" data-slip="charge-apres" aria-labelledby="slip-charge-apres-title">
        <h4 id="slip-charge-apres-title">Charge de chaque personne après le glissement</h4>
        <LoadAfter after={outcome.after} carried={outcome.load?.length ?? 0} />
      </section>
      <ul className="muted small" data-slip="regles">
        {r.rules.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function DependencySlipDialog({
  projectId,
  item,
  onClose,
  reads,
}: {
  projectId: string;
  /** Élément amont qui glisse (de ce projet). */
  item: { itemId: string; ref: string; title: string };
  onClose: () => void;
  /** Lectures injectées (essais) ; par défaut, celles de l'écran. */
  reads?: SlipReads;
}) {
  const [text, setText] = useState('5');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<SlipOutcome | null>(null);
  const workdays = parseSlipDays(text);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (workdays === null || busy) return;
    setBusy(true);
    loadDependencySlip(reads ?? screenSlipReads(todayIso()), { projectId, itemId: item.itemId, workdays })
      .then(setOutcome)
      .catch(() => setOutcome({ kind: 'failed' }))
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={`Simuler un glissement — ${item.ref} ${item.title}`} onClose={onClose} wide footer={<Button onClick={onClose}>Fermer</Button>}>
      <div data-slip="dialogue">
        <p role="note" className="portfolio-applied" data-slip="rien-ecrit">
          <strong>{SLIP_NOTHING_WRITTEN}</strong>
        </p>
        <form className="portfolio-new-capacity" onSubmit={submit} data-slip="formulaire">
          <div>
            <label htmlFor="slip-days">
              Glissement de {item.ref} (jours de travail, de {SLIP_MIN_DAYS} à {SLIP_MAX_DAYS})
            </label>
            <input
              id="slip-days"
              type="number"
              inputMode="numeric"
              min={SLIP_MIN_DAYS}
              max={SLIP_MAX_DAYS}
              step={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={workdays === null}
              aria-describedby={workdays === null ? 'slip-days-error' : undefined}
              data-autofocus=""
            />
            {workdays === null && (
              <span id="slip-days-error" className="portfolio-flag portfolio-flag-warning" data-slip="bornes" style={{ display: 'block' }}>
                Saisissez un nombre entier de {SLIP_MIN_DAYS} à {SLIP_MAX_DAYS} jours de travail.
              </span>
            )}
          </div>
          <Button type="submit" variant="primary" disabled={workdays === null || busy}>
            Simuler
          </Button>
        </form>
        <p className="sr-only" role="status" aria-live="polite" data-slip="annonce">
          {slipAnnouncement(busy, outcome)}
        </p>
        {outcome && !busy && <SlipOutcomeView outcome={outcome} />}
      </div>
    </Modal>
  );
}
