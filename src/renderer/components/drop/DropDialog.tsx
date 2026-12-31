/** Fenêtre ouverte par un dépôt (D-930 à D-932) : ce qui a été déposé, puis le ranger ici ou en faire une tâche. Rien n'est écrit avant « Ranger », « Joindre » ou « Créer la tâche ». */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import type { FieldValue, FieldValues, Item, ProjectTeamRights } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { CARD_FILE_TYPE_REFUSAL, isRefusedCardFileType } from '../../../core/domain/card-notes';
import { photoPlaceRemoved } from '../../../core/documents/photo-place';
import { changeField } from '../../../core/domain/field-rules';
import { isWideField } from '../../../core/domain/fields';
import { isMailPiece, mailDescription } from '../../../core/documents/dropped';
import { formatSize, plural } from '../../../core/domain/text';
import { call, toApiError, withBatch } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { FieldInput } from '../FieldInput';
import { useToast } from '../toast';
import { Button, ErrorBanner, FormField, formatDateTime, Modal, Spinner } from '../ui';
import { useRunner } from '../use-runner';
import { useShownFields } from '../use-shown-fields';
import { chosenFirst, DROP_DESCRIPTION_MAX, DROP_NOTHING, openInside, partsOf, placeParts, taskFieldKeys, taskTypes, titleOf, type DropCall, type Dropped, type Failure, type Part, type PlaceInto } from './drop-plan';

/** Où l'on dépose. */
export interface DropTarget {
  projectId: string;
  def: MethodDefinition;
  project: { teamRights?: ProjectTeamRights | undefined };
  items: readonly Item[];
  /** Phrase montrée pendant le glissement. */
  cue: string;
  /** Ranger ici ; `null` : seule la tâche est possible. */
  here:
    | { kind: 'document'; types: readonly ObjectTypeDef[]; folders: readonly { id: string; path: string }[]; onAdded(documentIds: string[]): void }
    | { kind: 'item'; itemId: string; ref: string }
    | { kind: 'meeting'; meetingId: string }
    | null;
  /** Élément à relier à la tâche : la fiche ou la réunion où l'on dépose. */
  source?: { id: string; typeKey: string; ref: string; link: 'relates' | 'produced_by' } | undefined;
  onOpenItem?: ((id: string) => void) | undefined;
  /** Tâche créée par la personne : les règles du projet se réveillent (T12a). */
  onTaskCreated?: ((itemId: string) => void) | undefined;
}

const nameOfPart = (p: Part, mail: boolean): string => (mail && p.piece === undefined ? `Le courriel entier (${p.fileName})` : p.fileName);

export function DropDialog({ target, files: reading, note, onClose }: { target: DropTarget; files: Promise<Dropped[]>; note: string | null; onClose: () => void }) {
  const [files, setFiles] = useState<Dropped[] | null>(null);
  /** Courriels ouverts l'un dans l'autre (D-1398) : le dernier est montré, le retour rend le précédent. */
  const [inside, setInside] = useState<Dropped[][]>([]);
  useEffect(() => {
    let here = true;
    void reading.then((r) => here && setFiles(r));
    return () => {
      here = false;
    };
  }, [reading]);
  if (!files) {
    return (
      <Modal title="Fichiers déposés" onClose={onClose} footer={<Button onClick={onClose}>Annuler</Button>}>
        <Spinner label="Lecture des fichiers déposés…" />
      </Modal>
    );
  }
  return (
    <DropForm
      key={inside.length}
      target={target}
      files={inside.at(-1) ?? files}
      note={inside.length ? null : note}
      onInside={(opened) => setInside((now) => [...now, opened])}
      onBack={inside.length ? () => setInside((now) => now.slice(0, -1)) : null}
      onClose={onClose}
    />
  );
}

function DropForm({ target, files, note, onInside, onBack, onClose }: { target: DropTarget; files: Dropped[]; note: string | null; onInside: (opened: Dropped[]) => void; onBack: (() => void) | null; onClose: () => void }) {
  const id = useId();
  const toast = useToast();
  const { run, error, busy } = useRunner({ once: true });
  const all = useMemo(() => partsOf(files), [files]);
  const types = useMemo(() => taskTypes(target.def, target.project, target.source?.typeKey), [target]);
  const mails = files.filter((f) => f.read?.mail);
  const { here } = target;
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(chosenFirst(all)));
  // Un courriel devient le plus souvent une tâche, sauf sur une fiche, qui en est déjà une.
  const [mode, setMode] = useState<'here' | 'task'>(() => (types.length > 0 && (!here || (mails.length > 0 && here.kind !== 'item')) ? 'task' : 'here'));
  // La règle des pièces d'une fiche (ATQ-03) est dite avant l'envoi ; un document la dépasse.
  const onItem = mode === 'task' || here?.kind === 'item';
  const parts = onItem ? all.map((p) => (!p.refusal && isRefusedCardFileType(p.fileName) ? { ...p, refusal: CARD_FILE_TYPE_REFUSAL } : p)) : all;
  const first = (mails[0] ?? files.find((f) => f.bytes))?.read;
  const [title, setTitle] = useState(() => titleOf(first));
  const [docTitle, setDocTitle] = useState(() => titleOf(files.find((f) => f.bytes)?.read));
  const [docType, setDocType] = useState(here?.kind === 'document' ? here.types[0]?.key ?? '' : '');
  const [folder, setFolder] = useState('');
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const type = types.find((t) => t.key === typeKey);
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [description, setDescription] = useState(() => mails.map((f) => mailDescription(f.read!.mail!, f.read!.mail!.sentAt ? formatDateTime(f.read!.mail!.sentAt) : null)).join('\n\n').slice(0, DROP_DESCRIPTION_MAX));
  const asked = type ? taskFieldKeys(target.def, type) : [];
  const shown = useShownFields(type?.fields ?? [], values, { title, state: null }, typeKey);
  // Dans l'ordre demandé ; un champ devenu obligatoire avec un autre (D-595) s'ajoute à la suite.
  const fields = [...asked, ...shown.filter((f) => f.required && f.visibleWhen && !asked.includes(f.key)).map((f) => f.key)].flatMap((k) => shown.find((f) => f.key === k && !f.formula) ?? []);
  const descriptionField = type?.fields.find((f) => f.key === type.roles?.description);

  /** Tâche déjà créée et parties déjà entrées : un nouvel essai ne refait que le reste. */
  const [task, setTask] = useState<Item | null>(null);
  const [failed, setFailed] = useState<Failure[]>([]);
  const done = useRef(new Map<string, string | null>());
  const placesRemoved = useRef(0);
  const [placed, setPlaced] = useState(0);
  const started = task !== null || placed > 0;

  const picked = parts.filter((p) => chosen.has(p.key) && !p.refusal);
  const issues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));
  const hasMail = (p: Part) => !!files[p.file]?.read?.mail;
  const oneDocument = here?.kind === 'document' && picked.length === 1;
  const ready = mode === 'task' ? !!type && title.trim() !== '' : picked.length > 0 && (!oneDocument || docTitle.trim() !== '');

  const send = async (into: (p: Part) => PlaceInto): Promise<Failure[]> => {
    const left = await placeParts(files, picked, into, done.current, call as DropCall, (e) => refusalText(toApiError(e)), (p) => {
      if (p.placeRemoved) placesRemoved.current += 1;
    });
    setPlaced(done.current.size);
    setFailed(left);
    return left;
  };

  const createTask = async (): Promise<Item> => {
    if (task) return task;
    const kept: FieldValues = Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== null && v !== '' && fields.some((f) => f.key === k)));
    if (descriptionField && description.trim()) kept[descriptionField.key] = description.trim();
    // Ensemble ou pas du tout : une tâche sans son lien ne se retrouverait pas depuis la réunion ou la fiche.
    const made = await withBatch(async (c) => {
      const item = await c('items.create', { projectId: target.projectId, typeKey: type!.key, title: title.trim(), fields: kept });
      if (target.source) await c('links.create', { projectId: target.projectId, fromId: item.id, toId: target.source.id, kind: target.source.link });
      return item;
    });
    setTask(made);
    target.onTaskCreated?.(made.id);
    return made;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    if (mode === 'task') {
      const r = await run(async () => {
        const item = await createTask();
        return { item, left: await send(() => ({ kind: 'item', itemId: item.id })) };
      });
      if (!r || r.left.length > 0) return;
      const open = target.onOpenItem;
      toast.success(`${r.item.ref} créée${picked.length > 0 ? ` avec ${plural(picked.length, 'pièce jointe', 'pièces jointes')}` : ''}.${photoPlaceRemoved(placesRemoved.current)}`, open ? { actions: [{ label: 'Ouvrir', run: () => open(r.item.id) }], about: [r.item.id] } : undefined);
      return onClose();
    }
    const r = await run(async () => {
      const left = await send((p) =>
        here!.kind === 'document'
          ? { kind: 'document', projectId: target.projectId, typeKey: docType, title: oneDocument ? docTitle.trim() : (p.piece === undefined ? titleOf(files[p.file]!.read) : titleOf({ fileName: p.fileName, size: 0, refusal: null, mail: null, mailProblem: null })) || p.fileName }
          : here!.kind === 'item'
            ? { kind: 'item', itemId: here!.itemId }
            : { kind: 'meeting', meetingId: here!.meetingId },
      );
      const documents = [...done.current.values()].filter((d) => d !== null);
      if (here!.kind === 'document' && folder) for (const documentId of documents) await call('documents.shelve', { documentId, folderId: folder });
      return { left, documents };
    });
    if (!r || r.left.length > 0) return;
    toast.success(here!.kind === 'document' ? plural(picked.length, 'document ajouté', 'documents ajoutés') + '.' : plural(picked.length, 'pièce jointe ajoutée', 'pièces jointes ajoutées') + '.' + photoPlaceRemoved(placesRemoved.current));
    if (here!.kind === 'document') here!.onAdded(r.documents);
    onClose();
  };

  const open = async (p: Part) => {
    // Par le lanceur : un second clic pendant la lecture n'ouvre pas le message deux fois.
    const opened = await run(() =>
      openInside(files[p.file]!, p.piece!, call as DropCall).catch((e: unknown) => {
        setFailed([{ part: p, why: refusalText(toApiError(e)) }]);
        return null;
      }),
    );
    if (opened) onInside(opened);
  };

  const toggle = (key: string) =>
    setChosen((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const check = (p: Part) => (
    <label className="checkbox">
      <input type="checkbox" checked={chosen.has(p.key) && !p.refusal} disabled={!!p.refusal || busy || done.current.has(p.key)} onChange={() => toggle(p.key)} />
      <span>
        {nameOfPart(p, hasMail(p))} <span className="muted small">{formatSize(p.size)}</span>
        {p.inline && !p.refusal && <span className="muted small"> · image du texte</span>}
        {p.refusal && <span className="small drop-refusal">{p.refusal}</span>}
      </span>
    </label>
  );

  const hereLabel = here?.kind === 'document' ? 'Ranger dans les documents' : here?.kind === 'item' ? `Joindre à ${here.ref}` : 'Joindre à la réunion';
  const action = started ? 'Réessayer' : mode === 'task' ? 'Créer la tâche' : here?.kind === 'document' ? 'Ranger' : 'Joindre';

  return (
    <Modal
      title={onBack ? 'Courriel joint' : files.length === 1 && mails.length === 1 ? 'Courriel déposé' : files.length === 1 ? 'Fichier déposé' : 'Fichiers déposés'}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {started ? 'Fermer' : 'Annuler'}
          </Button>
          {parts.length > 0 && (
            <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy || !ready}>
              {action}
            </Button>
          )}
        </>
      }
    >
      <ErrorBanner error={error} />
      {failed.length > 0 && (
        <div className="banner banner-warning" role="alert">
          <strong>
            {task ? `${task.ref} est créée, mais ` : ''}
            {plural(failed.length, 'fichier n’a pas été ajouté', 'fichiers n’ont pas été ajoutés')}.
          </strong>
          <ul>
            {failed.map((f) => (
              <li key={f.part.key}>
                {f.part.fileName} : {f.why}
              </li>
            ))}
          </ul>
        </div>
      )}
      {files.length === 0 && <p>{DROP_NOTHING}</p>}
      {note && (
        <p className="banner banner-warning" role="status">
          {note}
        </p>
      )}
      {onBack && !started && (
        <p>
          <button type="button" className="link-button small" onClick={onBack}>
            Revenir au courriel déposé
          </button>
        </p>
      )}
      <form id={`${id}-form`} onSubmit={submit}>
        <ul className="drop-files" aria-label="Fichiers déposés">
          {files.map((f, n) => {
            const own = parts.filter((p) => p.file === n);
            const mail = f.read?.mail;
            return (
              <li key={n}>
                {mail && (
                  <p className="drop-mail">
                    <strong>{mail.subject || 'Sans objet'}</strong>
                    <br />
                    <span className="small muted">
                      {[mail.from && `De ${mail.from}`, mail.sentAt && formatDateTime(mail.sentAt)].filter(Boolean).join(' · ')}
                    </span>
                  </p>
                )}
                {own[0] ? check(own[0]) : <span>{f.name}</span>}
                {f.problem && <span className="small drop-refusal">{f.problem}</span>}
                {f.read?.mailProblem && <span className="small drop-refusal">{f.read.mailProblem}</span>}
                {own.length > 1 && (
                  <ul className="drop-pieces" aria-label="Pièces jointes du courriel">
                    {own.slice(1).map((p) => (
                      <li key={p.key}>
                        {check(p)}{' '}
                        {isMailPiece(p) && !started && (
                          <button type="button" className="link-button small" disabled={busy} aria-label={`Lire ce courriel : ${p.fileName}`} onClick={() => void open(p)}>
                            Lire ce courriel
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {!!mail?.more && <p className="small muted">{plural(mail.more, 'autre pièce n’est pas montrée', 'autres pièces ne sont pas montrées')} : gardez le courriel entier.</p>}
              </li>
            );
          })}
        </ul>
        {parts.length > 0 && (
          <>
            {here && types.length > 0 && (
              <div className="drop-choice" role="radiogroup" aria-label="Que faire de ce dépôt ?">
                {(['here', 'task'] as const).map((m) => (
                  <label key={m} className="checkbox">
                    <input type="radio" name={`${id}-mode`} checked={mode === m} disabled={busy || started} onChange={() => setMode(m)} />
                    {m === 'here' ? hereLabel : 'Créer une tâche'}
                  </label>
                ))}
              </div>
            )}
            {mode === 'here' && here?.kind === 'document' && (
              <div className="form-grid">
                {oneDocument ? (
                  <div className="span-2">
                    <FormField label="Titre du document" htmlFor={`${id}-doc-title`} required>
                      <input id={`${id}-doc-title`} value={docTitle} maxLength={500} disabled={busy || started} onChange={(e) => setDocTitle(e.target.value)} />
                    </FormField>
                  </div>
                ) : (
                  picked.length > 1 && <p className="small muted span-2">Chaque fichier coché devient un document, au nom du fichier.</p>
                )}
                {here.types.length > 1 && (
                  <FormField label="Type de document" htmlFor={`${id}-doc-type`}>
                    <select id={`${id}-doc-type`} value={docType} disabled={busy || started} onChange={(e) => setDocType(e.target.value)}>
                      {here.types.map((t) => (
                        <option key={t.key} value={t.key}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </FormField>
                )}
                {here.folders.length > 0 && (
                  <FormField label="Dossier" htmlFor={`${id}-folder`}>
                    <select id={`${id}-folder`} value={folder} disabled={busy} onChange={(e) => setFolder(e.target.value)}>
                      <option value="">Aucun</option>
                      {here.folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.path}
                        </option>
                      ))}
                    </select>
                  </FormField>
                )}
              </div>
            )}
            {mode === 'task' && type && (
              <fieldset className="form-section" disabled={busy || task !== null}>
                <legend>Tâche à créer</legend>
                {types.length > 1 && (
                  <FormField label="Nature" htmlFor={`${id}-type`}>
                    <select
                      id={`${id}-type`}
                      value={typeKey}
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
                )}
                <FormField label={type.titleLabel ?? 'Titre'} htmlFor={`${id}-title`} required error={issues.get('title')}>
                  <input id={`${id}-title`} value={title} maxLength={500} onChange={(e) => setTitle(e.target.value)} />
                </FormField>
                <div className="form-grid">
                  {fields.map((f) => (
                    <div key={`${type.key}-${f.key}`} className={isWideField(f) ? 'span-2' : ''}>
                      <FormField label={f.label} htmlFor={`${id}-f-${f.key}`} required={f.required} hint={f.description} error={issues.get(`fields.${f.key}`)}>
                        <FieldInput
                          def={f}
                          id={`${id}-f-${f.key}`}
                          value={values[f.key]}
                          siblings={values}
                          onChange={(v) => setValues(changeField(type.fields, values, f.key, v))}
                          referenceOptions={target.items.filter((i) => i.typeKey === f.refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }))}
                        />
                      </FormField>
                    </div>
                  ))}
                </div>
                {descriptionField && (
                  <FormField label={descriptionField.label} htmlFor={`${id}-description`} error={issues.get(`fields.${descriptionField.key}`)}>
                    <textarea id={`${id}-description`} rows={mails.length > 0 ? 8 : 3} value={description} onChange={(e) => setDescription(e.target.value)} />
                  </FormField>
                )}
                <p className="small muted">
                  {picked.length > 0 ? `${plural(picked.length, 'fichier coché sera joint', 'fichiers cochés seront joints')} à la tâche.` : 'Aucun fichier coché : la tâche sera créée sans pièce jointe.'}
                  {target.source ? ` Elle sera reliée à ${target.source.ref}.` : ''}
                </p>
              </fieldset>
            )}
          </>
        )}
      </form>
    </Modal>
  );
}
