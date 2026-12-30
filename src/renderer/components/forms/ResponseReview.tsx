/** Réponse reçue, à relire avant de la classer (D-704). Rien n'est créé tant que la personne n'a pas confirmé ; elle peut tout corriger. */
import { useId, useState } from 'react';
import type { FormResponsePreview } from '../../../core/contracts/api/forms';
import type { FieldValues } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { changeField, isRequiredNow, missingRequired, shownFields } from '../../../core/domain/field-rules';
import { displayText } from '../../../core/domain/project-file';
import { FORM_TITLE_MAX } from '../../../core/forms';
import { call, toApiError, type ApiError } from '../../api/client';
import { FieldInput, type ReferenceOption } from '../FieldInput';
import { Button, ErrorBanner, FormField, Modal } from '../ui';

export function ResponseReview({
  preview,
  filePath,
  kind,
  fields: defs,
  references,
  onDone,
  onClose,
}: {
  preview: FormResponsePreview;
  filePath: string;
  /** Ce qui sera créé : « Demande », « Risque »… */
  kind: string;
  fields: readonly FieldDef[];
  references: (def: FieldDef) => ReferenceOption[];
  onDone: (made: { id: string; ref: string }) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [title, setTitle] = useState(preview.title);
  const [values, setValues] = useState<FieldValues>(preview.fields);
  const [error, setError] = useState<ApiError | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const context = { title };
  // Ce que la réponse remplit, et ce que la fiche exige : le reste se complète ensuite sur la fiche.
  const shown = shownFields(defs, values, context).filter((f) => !f.formula && (isRequiredNow(f, defs, values, context) || Object.hasOwn(preview.fields, f.key) || (values[f.key] ?? null) !== null));
  const missing = new Map(missingRequired(defs, values, context).map((i) => [i.path, i.message]));
  const refused = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));
  const said = (path: string): string | undefined => (tried ? missing.get(path) : undefined) ?? refused.get(path);

  const accept = async () => {
    if (busy) return;
    setTried(true);
    if (title.trim() === '' || missing.size > 0) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await call('form.acceptResponse', { formId: preview.formId, filePath, digest: preview.digest, title, fields: values, ...(preview.alreadyAt ? { again: true as const } : {}) }));
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      wide
      title={`Réponse de ${displayText(preview.respondentName)}`}
      unsaved={title !== preview.title || JSON.stringify(values) !== JSON.stringify(preview.fields)}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Ne pas classer</Button>
          <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy}>
            {preview.alreadyAt ? 'Créer une seconde fois' : `Créer : ${kind}`}
          </Button>
        </>
      }
    >
      <form
        id={`${id}-form`}
        className="form-review"
        autoComplete="off"
        noValidate
        data-testid="form-review"
        onSubmit={(e) => {
          e.preventDefault();
          void accept();
        }}
      >
        <p className="muted">Formulaire « {preview.formTitle} ». Relisez la réponse et corrigez-la au besoin. Rien n’est créé avant votre accord.</p>
        {preview.alreadyAt && (
          <p className="banner banner-warning" role="status">
            Cette réponse a déjà été classée le {formatDateFr(preview.alreadyAt.slice(0, 10))}
            {preview.already ? ` par ${preview.already.by} : ${preview.already.ref} « ${preview.already.title} ».` : '.'}
          </p>
        )}
        {preview.setAside.length > 0 && (
          <div className="banner banner-warning" role="status">
            <strong>Ces réponses ne conviennent pas à leur question. Elles ne sont pas reprises :</strong>
            <ul>
              {preview.setAside.map((i, n) => (
                <li key={n}>{i.message}</li>
              ))}
            </ul>
          </div>
        )}
        {preview.unknown > 0 && (
          <p className="banner banner-warning" role="status">
            {preview.unknown === 1 ? 'Une réponse ne correspond' : `${preview.unknown} réponses ne correspondent`} à aucune question de ce formulaire. Ouvrez le fichier reçu pour la lire.
          </p>
        )}
        {preview.unplaced.length > 0 && (
          <div className="banner banner-warning" role="status">
            <strong>Aucun champ de la fiche ne reçoit ces réponses. Recopiez-les ci-dessous si vous en avez besoin :</strong>
            <ul>
              {preview.unplaced.map((line, n) => (
                <li key={n}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        <FormField label="Intitulé" htmlFor={`${id}-title`} required error={(tried && title.trim() === '' ? 'L’intitulé est obligatoire.' : undefined) ?? refused.get('title')}>
          <input id={`${id}-title`} type="text" maxLength={FORM_TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} data-autofocus />
        </FormField>
        {shown.map((f) => (
          <FormField key={f.key} label={f.label} htmlFor={`${id}-${f.key}`} required={isRequiredNow(f, defs, values, context)} hint={f.description} error={said(`fields.${f.key}`)}>
            <FieldInput def={f} id={`${id}-${f.key}`} value={values[f.key]} siblings={values} onChange={(v) => setValues((now) => changeField(defs, now, f.key, v))} referenceOptions={references(f)} />
          </FormField>
        ))}
        <ErrorBanner error={error} />
      </form>
    </Modal>
  );
}
