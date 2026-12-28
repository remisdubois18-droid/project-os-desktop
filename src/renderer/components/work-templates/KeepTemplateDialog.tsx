/**
 * « Garder comme modèle… » (D-714) : la même fenêtre pour une page, un rapport, un sondage et une tâche. Le contenu est préparé par l'écran qui
 * l'ouvre ; ici, on lui donne un nom, ou on le met à la place d'un modèle qui existe. L'original ne change pas.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { isLentToHere } from '../../../core/domain/project-copy';
import { WORK_TEMPLATE_LABELS, WORK_TEMPLATE_TITLE_MAX, type WorkTemplateContent, type WorkTemplateKind } from '../../../core/work-templates/model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useInTeam } from '../message-templates';
import { useRunner } from '../use-runner';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../ui';
import { useWorkTemplates } from './use-work-templates';

export const KEEP_ENTRY = 'Garder comme modèle…';
export const LENT_PROJECT = 'Ce projet vous est prêté : son contenu n’en sort pas.';

export function KeepTemplateDialog({ kind, name, projectId, content, refusal, left, children, onClose }: {
  kind: WorkTemplateKind;
  /** Nom proposé : celui de l'original. */
  name: string;
  /** Projet d'où vient l'original : rien ne sort d'un projet prêté. */
  projectId?: string | undefined;
  /** Prêt à garder ; `null` : pas encore, ou rien à garder. */
  content: WorkTemplateContent | null;
  /** Pourquoi rien ne peut être gardé. */
  refusal?: string | null | undefined;
  /** Ce que le modèle ne reprend pas, et ce qu'il faut relire. */
  left: readonly string[];
  children?: ReactNode;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(() => name.trim().slice(0, WORK_TEMPLATE_TITLE_MAX));
  const [replaced, setReplaced] = useState('');
  const { run, error, busy } = useRunner({ once: true });
  const inTeam = useInTeam();
  const known = useWorkTemplates(kind);
  const lent = useQuery(async () => (projectId ? isLentToHere(await call('projectfile.relays', {}), projectId) : false), [projectId], () => false);
  // Un modèle archivé entre-temps quitte la liste : on revient à « Un nouveau modèle ».
  const target = known.data?.find((t) => t.id === replaced) ?? null;
  const problem = lent.data ? LENT_PROJECT : (refusal ?? null);
  const isReady = lent.data === false && problem === null && content !== null && (target !== null || title.trim() !== '');

  // La fenêtre s'est ouverte avant que le contenu soit prêt : le nom prend alors la main.
  const nameField = useRef<HTMLInputElement>(null);
  const isShown = problem === null && content !== null;
  useEffect(() => {
    if (isShown) nameField.current?.focus();
  }, [isShown]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isReady || !content) return;
    const kept = target
      ? await run(() => call('worktemplate.update', { id: target.id, content, rev: target.rev }), `Modèle « ${target.title} » remplacé`)
      : await run(() => call('worktemplate.create', { title: title.trim(), content }), 'Modèle gardé dans le Studio');
    if (kept) onClose();
  };
  const label = WORK_TEMPLATE_LABELS[kind];
  return (
    <Modal
      title={`Garder un ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Annuler</Button>
          <Button variant="primary" type="submit" form="keep-template" disabled={busy || !isReady}>
            {target ? 'Remplacer le modèle' : 'Garder le modèle'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error ?? known.error ?? lent.error} />
      {problem && <p className="rule rule-warning" role="alert">{problem}</p>}
      {!problem && !content && !lent.error && <Spinner />}
      {!problem && content && (
        <form id="keep-template" onSubmit={submit} data-testid="keep-template">
          {(known.data ?? []).length > 0 && (
            <FormField label="Garder dans" htmlFor="keep-template-target">
              <select id="keep-template-target" value={target?.id ?? ''} onChange={(e) => setReplaced(e.target.value)}>
                <option value="">Un nouveau modèle</option>
                {known.data!.map((t) => <option key={t.id} value={t.id}>{`À la place de « ${t.title} »`}</option>)}
              </select>
            </FormField>
          )}
          {!target && (
            <FormField label="Nom du modèle" htmlFor="keep-template-title" required>
              <input ref={nameField} id="keep-template-title" value={title} maxLength={WORK_TEMPLATE_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} data-autofocus />
            </FormField>
          )}
          {children}
          {left.length > 0 && (
            <ul className="small muted" data-testid="keep-template-left">
              {left.map((l) => <li key={l}>{l}</li>)}
            </ul>
          )}
          <p className="small muted">
            Le modèle sert dans tous vos projets.
            {inTeam && (target?.shared ? ' Il est proposé à l’équipe : ce changement partira aussi.' : ' Il reste sur cet ordinateur tant que vous ne le proposez pas à l’équipe.')}
          </p>
        </form>
      )}
    </Modal>
  );
}
