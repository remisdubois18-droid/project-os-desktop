/**
 * Fiche d'une demande (FUN-02) : la lire, la noter, décider avec une justification, puis créer son projet. Le score est une aide,
 * jamais une décision.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { PortfolioCriterion } from '../../../../core/contracts/api/portfolio';
import { REQUEST_OUTCOME_LABELS, REQUEST_STATUS_LABELS, REQUEST_URGENCY_LABELS, type PortfolioPrograms, type PortfolioRequest, type RequestOutcome } from '../../../../core/contracts/api/portfolio-demand';
import { formatDateFr } from '../../../../core/domain/dates';
import { resolveFinanceConfig } from '../../../../core/finance/config';
import { formatAmount } from '../../../../core/finance/format';
import { answerLateDays, OPEN_TO_DECISION } from '../../../../core/portfolio/request-follow';
import { requestProjectFields } from '../../../../core/portfolio/request-to-project';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { lazyScreen } from '../../../components/lazy-screen';
import { useFormDraft } from '../../../components/leave-guard';
import { Sign } from '../../../components/icons';
import { Button, ErrorBanner, FormField, Modal, formatDateTime } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { closeForm } from '../../../components/close-form';
import { useNavigation } from '../../../shell/navigation';
import { todayIso, useOpenProject } from '../shared';
import { AnswerTag, costLabel, scoreLabel } from './request-text';
import { RequestFormDialog } from './RequestForm';

// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const NewProjectWizard = lazyScreen(() => import('../../projects/NewProjectWizard'), 'NewProjectWizard');

function Detail({ label, value }: { label: string; value: string }) {
  if (!value.trim()) return null;
  return (
    <div className="demand-detail">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function RequestDialog({
  request,
  others,
  criteria,
  programs,
  deciding = false,
  onClose,
}: {
  request: PortfolioRequest;
  others: readonly PortfolioRequest[];
  criteria: PortfolioCriterion[];
  programs: PortfolioPrograms | null;
  /** Fiche ouverte par le dépôt d'une carte dans une colonne de décision : elle se place sur la décision, avec ce choix coché. */
  deciding?: RequestOutcome | boolean;
  onClose: () => void;
}) {
  // Dernière version renvoyée par un geste de cette fenêtre : le geste suivant part de la bonne révision sans attendre le rechargement de la liste.
  const [fresh, setFresh] = useState<PortfolioRequest | null>(null);
  const r = fresh && fresh.id === request.id && fresh.rev > request.rev ? fresh : request;
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const { value: decided, set: setDecided, dirty, reset } = useFormDraft<{ outcome: RequestOutcome | ''; note: string }>({ outcome: typeof deciding === 'string' ? deciding : '', note: '' });
  const { outcome, note } = decided;
  const close = () => closeForm(editable ? dirty : note.trim() !== '', onClose);
  const { run, error, busy } = useRunner({ once: true });
  const decision = useRef<HTMLElement>(null);
  useEffect(() => {
    if (deciding) decision.current?.scrollIntoView({ block: 'center' });
  }, [deciding]);
  const openProject = useOpenProject();
  const { navigate } = useNavigation();
  const editable = OPEN_TO_DECISION.has(r.status);
  const active = criteria.filter((c) => c.archivedAt === null);
  const program = programs?.programs.find((p) => p.id === r.programId) ?? null;

  const decide = (e: FormEvent) => {
    e.preventDefault();
    if (!outcome) return;
    void run(async () => {
      setFresh(await call('portfolio.decideRequest', { id: r.id, rev: r.rev, outcome, note }));
      reset({ outcome: '', note: '' });
    });
  };

  return (
    <>
      <Modal
        title={`Demande ${r.ref} — ${r.title}`}
        onClose={close}
        wide
        footer={
          <>
            <Button onClick={close}>Fermer</Button>
            {editable && <Button onClick={() => setEditing(true)}>Modifier</Button>}
            {r.status === 'new' && (
              <Button disabled={busy} onClick={() => void run(async () => setFresh(await call('portfolio.startQualification', { id: r.id, rev: r.rev })))}>
                Commencer la qualification
              </Button>
            )}
            {r.status !== 'converted' && !editable && (
              <Button disabled={busy} onClick={() => void run(async () => setFresh(await call('portfolio.reopenRequest', { id: r.id, rev: r.rev })))}>
                Reprendre en qualification
              </Button>
            )}
            {r.status === 'accepted' ? (
              <Button variant="primary" onClick={() => setConverting(true)}>
                Créer le projet
              </Button>
            ) : (
              r.status === 'converted' &&
              r.projectId &&
              r.projectHere && (
                <Button variant="primary" onClick={() => openProject(r.projectId!, 'cockpit')}>
                  Ouvrir le projet
                </Button>
              )
            )}
          </>
        }
      >
        <ErrorBanner error={error} />
        <p>
          <span className={`demand-status demand-status-${r.status}`} data-demande-statut="">
            {REQUEST_STATUS_LABELS[r.status]}
          </span>{' '}
          <span className="muted small">
            Reçue le {formatDateTime(r.createdAt)} ({r.createdBy}) · urgence {REQUEST_URGENCY_LABELS[r.urgency].toLowerCase()}
            {r.desiredDate ? ` · souhaitée pour le ${formatDateFr(r.desiredDate)}` : ''}
          </span>{' '}
          {answerLateDays(r, todayIso()) > 0 && <AnswerTag request={r} today={todayIso()} />}
        </p>
        <dl className="demand-details">
          <Detail label="Demandeur" value={r.requester} />
          <Detail label="Direction ou service" value={r.direction} />
          <Detail label="Commanditaire pressenti" value={r.sponsor} />
          <Detail label="Programme" value={program?.name ?? ''} />
          {r.status === 'converted' && !r.projectHere && <Detail label="Projet" value={`${r.convertedAt ? `Créé le ${formatDateTime(r.convertedAt)}, absent` : 'Absent'} de cet ordinateur`} />}
          <Detail label="Responsable" value={r.owner} />
          <Detail label="Réponse promise pour le" value={formatDateFr(r.answerBy)} />
          <Detail label="Coût prévu" value={costLabel(r) ?? ''} />
          <Detail label="Charge prévue" value={r.loadDays === null ? '' : `${formatAmount(r.loadDays)} j`} />
          <Detail label="Besoin exprimé" value={r.need} />
          <Detail label="Résultat attendu et bénéfices" value={r.expectedResult} />
          <Detail label="Contraintes connues" value={r.constraints} />
          <Detail label="Première estimation" value={r.estimate} />
        </dl>

        <section className="portfolio-block" aria-label="Qualification">
          <h2>Qualification</h2>
          {active.length === 0 ? (
            <p className="muted">
              Aucun critère de priorité. Les demandes se notent sur les mêmes critères que les projets.{' '}
              <button type="button" className="link-button" onClick={() => navigate({ kind: 'section', key: 'portfolio-priorities' })}>
                Ajouter des critères dans « Priorités »
              </button>
            </p>
          ) : (
            <table className="table demand-scores" aria-label="Notes de la demande">
              <thead>
                <tr>
                  <th scope="col">Critère</th>
                  <th scope="col">Poids</th>
                  <th scope="col">Note (1 à 5)</th>
                </tr>
              </thead>
              <tbody>
                {active.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">
                      {c.name}
                      {c.direction === 'higher_worse' && <span className="muted small"> (plus haut = moins bien)</span>}
                    </th>
                    <td className="portfolio-num">{c.weight}</td>
                    <td>
                      <select
                        aria-label={`Note « ${c.name} »`}
                        disabled={!editable || busy}
                        value={r.scores[c.id] ?? ''}
                        onChange={(e) => void run(async () => setFresh(await call('portfolio.setRequestScore', { id: r.id, criterionId: c.id, score: e.target.value ? Number(e.target.value) : null })))}
                      >
                        <option value="">—</option>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p>
            Score : <strong data-demande-score="">{scoreLabel(r)}</strong> <span className="muted small">— une aide à la décision, jamais une décision.</span>
          </p>
        </section>

        {(editable || r.decisions.length > 0) && (
          <section className="portfolio-block" aria-label="Décision" ref={decision}>
            <h2>Décision</h2>
            {r.decisions.length > 0 && (
              <ol className="demand-decisions">
                {r.decisions.map((d) => (
                  <li key={d.id}>
                    <strong>{REQUEST_STATUS_LABELS[d.outcome]}</strong> le {formatDateTime(d.decidedAt)} ({d.decidedBy}) : {d.note}
                  </li>
                ))}
              </ol>
            )}
            {!editable && note.trim() !== '' && (
              <p role="alert" className="demand-similar" data-justification-gardee="">
                <Sign kind="warning" />
                <span>La demande a été décidée ailleurs pendant votre saisie. Votre justification n’est pas enregistrée : « {note.trim()} »</span>
              </p>
            )}
            {editable && (
              <form className="demand-decide" onSubmit={decide}>
                <fieldset>
                  <legend>Votre décision</legend>
                  {(Object.keys(REQUEST_OUTCOME_LABELS) as RequestOutcome[])
                    .filter((o) => o !== r.status)
                    .map((o) => (
                      <label key={o} className="demand-choice">
                        <input type="radio" name="demand-outcome" value={o} checked={outcome === o} onChange={() => setDecided((d) => ({ ...d, outcome: o }))} /> {REQUEST_OUTCOME_LABELS[o]}
                      </label>
                    ))}
                </fieldset>
                <FormField label="Justification" htmlFor="dm-note" required>
                  <textarea id="dm-note" rows={2} data-autofocus={deciding ? '' : undefined} value={note} onChange={(e) => setDecided((d) => ({ ...d, note: e.target.value }))} />
                </FormField>
                <Button variant="primary" type="submit" disabled={busy || !outcome || !note.trim()}>
                  Enregistrer la décision
                </Button>
              </form>
            )}
          </section>
        )}
      </Modal>
      {editing && <RequestFormDialog request={r} others={others} programs={programs} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      {converting && (
        <RequestProjectWizard
          request={r}
          onClose={() => setConverting(false)}
          onCreated={(id) => {
            setConverting(false);
            openProject(id, 'cockpit');
          }}
        />
      )}
    </>
  );
}

/**
 * Projet créé depuis une demande acceptée. Il pourra être partagé : dans une équipe, sa fiche ne dit pas qu'il vient d'une demande, que seuls des
 * administrateurs voient (D-543). Équipe non lue : elle ne le dit pas non plus.
 */
export function RequestProjectWizard({ request: r, onClose, onCreated }: { request: PortfolioRequest; onClose: () => void; onCreated: (projectId: string) => void }) {
  const team = useQuery(() => call('team.overview'), [], () => false);
  if (!team.data && !team.failed) return null;
  return (
    <NewProjectWizard
      fromRequest={{
        ref: r.ref,
        name: r.title,
        description: [r.need, r.expectedResult && `Résultat attendu : ${r.expectedResult}`].filter(Boolean).join('\n\n'),
        fields: (def) => {
          const budget = resolveFinanceConfig(def).config?.budget;
          const envelope = budget?.envelopeField ? { field: budget.envelopeField, currency: budget.currency ?? '€' } : null;
          return requestProjectFields(r, def.projectFields, { withOrigin: team.data?.kind === 'none', envelope });
        },
        link: async (inBatch, projectId) => {
          await inBatch('portfolio.convertRequest', { id: r.id, rev: r.rev, projectId });
        },
      }}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}
