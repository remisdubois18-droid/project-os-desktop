/** Génération d'un document (nouveau ou nouvelle version) depuis un modèle publié (UC-25). */
import { useEffect, useState, type FormEvent } from 'react';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { useRunner } from './common';

export function GenerateDialog({ ctx, documentId, templateId, onClose, onDone }: { ctx: ProjectContext; documentId?: string; templateId?: string | null; onClose: () => void; onDone: (id: string) => void }) {
  const templates = useQuery(() => call('documents.listTemplates', { methodKey: ctx.project.methodKey }), [ctx.project.methodKey]);
  const docTypes = typesWithTrait(ctx.method.definition, 'document').map((t) => t.key);
  const usable = (templates.data ?? []).filter((t) => t.publishedVersion !== null && !!t.typeKey && docTypes.includes(t.typeKey));
  const [chosen, setChosen] = useState(templateId ?? '');
  const [title, setTitle] = useState('');
  /** Version publiée choisie (projet historique) ; vide = la dernière publiée. */
  const [version, setVersion] = useState('');
  const { run, error, busy } = useRunner();
  const template = usable.find((t) => t.id === chosen) ?? (chosen ? undefined : usable[0]);

  const detail = useQuery(() => (template ? call('documents.getTemplate', { templateId: template.id }) : Promise.resolve(null)), [template?.id]);
  const published = (detail.data?.versions ?? []).filter((v) => v.status === 'published').reverse();

  useEffect(() => {
    if (!title && template && !documentId) setTitle(template.name);
    setVersion('');
  }, [template?.id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!template) return;
    const r = await run(
      () => call('documents.generate', { projectId: ctx.project.id, templateId: template.id, ...(documentId ? { documentId } : { title }), ...(version ? { templateVersion: Number(version) } : {}) }),
      (g) => `${g.document.item.ref} : version ${g.version.version} générée${g.report.missing.length ? ` — ${g.report.missing.length} valeur(s) absente(s) signalée(s)` : ''}`,
    );
    if (r) onDone(r.document.item.id);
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
          Aucun modèle publié pour la méthode de ce projet. Importez et publiez un modèle dans « Modèles de documents ».
        </div>
      )}
      <form id="documents-generate" onSubmit={submit}>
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
        <p className="muted small">
          Les valeurs proviennent des données du projet selon les correspondances du modèle. Une valeur absente est signalée dans le
          document et dans le compte rendu, jamais inventée. {documentId ? 'Une nouvelle version est créée ; les précédentes sont conservées.' : ''}
        </p>
      </form>
    </Modal>
  );
}
