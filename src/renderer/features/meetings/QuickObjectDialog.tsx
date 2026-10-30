/**
 * Saisir un objet en séance (UC-30) : formulaire du type choisi (mêmes champs que la fiche), création par
 * `items.create`, puis inscription à l'ordre du jour (`meetings.addAgendaPoint { itemId }`) : l'objet devient son
 * propre point, relié à la réunion par le lien existant. Les types proposés viennent de la méthode du projet ;
 * rien n'est codé ici sur leur nature.
 */
import { useState, type FormEvent } from 'react';
import type { FieldValue, Item } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { useRunner } from './common';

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
  const { run, error, busy } = useRunner();
  const type = types.find((t) => t.key === typeKey);
  const issues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));
  const fields = type?.fields.filter((f) => !f.formula) ?? [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!type) return;
    let item = created;
    if (!item) {
      const input = Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== null && v !== '' && fields.some((f) => f.key === k)));
      item = (await run(() => call('items.create', { projectId: ctx.project.id, typeKey: type.key, title, fields: input }))) ?? null;
      if (!item) return;
      setCreated(item);
    }
    const made = item;
    const point = await run(() => call('meetings.addAgendaPoint', { meetingId, itemId: made.id }), `${made.ref} saisi et ajouté à l’ordre du jour`);
    if (point) onClose();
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
            {created ? 'Réessayer l’ajout à l’ordre du jour' : 'Enregistrer l’élément'}
          </Button>
        </>
      }
    >
      <p className="small muted">L’élément est créé dans le registre du projet puis ajouté à l’ordre du jour de la réunion : il figurera dans les sections du compte rendu qui listent ce type.</p>
      {created && (
        <div className="banner" role="status">
          <strong>{created.ref}</strong> est créé dans le registre, mais n’a pas pu être ajouté à l’ordre du jour. Réessayez, ou ajoutez-le depuis l’étape « Préparation ».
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
              <div key={`${type.key}-${f.key}`} className={f.type === 'longtext' || f.type === 'multienum' ? 'span-2' : ''}>
                <FormField label={f.label} htmlFor={`meetings-quick-f-${f.key}`} required={f.required} hint={f.description} error={issues.get(`fields.${f.key}`)}>
                  <FieldInput
                    def={f}
                    id={`meetings-quick-f-${f.key}`}
                    value={values[f.key]}
                    disabled={!!created}
                    onChange={(v) => setValues({ ...values, [f.key]: v })}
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
