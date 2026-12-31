/**
 * Fenêtres d'une suite (D-794) : ajouter, modifier, terminer. La fiche d'un projet clôturé se lit seulement ; ces fenêtres-ci s'ouvrent dans les
 * deux cas, pour que le geste soit le même avant et après la clôture.
 */
import { useState } from 'react';
import type { FieldValue, FieldValues, Item } from '../../../core/contracts/entities';
import { startValue } from '../../../core/domain/fields';
import { changeField, isRequiredNow, shownFields } from '../../../core/domain/field-rules';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { referenceChoices } from '../../../core/domain/reference-choices';
import type { FollowupLine, FollowupsConfig } from '../../../core/followups';
import { call, withBatch } from '../../api/client';
import { createTitle } from '../../components/create-words';
import { FieldInput } from '../../components/FieldInput';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';

export function FollowupDialog({ ctx, config, item, onClose }: { ctx: ProjectContext; config: FollowupsConfig; /** `null` : une suite nouvelle. Lue à l'ouverture. */ item: Item | null; onClose: (saved: boolean) => void }) {
  const type = findType(ctx.method.definition, config.typeKey)!;
  const [title, setTitle] = useState(item?.title ?? '');
  const [values, setValues] = useState<FieldValues>(() => item?.fields ?? Object.fromEntries(type.fields.flatMap((f) => (f.defaultValue === undefined ? [] : [[f.key, startValue(f) as FieldValue]]))));
  const { run, error, busy } = useRunner({ once: true });
  // Ce qui a été constaté s'écrit en terminant ; une pièce jointe s'ajoute depuis la fiche, projet en cours.
  const fields = shownFields(type.fields, values).filter((f) => !f.formula && f.type !== 'file' && f.key !== config.outcomeField);
  const issue = (key: string) => error?.issues?.find((i) => i.path === `fields.${key}`)?.message;
  const send = async () => {
    const changed = Object.fromEntries(type.fields.filter((f) => !f.formula && f.type !== 'file' && JSON.stringify(values[f.key] ?? null) !== JSON.stringify(item?.fields[f.key] ?? null)).map((f) => [f.key, values[f.key] ?? null]));
    const saved = await run(
      () => (item ? call('items.update', { id: item.id, rev: item.rev, title: title.trim(), fields: changed }) : call('items.create', { projectId: ctx.project.id, typeKey: type.key, title: title.trim(), fields: changed })),
      (done) => (item ? `${done.ref} est enregistrée.` : `${done.ref} est ajoutée.`),
    );
    if (saved) onClose(true);
  };
  return (
    <Modal
      title={item ? `Modifier ${item.ref}` : createTitle(type.label)}
      onClose={() => onClose(false)}
      footer={
        <>
          <Button onClick={() => onClose(false)}>Annuler</Button>
          <Button variant="primary" disabled={busy || !title.trim()} onClick={() => void send()}>
            {item ? 'Enregistrer' : 'Ajouter'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} title="La suite n’est pas enregistrée." />
      <FormField label={type.titleLabel ?? 'Titre'} htmlFor="followup-title" required>
        <input id="followup-title" type="text" maxLength={500} value={title} data-autofocus="" onChange={(e) => setTitle(e.target.value)} />
      </FormField>
      {fields.map((f) => (
        <FormField key={f.key} label={f.label} htmlFor={`followup-${f.key}`} hint={f.description} required={isRequiredNow(f, type.fields, values)} error={issue(f.key)}>
          <FieldInput def={f} id={`followup-${f.key}`} value={values[f.key]} siblings={values} referenceOptions={referenceChoices(ctx.items, f.refType, item?.id)} onChange={(v) => setValues((was) => changeField(type.fields, was, f.key, v))} />
        </FormField>
      ))}
    </Modal>
  );
}

export function FinishDialog({ ctx, config, row, rev, dropped, onClose }: { ctx: ProjectContext; config: FollowupsConfig; row: FollowupLine; /** Version lue à l'ouverture. */ rev: number; dropped: boolean; onClose: (saved: boolean) => void }) {
  const def = ctx.method.definition;
  const outcome = findType(def, config.typeKey)?.fields.find((f) => f.key === config.outcomeField);
  const to = findWorkflow(def, config.typeKey)?.states.find((s) => s.category === (dropped ? 'cancelled' : 'done'))?.key;
  const [text, setText] = useState(row.outcome ?? '');
  const { run, error, busy } = useRunner({ once: true });
  const send = async () => {
    const said = text.trim();
    const saved = await run(
      () =>
        withBatch(async (inBatch) => {
          const item = outcome && said !== (row.outcome ?? '') ? await inBatch('items.update', { id: row.id, rev, fields: { [outcome.key]: said || null } }) : { rev };
          return inBatch('items.transition', { id: row.id, rev: item.rev, to: to!, ...(said ? { comment: said.slice(0, 2000) } : {}) });
        }),
      dropped ? `${row.ref} est classée sans suite.` : `${row.ref} est terminée.`,
    );
    if (saved) onClose(true);
  };
  return (
    <Modal
      title={dropped ? `Classer ${row.ref} sans suite` : `Terminer ${row.ref}`}
      onClose={() => onClose(false)}
      footer={
        <>
          <Button onClick={() => onClose(false)}>Annuler</Button>
          <Button variant="primary" disabled={busy || !to} onClick={() => void send()}>
            {dropped ? 'Classer sans suite' : 'Terminer'}
          </Button>
        </>
      }
    >
      <p>
        <strong>{row.title}</strong>
      </p>
      {row.expected && <p>Résultat attendu : {row.expected}</p>}
      <FormField label={dropped ? 'Raison' : (outcome?.label ?? 'Commentaire')} htmlFor="followup-outcome" hint={dropped ? 'Exemple : « Matériel remplacé, garantie sans objet ».' : 'Exemple : « Contrat non renouvelé, préavis envoyé ».'}>
        <textarea id="followup-outcome" rows={3} value={text} data-autofocus="" onChange={(e) => setText(e.target.value)} />
      </FormField>
      <ErrorBanner error={error} title="Rien n’a été enregistré." />
    </Modal>
  );
}
