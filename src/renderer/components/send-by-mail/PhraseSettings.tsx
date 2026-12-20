/**
 * Réglage de la phrase d'envoi du compte rendu (chantier BAO-9, relance D-264/D-265, étape R-2 ; UC-25, UC-32) : phrase
 * de l'**espace** (page « Connecteurs ») et, pour affiner, phrase du **projet** (onglet « Communications »), qui l'emporte.
 * Ordre : projet, sinon espace, sinon produit (D-265) ; la phrase réglée est préremplie et reste modifiable à chaque envoi,
 * dans les deux panneaux (messagerie du projet et Outlook, Q6). Rien de joint : la phrase du produit sans pièce jointe (m-c).
 *
 * Composant commun (dossier de BAO-9) : la page « Connecteurs » et l'onglet « Communications » ne peuvent pas importer
 * `features/mailsend/` (isolement des modules d'interface), comme la boîte d'envoi.
 *
 * Lectures et écriture par `call` (poste seul, sans comptes ni droits en V1 : D-313) ; une lecture rendue vide (`null`) ne
 * rend rien, un réglage refusé par le noyau est dit. Le noyau contrôle chaque appel. Même règle de la phrase qu'au serveur (`minutesPhraseProblem`), dite avant tout appel.
 *
 * Brouillon (relecture de niveau 3, relance 1, m4) : une phrase réglée ailleurs (autre poste, autre fenêtre) pendant que la
 * personne modifie le champ **n'efface pas** sa modification : l'écran dit en une phrase qu'une version plus récente est
 * arrivée et propose de la reprendre ; « Régler » enregistre alors le brouillon par-dessus la version reçue, en le sachant.
 * Le brouillon n'est remis à la phrase réglée qu'après un enregistrement réussi d'ici, ou à la demande.
 *
 * Après un enregistrement réussi (relance 2 de R-2), le champ garde ce qui vient d'être écrit : la réponse `{ body, rev }`
 * tient lieu de ce niveau jusqu'au retour d'une relecture aussi récente (`phrasesShown`), sans repasser par l'ancienne phrase.
 */
import { MoreHelp } from '../MoreHelp';
import { useId, useRef, useState } from 'react';
import type { MailPhrases, MailPhraseWrite } from '../../../core/contracts/api/mailsend';
import { COMMUNICATION_VARIABLES } from '../../../core/communications';
import { chosenMinutesPhrase, MINUTES_MAIL_PHRASES, MINUTES_MAIL_VARIABLES, MINUTES_PHRASE_SOURCE_LABELS, minutesPhraseProblem, type MinutesPhraseSettings, type MinutesPhraseSource } from '../../../core/connectors/send-choice';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, formatDateTime } from '../ui';
import './send-by-mail.css';

export type PhraseLevel = 'workspace' | 'project';

/**
 * Règle d'écriture à crochets et de la liste fermée (v2), dite près du champ. Les variables ne sont pas nommées ici : elles
 * se choisissent par leur libellé (`PhraseVariables`), comme dans l'onglet « Communications » ; seul le modèle « {{nom}} » est montré.
 */
export const PHRASE_SYNTAX_HELP =
  'Toute autre valeur que celles proposées est refusée. Un morceau entre crochets, par exemple [ « {{nom}} »], disparaît quand une de ses valeurs n’a pas de valeur ; les crochets qui entourent une variable ne sont jamais envoyés. Hors crochets, une valeur sans contenu est retirée seule, jamais remplacée par « à compléter ».';

/** Libellé d'une variable : celui des communications (`COMMUNICATION_VARIABLES`), jamais une seconde liste. */
export function phraseVariables(): { name: (typeof MINUTES_MAIL_VARIABLES)[number]; label: string; description: string }[] {
  return MINUTES_MAIL_VARIABLES.map((name) => {
    const v = COMMUNICATION_VARIABLES.find((c) => c.name === name);
    return { name, label: v?.label ?? name, description: v?.description ?? '' };
  });
}

/** Insère `{{nom}}` à la position du curseur du champ (ou à la fin) ; le jeton est exact, seul le bouton porte le libellé. */
export function insertToken(text: string, name: string, at: number | null, end: number | null): { text: string; caret: number } {
  const token = `{{${name}}}`;
  const from = at ?? text.length;
  const to = end ?? from;
  return { text: text.slice(0, from) + token + text.slice(to), caret: from + token.length };
}

/**
 * Morceaux d'une phrase à lire en clair (audit du 18/12/2026, C3, REG-05) : les crochets d'un morceau facultatif sont retirés et
 * chaque `{{nom}}` devient son libellé (celui des communications), montré comme une étiquette. Le texte envoyé ne change pas.
 */
export function readablePhraseParts(body: string): ({ text: string } | { label: string })[] {
  const plain = body.replace(/\[([^[\]]*\{\{[^}]+\}\}[^[\]]*)\]/g, '$1');
  const labels = new Map(phraseVariables().map((v) => [v.name as string, v.label]));
  const out: ({ text: string } | { label: string })[] = [];
  let last = 0;
  for (const m of plain.matchAll(/\{\{\s*([^}\s]+)\s*\}\}/g)) {
    if (m.index > last) out.push({ text: plain.slice(last, m.index) });
    out.push({ label: labels.get(m[1]!) ?? m[1]! });
    last = m.index + m[0].length;
  }
  if (last < plain.length) out.push({ text: plain.slice(last) });
  return out;
}

function ReadablePhrase({ body }: { body: string }) {
  return (
    <>
      {readablePhraseParts(body).map((p, i) => ('label' in p ? <span key={i} className="send-mail-phrase-value">{p.label}</span> : <span key={i}>{p.text}</span>))}
    </>
  );
}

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

/** Modification en cours : texte saisi et révision sur laquelle il a été commencé. */
export interface PhraseDraft {
  text: string;
  rev: number;
}

/** Une version réglée ailleurs est arrivée depuis le début du brouillon (et elle diffère du brouillon). */
export function newerArrived(draft: PhraseDraft | null, view: Pick<PhraseView, 'rev' | 'own'>): boolean {
  return draft !== null && draft.rev !== view.rev && draft.text !== view.own;
}

/** Raison qui empêche d'enregistrer, ou `null` (même règle qu'au serveur) ; texte inchangé : rien à enregistrer. */
export function phraseSaveBlock(draft: string, own: string | null): string | null {
  return minutesPhraseProblem(draft) ?? (draft === own ? 'Phrase inchangée : rien à enregistrer.' : null);
}

const LEVEL_WORDS: Record<PhraseLevel, { title: string; save: string; back: string; right: string; scope: string }> = {
  workspace: {
    title: 'Phrase d’envoi du compte rendu (espace)',
    save: 'Régler pour l’espace',
    back: 'Revenir à la phrase du produit',
    right: 'Régler la phrase de l’espace demande l’administration de l’espace.',
    scope: 'Phrase par défaut de tous les projets ; un projet peut régler la sienne dans sa rubrique « Communications ».',
  },
  project: {
    title: 'Phrase d’envoi du compte rendu (projet)',
    save: 'Régler pour ce projet',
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
  /** Enregistre ; `true` quand l'enregistrement a réussi (le brouillon est alors remis à la phrase réglée). */
  onSave: (body: string | null, rev: number) => Promise<boolean> | void;
  /** Brouillon de départ (essais de rendu) ; absent : texte non touché. */
  initialDraft?: PhraseDraft | null;
}) {
  const uid = useId();
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const words = LEVEL_WORDS[props.level];
  const view = phraseView(props.level, props.phrases);
  // `null` : texte non touché, il montre la phrase réglée à ce niveau, sinon la phrase de repli (point de départ). Une phrase
  // reçue d'ailleurs ne remplace jamais un brouillon (m4).
  const [edit, setEdit] = useState<PhraseDraft | null>(props.initialDraft ?? null);
  // « Modifier la phrase » : ouvert à la main, ou dès qu'une modification commence ; la personne peut toujours le replier.
  const [editOpen, setEditOpen] = useState(props.initialDraft != null);
  const draft = edit?.text ?? null;
  const setDraft = (text: string) => {
    setEdit((e) => ({ text, rev: e?.rev ?? view.rev }));
    setEditOpen(true);
  };
  const newer = newerArrived(edit, view);
  const save = async (body: string | null) => {
    if ((await props.onSave(body, view.rev)) === true) setEdit(null);
  };
  const shown = draft ?? view.own ?? view.fallback.body;
  const block = draft === null ? null : phraseSaveBlock(draft, view.own);
  return (
    <section className="card send-mail-phrase-settings" aria-labelledby={`${uid}-title`} data-mailsend-phrase={props.level}>
      <h3 id={`${uid}-title`}>{words.title}</h3>
      <MoreHelp lead="Texte prérempli à l’envoi du compte rendu, modifiable à chaque envoi.">
        <p>
          Texte prérempli des panneaux « Envoyer le compte rendu (messagerie du projet) » et « Outlook » d’une réunion. {words.scope} Quand rien n’est joint, c’est
          la phrase du produit sans pièce jointe qui sert.
        </p>
      </MoreHelp>
      <p className="small" data-mailsend-phrase-source={view.effective.source}>
        Phrase employée avec une pièce jointe : {MINUTES_PHRASE_SOURCE_LABELS[view.effective.source]}
        {view.own !== null && view.updatedAt ? ` (réglée le ${formatDateTime(view.updatedAt)}${view.updatedBy ? ` par ${view.updatedBy}` : ''})` : ''}.
      </p>
      {/* Audit du 18/12/2026 (C3, REG-05) : la phrase se lit en clair (valeurs nommées, sans « {{…}} » ni crochets) ; le
          champ, les valeurs à insérer et la règle d'écriture sont repliés sous « Modifier la phrase ». */}
      <p className="send-mail-phrase-preview" data-mailsend-phrase-preview>
        <ReadablePhrase body={shown} />
      </p>
      {props.canSet ? (
        <details className="send-mail-phrase-edit" open={editOpen} onToggle={(e) => setEditOpen(e.currentTarget.open)}>
          <summary>Modifier la phrase</summary>
          <FormField label="Phrase" htmlFor={`${uid}-body`}>
            <textarea id={`${uid}-body`} ref={bodyRef} rows={5} value={shown} onChange={(e) => setDraft(e.target.value)} />
          </FormField>
          <details className="small muted">
            <summary>Règles d’écriture</summary>
            <p>{PHRASE_SYNTAX_HELP}</p>
          </details>
          <div className="send-mail-actions" role="group" aria-label="Insérer une valeur" data-mailsend-phrase-variables>
            <span className="small">Insérer une valeur :</span>
            {phraseVariables().map((v) => (
              <Button
                key={v.name}
                size="sm"
                title={v.description}
                onClick={() => {
                  const el = bodyRef.current;
                  const next = insertToken(shown, v.name, el ? el.selectionStart : null, el ? el.selectionEnd : null);
                  setDraft(next.text);
                  el?.focus();
                }}
              >
                {v.label}
              </Button>
            ))}
          </div>
          {view.own === null && draft === null && (
            <p className="small" data-mailsend-phrase-start>
              Rien n’est réglé ici : le champ montre la {MINUTES_PHRASE_SOURCE_LABELS[view.fallback.source]}, point de départ à modifier.
            </p>
          )}
          {newer && (
            <p className="small send-mail-phrase-newer" role="status" data-mailsend-phrase-newer>
              Une version plus récente de cette phrase est arrivée{view.updatedAt ? ` (réglée le ${formatDateTime(view.updatedAt)}${view.updatedBy ? ` par ${view.updatedBy}` : ''})` : ''} : votre modification est gardée, et « {words.save} » la remplacerait.{' '}
              <Button size="sm" disabled={props.busy} onClick={() => setEdit(null)}>
                Reprendre la version reçue
              </Button>
            </p>
          )}
          {block && draft !== view.own && (
            <p className="small send-mail-block" role="note" data-mailsend-phrase-block>
              {block}
            </p>
          )}
          <div className="send-mail-actions">
            <Button disabled={props.busy || draft === null || block !== null} onClick={() => draft !== null && void save(draft)}>
              {words.save}
            </Button>
            {view.own !== null && (
              <Button disabled={props.busy} onClick={() => void save(null)}>
                {words.back}
              </Button>
            )}
            {draft !== null && (
              <Button disabled={props.busy} onClick={() => setEdit(null)}>
                Défaire la modification
              </Button>
            )}
          </div>
        </details>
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

/**
 * Réglages montrés : ceux lus, sauf le niveau qui vient d'être écrit d'ici, tant que la relecture n'a pas rapporté une révision
 * au moins aussi récente (l'auteur et la date de la nouvelle phrase arrivent avec la relecture).
 */
export function phrasesShown(phrases: MailPhrases, level: PhraseLevel, written: MailPhraseWrite | null): MailPhrases {
  if (!written) return phrases;
  const read = level === 'project' ? phrases.project : phrases.workspace;
  if (read && read.rev >= written.rev) return phrases;
  const fresh = { body: written.body, rev: written.rev, updatedAt: null, updatedBy: null };
  return level === 'project' ? { ...phrases, project: fresh } : { ...phrases, workspace: fresh };
}

interface Loaded {
  phrases: MailPhrases | null;
  canSet: boolean;
}

async function loadPhrases(projectId: string | undefined): Promise<Loaded> {
  const phrases = await call('mailsend.phrase', projectId ? { projectId } : {});
  return { phrases, canSet: true };
}

/** Réglage d'un niveau. Rien n'est rendu sans droit de lecture (ni pendant la lecture). */
export function MinutesPhraseSettings(props: { level: 'workspace' } | { level: 'project'; projectId: string }) {
  const projectId = props.level === 'project' ? props.projectId : undefined;
  const q = useQuery(() => loadPhrases(projectId), [props.level, projectId], phraseNotice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Dernière écriture réussie d'ici, avec son niveau et son projet (une autre page du même composant ne la reprend pas).
  const [written, setWritten] = useState<(MailPhraseWrite & { level: PhraseLevel; projectId: string | undefined }) | null>(null);
  const ownWrite = written && written.level === props.level && written.projectId === projectId ? written : null;
  const data = q.data;
  if (!data?.phrases) return null;
  const save = async (body: string | null, rev: number): Promise<boolean> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const done =
        props.level === 'project' ? await call('mailsend.setProjectPhrase', { projectId: props.projectId, body, rev }) : await call('mailsend.setWorkspacePhrase', { body, rev });
      setWritten({ level: props.level, projectId, ...done });
      setNotice(body === null ? 'Réglage retiré.' : 'Phrase enregistrée.');
      q.reload();
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  // Clé : le niveau et le projet seulement, jamais la révision : une phrase reçue d'un autre poste ne remet pas le champ
  // (m4) ; le formulaire le dit et propose de la reprendre.
  return <PhraseSettingsForm key={`${props.level}-${projectId ?? ''}`} level={props.level} phrases={phrasesShown(data.phrases, props.level, ownWrite)} canSet={data.canSet} busy={busy} error={error} notice={notice} onSave={save} />;
}

/** Phrases réglées lues par un panneau d'envoi, et l'attente de la première lecture (m5). */
export interface MinutesPhrasesRead extends MinutesPhraseSettings {
  /** Première lecture pas encore revenue : le champ attend (ni phrase du produit, ni texte provisoire). */
  reading: boolean;
}

/**
 * « En lecture » (rien lu encore) distinct d'une lecture vide (`null`) et d'un échec : dans ces deux cas,
 * rien n'est réglé pour ce compte et la phrase du produit sert, comme avant. Une relecture après un avis garde les réglages lus.
 */
export function minutesPhrasesRead(q: { data: MailPhrases | null | undefined; loading: boolean }): MinutesPhrasesRead {
  const d = q.data;
  if (d) return { project: d.project?.body ?? null, workspace: d.workspace.body, reading: false };
  return { project: null, workspace: null, reading: d === undefined && q.loading };
}

/**
 * Phrases réglées pour le projet (R-2), lues par `call` ; sans réglage lu, la phrase du produit sert. Relues
 * quand une phrase est réglée, ici ou reçue d'un autre poste.
 */
export function useMinutesPhrases(projectId: string): MinutesPhrasesRead {
  const q = useQuery(() => call('mailsend.phrase', { projectId }), [projectId], phraseNotice);
  return minutesPhrasesRead(q);
}
