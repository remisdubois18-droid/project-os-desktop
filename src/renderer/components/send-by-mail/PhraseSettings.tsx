/**
 * Réglage de la phrase d'envoi du compte rendu (chantier BAO-9, relance D-264/D-265, étape R-2 ; UC-25, UC-32) : phrase
 * de l'**espace** (page « Connecteurs ») et, pour affiner, phrase du **projet** (onglet « Communications »), qui l'emporte.
 * Ordre : projet, sinon espace, sinon produit (D-265) ; la phrase réglée est préremplie et reste modifiable à chaque envoi,
 * dans les deux panneaux (messagerie du projet et Outlook, Q6). Rien de joint : la phrase du produit sans pièce jointe (m-c).
 *
 * Composant commun (dossier de BAO-9) : la page « Connecteurs » et l'onglet « Communications » ne peuvent pas importer
 * `features/mailsend/` (isolement des modules d'interface), comme la boîte d'envoi.
 *
 * Lectures sans trace (`callIfAllowed`, `decisionFor`) : sans droit de lecture, rien n'est rendu ; sans droit de régler, la
 * phrase employée est montrée en lecture seule. Le noyau contrôle chaque appel ; l'écriture part épinglée au compte de la
 * décision (D-116). Même règle de la phrase qu'au serveur (`minutesPhraseProblem`), dite avant tout appel.
 */
import { useId, useState } from 'react';
import type { MailPhrases } from '../../../core/contracts/api/mailsend';
import { chosenMinutesPhrase, MINUTES_MAIL_PHRASES, MINUTES_PHRASE_SOURCE_LABELS, minutesPhraseProblem, type MinutesPhraseSettings, type MinutesPhraseSource } from '../../../core/connectors/send-choice';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { callFor, toApiError, type AccountPin, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, decisionFor } from '../permissions';
import { Button, ErrorBanner, FormField, formatDateTime } from '../ui';
import './send-by-mail.css';

export type PhraseLevel = 'workspace' | 'project';

/** Phrase de la règle d'écriture à crochets et de la liste fermée (v2), dite près du champ. */
export const PHRASE_SYNTAX_HELP =
  'Variables permises : {{projet}}, {{reunion}}, {{version_compte_rendu}}, {{date}} ; toute autre variable est refusée. Un morceau entre crochets, par exemple [ « {{reunion}} »], disparaît quand une de ses variables n’a pas de valeur ; les crochets qui entourent une variable ne sont jamais envoyés. Hors crochets, une variable sans valeur est retirée seule, jamais remplacée par « à compléter ».';

/** Avis après lequel les réglages sont à relire : une phrase réglée (ici ou reçue d'un autre poste), un compte ou un droit changé. */
export function phraseNotice(notices: readonly Pick<ChangeNotice, 'action' | 'entityKind'>[]): boolean {
  return notices.some((n) => n.entityKind === 'mailsend_phrase' || n.action.startsWith('access.') || n.entityKind.startsWith('access_'));
}

/** Ce que l'écran montre d'un niveau : texte réglé à ce niveau, révision, phrase employée, phrase de repli. */
export interface PhraseView {
  own: string | null;
  rev: number;
  updatedAt: string | null;
  updatedBy: string | null;
  /** Phrase employée avec une pièce jointe (projet, sinon espace, sinon produit). */
  effective: { source: MinutesPhraseSource; body: string };
  /** Phrase qui sert quand ce niveau n'est pas réglé, et son nom. */
  fallback: { source: MinutesPhraseSource; body: string };
}

export function phraseView(level: PhraseLevel, phrases: MailPhrases): PhraseView {
  const own = level === 'project' ? (phrases.project ?? { body: null, rev: 0, updatedAt: null, updatedBy: null }) : phrases.workspace;
  const settings = { project: level === 'project' ? own.body : null, workspace: phrases.workspace.body };
  const fallback = level === 'project' ? chosenMinutesPhrase({ project: null, workspace: phrases.workspace.body }, true) : { source: 'product' as const, body: MINUTES_MAIL_PHRASES.piece.body };
  return { own: own.body, rev: own.rev, updatedAt: own.updatedAt, updatedBy: own.updatedBy, effective: chosenMinutesPhrase(settings, true), fallback };
}

/** Raison qui empêche d'enregistrer, ou `null` (même règle qu'au serveur) ; texte inchangé : rien à enregistrer. */
export function phraseSaveBlock(draft: string, own: string | null): string | null {
  return minutesPhraseProblem(draft) ?? (draft === own ? 'Phrase inchangée : rien à enregistrer.' : null);
}

const LEVEL_WORDS: Record<PhraseLevel, { title: string; save: string; back: string; right: string; scope: string }> = {
  workspace: {
    title: 'Phrase d’envoi du compte rendu (espace)',
    save: 'Enregistrer pour l’espace',
    back: 'Revenir à la phrase du produit',
    right: 'Régler la phrase de l’espace demande l’administration de l’espace.',
    scope: 'Phrase par défaut de tous les projets ; un projet peut régler la sienne dans son onglet « Communications ».',
  },
  project: {
    title: 'Phrase d’envoi du compte rendu (projet)',
    save: 'Enregistrer pour ce projet',
    back: 'Revenir à la phrase de l’espace',
    right: 'Régler la phrase du projet demande le droit de modifier les communications du projet.',
    scope: 'Elle l’emporte sur la phrase de l’espace pour ce projet seulement.',
  },
};

/** Formulaire du réglage, une fois les réglages et le droit lus. Exporté pour les essais de rendu. */
export function PhraseSettingsForm(props: {
  level: PhraseLevel;
  phrases: MailPhrases;
  canSet: boolean;
  busy: boolean;
  error: ApiError | null;
  notice: string | null;
  onSave: (body: string | null, rev: number) => void;
}) {
  const uid = useId();
  const words = LEVEL_WORDS[props.level];
  const view = phraseView(props.level, props.phrases);
  // `null` : texte non touché, il montre la phrase réglée à ce niveau, sinon la phrase de repli (point de départ).
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? view.own ?? view.fallback.body;
  const block = draft === null ? null : phraseSaveBlock(draft, view.own);
  return (
    <section className="card send-mail-phrase-settings" aria-labelledby={`${uid}-title`} data-mailsend-phrase={props.level}>
      <h3 id={`${uid}-title`}>{words.title}</h3>
      <p className="small">
        Texte prérempli des panneaux « Envoyer le compte rendu (messagerie du projet) » et « Outlook » d’une réunion, modifiable à chaque envoi. {words.scope} Quand rien n’est joint, c’est
        la phrase du produit sans pièce jointe qui sert.
      </p>
      <p className="small" data-mailsend-phrase-source={view.effective.source}>
        Phrase employée avec une pièce jointe : {MINUTES_PHRASE_SOURCE_LABELS[view.effective.source]}
        {view.own !== null && view.updatedAt ? ` (réglée le ${formatDateTime(view.updatedAt)}${view.updatedBy ? ` par ${view.updatedBy}` : ''})` : ''}.
      </p>
      {props.canSet ? (
        <>
          <FormField label="Phrase" htmlFor={`${uid}-body`} hint={PHRASE_SYNTAX_HELP}>
            <textarea id={`${uid}-body`} rows={5} value={shown} onChange={(e) => setDraft(e.target.value)} />
          </FormField>
          {view.own === null && draft === null && (
            <p className="small" data-mailsend-phrase-start>
              Rien n’est réglé ici : le champ montre la {MINUTES_PHRASE_SOURCE_LABELS[view.fallback.source]}, point de départ à modifier.
            </p>
          )}
          {block && draft !== view.own && (
            <p className="small send-mail-block" role="note" data-mailsend-phrase-block>
              {block}
            </p>
          )}
          <div className="send-mail-actions">
            <Button disabled={props.busy || draft === null || block !== null} onClick={() => draft !== null && props.onSave(draft, view.rev)}>
              {words.save}
            </Button>
            {view.own !== null && (
              <Button disabled={props.busy} onClick={() => props.onSave(null, view.rev)}>
                {words.back}
              </Button>
            )}
            {draft !== null && (
              <Button disabled={props.busy} onClick={() => setDraft(null)}>
                Annuler la modification
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <pre className="send-mail-phrase-text" data-mailsend-phrase-readonly>
            {view.effective.body}
          </pre>
          <p className="small muted" role="note">
            {words.right}
          </p>
        </>
      )}
      {props.notice && (
        <p className="small" role="status" data-mailsend-phrase-saved>
          {props.notice}
        </p>
      )}
      <ErrorBanner error={props.error} />
    </section>
  );
}

interface Loaded {
  phrases: MailPhrases | null;
  canSet: boolean;
  account: AccountPin;
}

async function loadPhrases(level: PhraseLevel, projectId: string | undefined): Promise<Loaded> {
  const setter = level === 'project' ? 'mailsend.setProjectPhrase' : 'mailsend.setWorkspacePhrase';
  const decision = await decisionFor(setter, projectId);
  const phrases = await callIfAllowed('mailsend.phrase', projectId ? { projectId } : {}, projectId);
  return { phrases, canSet: decision.permission === 'yes', account: decision.account };
}

/** Réglage d'un niveau. Rien n'est rendu sans droit de lecture (ni pendant la lecture). */
export function MinutesPhraseSettings(props: { level: 'workspace' } | { level: 'project'; projectId: string }) {
  const projectId = props.level === 'project' ? props.projectId : undefined;
  const q = useQuery(() => loadPhrases(props.level, projectId), [props.level, projectId], phraseNotice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const data = q.data;
  if (!data?.phrases) return null;
  const save = async (body: string | null, rev: number) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (props.level === 'project') await callFor(data.account, 'mailsend.setProjectPhrase', { projectId: props.projectId, body, rev });
      else await callFor(data.account, 'mailsend.setWorkspacePhrase', { body, rev });
      setNotice(body === null ? 'Réglage retiré.' : 'Phrase enregistrée.');
      q.reload();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const view = phraseView(props.level, data.phrases);
  // Clé : la révision lue ; une phrase enregistrée ou reçue d'un autre poste remet le champ à la valeur réglée.
  return <PhraseSettingsForm key={`${props.level}-${view.rev}`} level={props.level} phrases={data.phrases} canSet={data.canSet} busy={busy} error={error} notice={notice} onSave={(b, r) => void save(b, r)} />;
}

/**
 * Phrases réglées pour le projet (R-2), lues par `callIfAllowed` : `null` tant qu'elles ne sont pas lues ou sans droit de
 * lecture (la phrase du produit sert alors). Relues quand une phrase est réglée, ici ou reçue d'un autre poste.
 */
export function useMinutesPhrases(projectId: string): MinutesPhraseSettings | null {
  const q = useQuery(() => callIfAllowed('mailsend.phrase', { projectId }, projectId), [projectId], phraseNotice);
  const d = q.data;
  return d ? { project: d.project?.body ?? null, workspace: d.workspace.body } : null;
}
