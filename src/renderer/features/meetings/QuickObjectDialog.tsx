/**
 * Saisir un objet en séance (UC-30) : formulaire du type choisi (mêmes champs que la fiche), création par
 * `items.create` avec son lien « issu de la réunion » (`produced_by`), puis inscription à l'ordre du jour
 * (`meetings.addAgendaPoint { itemId }`) : l'objet devient son propre point. Les types proposés viennent de la méthode du projet ;
 * rien n'est codé ici sur leur nature.
 *
 * Mandat D-288, tranche seance-points (L2bis-E1) : ouvert pendant la projection d'une pièce de la réunion, le formulaire garde
 * la pièce et la diapositive présentées à l'ouverture (`presentedPiece`, règle de B-4 « version présentée », sans copie) ; après
 * l'inscription à l'ordre du jour, la provenance est posée en note du point de l'élément (`presentedNote`, règle `pieceText`
 * de l'examen des propositions, sans empreinte). Rien n'est noté pour un document du projet ou un schéma non joint (choix B-4).
 */
import { useRef, useState, type FormEvent } from 'react';
import type { AgendaPoint } from '../../../core/contracts/api/meetings';
import type { FieldValue, FieldValues, Item } from '../../../core/contracts/entities';
import { changeField } from '../../../core/domain/field-rules';
import { findWorkflow } from '../../../core/domain/method-model';
import { useShownFields } from '../../components/use-shown-fields';
import { call, withBatch, type Atomic, type CallFn } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { pieceText } from './ReviewPanel';
import { presentedPiece, type PresentedPiece } from './SlidesPane';
import { useRunner } from '../../components/use-runner';
import { isWideField } from '../../../core/domain/fields';

/**
 * Note de provenance posée sur le point de l'élément (relance 1, R3) : la règle unique `pieceText` (pièce, dont le nom porte sa
 * version « vN-… », et diapositive), **sans empreinte** — la note entre dans le compte rendu ; l'empreinte reste dans le journal
 * de séance.
 */
export function presentedNote(p: PresentedPiece): string {
  return `Saisi ${pieceText({ attachmentId: p.attachmentId, fileName: p.fileName || null, slide: p.slide || null, sha256: null })}.`;
}

/** Étapes déjà faites d'une saisie (un nouvel essai après une coupure ne refait que ce qui manque). */
export interface QuickObjectProgress {
  item?: Item;
  point?: AgendaPoint;
  noted?: boolean;
}

/**
 * Saisie d'un élément en séance : création (`items.create`) et lien vers la réunion dans un même lot (`atomic`), inscription à
 * l'ordre du jour (`meetings.addAgendaPoint`), puis, si une pièce était présentée, sa provenance en note du point
 * (`meetings.updateAgendaPoint`). `progress` garde chaque étape réussie.
 */
export async function createQuickObject(
  input: { projectId: string; meetingId: string; typeKey: string; title: string; fields: FieldValues; presented: PresentedPiece | null },
  progress: QuickObjectProgress,
  ask: typeof call = call,
  atomic: Atomic<CallFn> = withBatch,
): Promise<{ item: Item; point: AgendaPoint }> {
  // Ensemble ou pas du tout : sans ce lien, l'élément manquerait aux suites de la réunion.
  progress.item ??= await atomic(async (c) => {
    const made = await c('items.create', { projectId: input.projectId, typeKey: input.typeKey, title: input.title, fields: input.fields });
    await c('links.create', { projectId: input.projectId, fromId: made.id, toId: input.meetingId, kind: 'produced_by' });
    return made;
  });
  const item = progress.item;
  if (!progress.point) progress.point = await ask('meetings.addAgendaPoint', { meetingId: input.meetingId, itemId: item.id });
  const point = progress.point;
  if (input.presented && !progress.noted) {
    progress.point = await ask('meetings.updateAgendaPoint', { id: point.id, notes: presentedNote(input.presented) });
    progress.noted = true;
  }
  return { item, point: progress.point };
}

export function QuickObjectDialog({
  ctx,
  meetingId,
  meetingTypeKey,
  sourceLabel,
  onClose,
}: {
  ctx: ProjectContext;
  meetingId: string;
  /** Type d'objet de la réunion elle-même : non proposé. */
  meetingTypeKey: string;
  sourceLabel: string;
  onClose: () => void;
}) {
  const types = ctx.method.definition.objectTypes.filter((t) => t.key !== meetingTypeKey);
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const [title, setTitle] = useState('');
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  // Objet déjà créé si l'inscription à l'ordre du jour a échoué : un nouvel essai ne le crée pas une seconde fois.
  const [created, setCreated] = useState<Item | null>(null);
  const progress = useRef<QuickObjectProgress>({});
  // Pièce et diapositive présentées à l'ouverture du formulaire (L2bis-E1) : gardées même si la projection avance ensuite.
  const [presented] = useState(() => presentedPiece(meetingId));
  const { run, error, busy } = useRunner();
  const type = types.find((t) => t.key === typeKey);
  const issues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));
  const states = findWorkflow(ctx.method.definition, typeKey);
  const fields = useShownFields(type?.fields ?? [], values, { title, state: states?.initial ?? null }, typeKey).filter((f) => !f.formula);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!type) return;
    const input = Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== null && v !== '' && fields.some((f) => f.key === k)));
    const done = await run(
      () => createQuickObject({ projectId: ctx.project.id, meetingId, typeKey: type.key, title, fields: input, presented }, progress.current),
      (r) => `${r.item.ref} saisi et ajouté à l’ordre du jour${presented ? ` (pièce « ${presented.fileName} »${presented.slide ? `, diapositive ${presented.slide}` : ''} gardée)` : ''}`,
    );
    if (progress.current.item && !created) setCreated(progress.current.item);
    if (done) onClose();
  };

  return (
    <Modal
      title={`Saisir un élément depuis « ${sourceLabel} »`}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>{created ? 'Fermer' : 'Annuler'}</Button>
          <Button variant="primary" type="submit" form="meetings-quick-object" disabled={busy || !type || !title.trim()}>
            {created ? (progress.current.point ? 'Réessayer la note de la pièce' : 'Réessayer l’ajout à l’ordre du jour') : 'Enregistrer l’élément'}
          </Button>
        </>
      }
    >
      <p className="small muted">L’élément est créé dans le registre du projet puis ajouté à l’ordre du jour de la réunion : il figurera dans les sections du compte rendu qui listent ce type.</p>
      {presented && (
        <p className="small" role="note" data-quick-presented>
          Pièce présentée : « {presented.fileName} »{presented.slide ? `, diapositive ${presented.slide}` : ''}. Elle sera notée avec l’élément, sur son point de l’ordre du jour.
        </p>
      )}
      {created && (
        <div className="banner" role="status">
          <strong>{created.ref}</strong> est créé dans le registre, mais {progress.current.point ? 'la pièce présentée n’a pas pu être notée sur son point' : 'n’a pas pu être ajouté à l’ordre du jour'}. Réessayez, ou {progress.current.point ? 'notez-la dans la Tenue' : 'ajoutez-le depuis l’étape « Préparation »'}.
        </div>
      )}
      <ErrorBanner error={error} />
      <form id="meetings-quick-object" onSubmit={submit}>
        <FormField label="Nature de l’élément" htmlFor="meetings-quick-type">
          <select
            id="meetings-quick-type"
            value={typeKey}
            disabled={!!created}
            onChange={(e) => {
              setTypeKey(e.target.value);
              setValues({});
            }}
          >
            {types.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={type?.titleLabel ?? 'Titre'} htmlFor="meetings-quick-title" required error={issues.get('title')}>
          <input id="meetings-quick-title" value={title} disabled={!!created} onChange={(e) => setTitle(e.target.value)} maxLength={500} required />
        </FormField>
        {type && (
          <div className="form-grid">
            {fields.map((f) => (
              <div key={`${type.key}-${f.key}`} className={isWideField(f) ? 'span-2' : ''}>
                <FormField label={f.label} htmlFor={`meetings-quick-f-${f.key}`} required={f.required} hint={f.description} error={issues.get(`fields.${f.key}`)}>
                  <FieldInput
                    def={f}
                    id={`meetings-quick-f-${f.key}`}
                    value={values[f.key]}
                    disabled={!!created}
                    siblings={values}
                    onChange={(v) => setValues(changeField(type.fields, values, f.key, v))}
                    referenceOptions={ctx.items.filter((i) => i.typeKey === f.refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }))}
                  />
                </FormField>
              </div>
            ))}
          </div>
        )}
      </form>
    </Modal>
  );
}
