/** Génération d'un document (nouveau ou nouvelle version) depuis un modèle publié (UC-25). */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import { typesWithTrait } from '../../../core/domain/method-model';
import { checkGenerationValues, generationFieldGroups, generationStartValues, issuesByField, usedDocFieldKeys } from '../../../core/documents/generation-fields';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { plural } from '../../components/text';
import type { ProjectContext } from '../types';
import { useRunner } from './common';
import { focusFirstFault, GenerationFields, refusalSummary } from './GenerationFields';

export function GenerateDialog({ ctx, documentId, templateId, onClose, onDone }: { ctx: ProjectContext; documentId?: string; templateId?: string | null; onClose: () => void; onDone: (id: string) => void }) {
  const templates = useQuery(() => call('documents.listTemplates', { methodKey: ctx.project.methodKey }), [ctx.project.methodKey]);
  const docTypes = typesWithTrait(ctx.method.definition, 'document').map((t) => t.key);
  const usable = (templates.data ?? []).filter((t) => t.publishedVersion !== null && !!t.typeKey && docTypes.includes(t.typeKey));
  const [chosen, setChosen] = useState(templateId ?? '');
  const [title, setTitle] = useState('');
  /** Version publiée choisie (projet historique) ; vide = la dernière publiée. */
  const [version, setVersion] = useState('');
  const { run, error, busy } = useRunner();
  /** Valeurs des champs du document saisies ici (nouveau document seulement) ; l'état reste à cette fenêtre. */
  const [values, setValues] = useState<FieldValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const inFlight = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const template = usable.find((t) => t.id === chosen) ?? (chosen ? undefined : usable[0]);

  const detail = useQuery(() => (template ? call('documents.getTemplate', { templateId: template.id }) : Promise.resolve(null)), [template?.id]);
  const published = (detail.data?.versions ?? []).filter((v) => v.status === 'published').reverse();

  const docType = ctx.method.definition.objectTypes.find((t) => t.key === template?.typeKey);
  const shownVersion = published.find((v) => String(v.version) === version) ?? published[0];
  const groups = useMemo(() => generationFieldGroups(docType?.fields ?? [], usedDocFieldKeys(shownVersion?.bindings ?? [])), [docType, shownVersion]);
  const ordered = [...groups.main, ...groups.others];
  const referenceOptions = (refType: string | undefined) => ctx.items.filter((i) => i.typeKey === refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }));

  useEffect(() => {
    if (!title && template && !documentId) setTitle(template.name);
    setVersion('');
  }, [template?.id]);

  useEffect(() => {
    setValues(generationStartValues(docType?.fields ?? []));
    setErrors({});
  }, [template?.id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!template || inFlight.current) return;
    // Nouveau document : contrôle immédiat par la règle du noyau ; le serveur reste l'autorité (refus reportés ci-dessous).
    let fields: FieldValues | undefined;
    if (!documentId) {
      const checked = checkGenerationValues(docType?.fields ?? [], values);
      const found = issuesByField(checked.issues);
      if (checked.issues.length) {
        setErrors(found);
        setTimeout(() => formRef.current && focusFirstFault(formRef.current, 'documents-generate-f', ordered, found), 0);
        return;
      }
      setErrors({});
      fields = checked.values;
    }
    inFlight.current = true;
    try {
      const r = await run(
        () =>
          call('documents.generate', {
            projectId: ctx.project.id,
            templateId: template.id,
            ...(documentId ? { documentId } : { title, ...(fields && Object.keys(fields).length ? { fields } : {}) }),
            ...(version ? { templateVersion: Number(version) } : {}),
          }),
        (g) => `${g.document.item.ref} : version ${g.version.version} générée${g.report.missing.length ? ` — ${plural(g.report.missing.length, 'valeur absente signalée', 'valeurs absentes signalées')}` : ''}`,
        (e) => {
          // Refus du serveur (borne, option inconnue, référence d'un autre projet…) : reportés sous les champs, saisie conservée.
          const found = issuesByField(e.issues);
          setErrors(found);
          if (Object.keys(found).length) setTimeout(() => formRef.current && focusFirstFault(formRef.current, 'documents-generate-f', ordered, found), 0);
        },
      );
      if (r) onDone(r.document.item.id);
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <Modal
      title={documentId ? 'Régénérer le document' : 'Générer un document'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="documents-generate" disabled={busy || !template || (!documentId && !title.trim())}>
            Générer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {templates.loading && !templates.data && <Spinner />}
      {templates.data && usable.length === 0 && (
        <div className="banner banner-warning" role="status">
          Aucun modèle publié pour la méthode de ce projet. Importez et publiez un modèle dans « Modèles de documents », ou essayez le modèle d’exemple proposé dans l’onglet Documents.
        </div>
      )}
      <form id="documents-generate" ref={formRef} onSubmit={submit} noValidate>
        <FormField label="Modèle" htmlFor="documents-generate-template" required>
          <select id="documents-generate-template" value={template?.id ?? ''} onChange={(e) => setChosen(e.target.value)} disabled={!!templateId}>
            {usable.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} (v{t.publishedVersion}, {t.typeLabel ?? t.typeKey})
              </option>
            ))}
          </select>
        </FormField>
        {published.length > 1 && (
          <FormField label="Version du modèle" htmlFor="documents-generate-version" hint="Une version antérieure reste utilisable, par exemple pour un projet resté sur une ancienne version de méthode.">
            <select id="documents-generate-version" value={version} onChange={(e) => setVersion(e.target.value)}>
              <option value="">Dernière publiée (v{published[0]!.version})</option>
              {published.slice(1).map((v) => (
                <option key={v.id} value={v.version}>
                  Version {v.version} (publiée pour la méthode {v.validatedMethodVersion})
                </option>
              ))}
            </select>
          </FormField>
        )}
        {!documentId && (
          <FormField label="Titre du document" htmlFor="documents-generate-title" required>
            <input id="documents-generate-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} />
          </FormField>
        )}
        {!documentId && ordered.length > 0 && (
          <>
            {Object.keys(errors).length > 0 && (
              <div className="banner banner-error" role="alert" data-generate-refusal>
                {refusalSummary(ordered, errors)}
              </div>
            )}
            <GenerationFields
              groups={groups}
              values={values}
              errors={errors}
              onChange={(key: string, v: FieldValue) => setValues((cur) => ({ ...cur, [key]: v }))}
              referenceOptions={referenceOptions}
              idPrefix="documents-generate-f"
            />
          </>
        )}
        <p className="muted small">
          Les valeurs proviennent des données du projet selon les correspondances du modèle. Une valeur absente est signalée dans le
          document et dans le compte rendu, jamais inventée. {documentId ? 'Une nouvelle version est créée ; les précédentes sont conservées.' : ''}
        </p>
      </form>
    </Modal>
  );
}
