/**
 * Fenêtre commune de D-719 : la description, puis le texte exact qui part, puis la proposition à relire. Rien ne part avant « Envoyer à… », et
 * rien n'est créé avant le geste de la personne sur la proposition.
 */
import { useContext, useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';
import type { Proposed } from '../../../core/contracts/api/assistantPropose';
import { PROPOSE_NEED_MAX } from '../../../core/providers/propose/common';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { NavigationContext } from '../../shell/navigation';
import { AnonymizedPreview } from '../ai-preview/AnonymizedPreview';
import { ProcessingPlace } from '../processing-place';
import { Button, ErrorBanner, FormField, formatDateTime, Modal } from '../ui';
import type { Proposal, ProposalSubject } from './use-proposal';
import './ai-propose.css';

const RUN_KINDS = { plan: 'Plan de projet', diagram: 'Schéma', method: 'Méthode', flow: 'Automatisme', form: 'Formulaire', report: 'Rapport' } as const;
const RUN_OUTCOMES = { proposed: 'Proposition rendue', unreadable: 'Réponse non reprise', failed: 'Échec' } as const;

/** Envois faits depuis ce poste, sans contenu ; lus seulement quand la personne les demande. */
function Runs() {
  const runs = useQuery(() => call('assistantPropose.runs', undefined), [], () => false);
  if (runs.failed) return <p className="small">La liste des envois n’a pas pu être lue.</p>;
  if (!runs.data) return null;
  if (runs.data.length === 0) return <p className="muted small">Aucun envoi.</p>;
  return (
    <ul className="small ai-propose-runs">
      {runs.data.map((r) => (
        <li key={r.id}>
          {formatDateTime(r.at)}, {r.byName} : {RUN_KINDS[r.kind]}, vers {r.configLabel} ({r.destination}), {r.sentChars} caractères. {RUN_OUTCOMES[r.outcome]}.
        </li>
      ))}
    </ul>
  );
}

export function ProposalDialog<K extends Proposed['kind']>({ title, proposal: p, label, example, subject, extras, result, actions, onClose, closeLabel = 'Annuler' }: {
  title: string;
  proposal: Proposal<K>;
  /** Question posée à la personne. */
  label: string;
  /** Exemple de description, sous le champ. */
  example: string;
  /** `null` : il manque un choix pour demander. */
  subject: ProposalSubject | null;
  /** Autres choix de la demande, au-dessus de la description. */
  extras?: ReactNode;
  /** La proposition, à relire. */
  result: ReactNode;
  /** Ce que la personne peut en faire. */
  actions: ReactNode;
  onClose: () => void;
  closeLabel?: string;
}) {
  const uid = useId();
  const navigation = useContext(NavigationContext);
  const head = useRef<HTMLHeadingElement>(null);
  const isFirst = useRef(true);
  // Chaque page s'annonce : le focus va à son titre, sinon il se perdrait avec le bouton qui l'a ouverte.
  useEffect(() => {
    if (isFirst.current) isFirst.current = false;
    else head.current?.focus();
  }, [p.phase]);
  const isReady = p.connection !== undefined && p.connection !== null && subject !== null && p.need.trim() !== '' && !p.isReading;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (isReady && subject) void p.look(subject);
  };
  const footer =
    p.phase === 'sending' ? (
      <Button onClick={p.stop} disabled={p.isStopping}>{p.isStopping ? 'Arrêt…' : 'Arrêter'}</Button>
    ) : p.phase === 'result' ? (
      <>
        <Button onClick={p.again}>Changer ma description</Button>
        {actions}
      </>
    ) : p.phase === 'preview' ? (
      <>
        <Button onClick={p.again}>Changer ma description</Button>
        <Button variant="primary" onClick={() => void p.send()}>Envoyer à {p.preview!.config.label}</Button>
      </>
    ) : (
      <>
        <Button onClick={onClose}>{closeLabel}</Button>
        {p.connections.length > 0 && <Button variant="primary" type="submit" form={`${uid}-form`} disabled={!isReady}>Voir ce qui part</Button>}
      </>
    );
  return (
    <Modal title={title} wide onClose={onClose} unsaved={p.phase !== 'need'} footer={footer}>
      <div className="ai-propose" data-ai-propose={p.phase}>
        <ErrorBanner error={p.error} />
        {p.phase === 'need' && p.connections.length === 0 && (
          <div role="status">
            <p>Aucun service d’IA branché n’a votre accord pour ce travail.</p>
            <p>Dans « Services d’IA », choisissez « Modifier l’accord » et cochez « Administration ».</p>
            {navigation && <Button onClick={() => navigation.navigate({ kind: 'section', key: 'providers' })}>Ouvrir « Services d’IA »</Button>}
          </div>
        )}
        {p.phase === 'need' && p.connections.length > 0 && (
          <form id={`${uid}-form`} onSubmit={submit}>
            {extras}
            <FormField label={label} htmlFor={`${uid}-need`} required hint={example}>
              <textarea id={`${uid}-need`} rows={7} maxLength={PROPOSE_NEED_MAX} value={p.need} onChange={(e) => p.setNeed(e.target.value)} data-autofocus />
            </FormField>
            <FormField label="Service d’IA" htmlFor={`${uid}-config`} hint="Vous verrez le texte exact avant l’envoi.">
              <select id={`${uid}-config`} value={p.connection?.id ?? ''} onChange={(e) => p.setConnection(e.target.value)}>
                {p.connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} : {c.model} ({c.destination})
                  </option>
                ))}
              </select>
            </FormField>
            <details className="ai-propose-sends">
              <summary>Envois déjà faits</summary>
              <Runs />
            </details>
          </form>
        )}
        {p.phase === 'preview' && p.preview && (
          <section aria-labelledby={`${uid}-head`}>
            <h3 id={`${uid}-head`} ref={head} tabIndex={-1}>Ce qui part</h3>
            <p>
              Vers <strong>{p.preview.config.destination}</strong>, {p.preview.config.providerLabel}, modèle « {p.preview.config.model} ». {p.preview.config.sendsOutside ? 'Ce texte quitte ce poste.' : 'Ce texte reste sur ce poste.'}
            </p>
            <ProcessingPlace provider={p.preview.config.providerLabel} sendsOutside={p.preview.config.sendsOutside} destination={p.preview.config.destination} />
            <AnonymizedPreview preview={{ config: p.preview.config, assistant: { kind: 'propose' }, request: p.preview.request }} />
            <ul className="small muted">
              {p.preview.notices.map((n) => <li key={n}>{n}</li>)}
            </ul>
            <details className="ai-propose-raw">
              <summary>Requête complète, consignes comprises</summary>
              <pre className="providers-pre" tabIndex={0}>{p.preview.request.body}</pre>
            </details>
          </section>
        )}
        {p.phase === 'sending' && (
          <section>
            <h3 ref={head} tabIndex={-1}>Proposition en cours…</h3>
            <p role="status">Le service rédige sa réponse. Cela peut prendre une minute ou deux.</p>
          </section>
        )}
        {p.phase === 'result' && p.result && (
          <section aria-labelledby={`${uid}-result`}>
            <h3 id={`${uid}-result`} ref={head} tabIndex={-1}>Proposition à relire</h3>
            <p className="muted">Une IA a écrit ce contenu et peut se tromper. Rien n’est encore créé.</p>
            {p.result.warnings.length > 0 && <ul className="rule rule-warning">{p.result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
            {result}
          </section>
        )}
      </div>
    </Modal>
  );
}
