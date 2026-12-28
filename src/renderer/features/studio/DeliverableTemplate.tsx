/**
 * Modèle d'un document attendu (SM-19, D-753) : le choisir, le créer ou l'ouvrir sans quitter le fil de la méthode, même jamais publiée.
 * Le lien est tenu par le module Documents, jamais dans la définition ; il vaut donc aussi pour une version publiée.
 */
import { useContext, useRef, useState } from 'react';
import type { ApiResult } from '../../../core/contracts/api';
import type { CreatedFormat } from '../../../core/contracts/api/documents-template-editor';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { Deliverable } from '../../../core/contracts/method-v2';
import { linkedTemplate, templateChoices } from '../../../core/documents/template-serving';
import { starterContent } from '../../../core/documents/template-starters';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { MenuButton } from '../../components/Menu';
import { Button } from '../../components/ui';
import { methodAnchor, NavigationContext, templateAnchor } from '../../shell/navigation';

const FORMATS: readonly [CreatedFormat, string][] = [['docx', 'Document Word'], ['xlsx', 'Classeur Excel'], ['pptx', 'Présentation PowerPoint']];

/** Modèles de document de la méthode, brouillons compris. */
export const useMethodTemplates = (methodKey: string) => useQuery(() => call('documents.listTemplates', { methodKey }), [methodKey], exceptProjectContent);
type MethodTemplates = ReturnType<typeof useMethodTemplates>;

const lastVersion = (t: ApiResult<'documents.getTemplate'>) => t.versions.at(-1)!.id;

export function DeliverableTemplate({ def, deliverable: d, templates, mode, onSave, onRefused }: {
  def: MethodDefinition;
  deliverable: Deliverable;
  templates: MethodTemplates;
  /** Version publiée qu'on lit, ou brouillon qu'on écrit : l'écran où revenir après le modèle. */
  mode: 'view' | 'edit';
  onSave: () => Promise<boolean>;
  /** Refus à montrer ; `null` : le geste a réussi. */
  onRefused: (message: string | null) => void;
}) {
  const navigation = useContext(NavigationContext);
  const busy = useRef(false);
  const linked = linkedTemplate(templates.data ?? [], d.id);
  const type = def.objectTypes.find((t) => t.key === d.typeKey);
  /** Un geste à la fois. */
  const gesture = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    onRefused(null);
    try {
      await work();
    } catch (e) {
      onRefused(toApiError(e).message);
    } finally {
      busy.current = false;
    }
  };
  const link = (templateId: string | null) => call('documents.setDeliverableTemplate', { methodKey: def.key, deliverableId: d.id, templateId });
  const open = (versionId: string) => navigation?.navigate({ kind: 'section', key: 'documents', anchor: templateAnchor(versionId, { section: 'studio', anchor: methodAnchor(def, mode) }) });
  const create = (format: CreatedFormat) =>
    gesture(async () => {
      if (!(await onSave())) return;
      const name = d.label.trim() || 'Document';
      const made = await call('documents.createTemplate', { format, name, methodKey: def.key, typeKey: d.typeKey, ...starterContent(format, 'vide', name, null) });
      await link(made.id);
      open(lastVersion(made));
    });
  const refused = type?.traits.includes('document') ? undefined : `« ${type?.label ?? 'Cette sorte'} » n’est pas une sorte de document : choisissez-en une autre pour ce document.`;
  return (
    <div className="studio-inline-label" data-deliverable-template>
      <label>
        Modèle de document{' '}
        <select aria-label={`Modèle de document du document « ${d.label} »`} value={linked?.id ?? ''} disabled={!templates.data} onChange={(e) => {
          const id = e.target.value || null;
          void gesture(async () => {
            // Le lien n'écrit rien dans la méthode ; seul un document ajouté à l'instant demande d'enregistrer d'abord.
            await link(id).catch(async (e: unknown) => {
              if (!(await onSave())) throw e;
              await link(id);
            });
            templates.reload();
          });
        }}>
          <option value="">{templates.failed && !templates.data ? 'Non lu' : 'Aucun'}</option>
          {templateChoices(templates.data ?? [], { methodKey: def.key, typeKey: d.typeKey }).map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}{t.publishedVersion === null ? ' (brouillon)' : ''}
            </option>
          ))}
        </select>
      </label>{' '}
      {linked ? (
        <Button size="sm" aria-label={`Ouvrir le modèle du document « ${d.label} »`} onClick={() => void gesture(async () => {
          if (await onSave()) open(lastVersion(await call('documents.getTemplate', { templateId: linked.id })));
        })}>
          Ouvrir le modèle
        </Button>
      ) : (
        <MenuButton size="sm" label="Créer son modèle" ariaLabel={`Créer le modèle du document « ${d.label} »`} testId="deliverable-template-new" entries={FORMATS.map(([format, label]) => ({ key: format, label, onSelect: () => void create(format), ...(refused ? { disabled: refused } : {}) }))} />
      )}
    </div>
  );
}

/** Documents attendus d'une version publiée, avec leur modèle : il se crée ou se change sans nouvelle version de la méthode. */
export function PublishedDeliverables({ def }: { def: MethodDefinition }) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const templates = useMethodTemplates(def.key);
  const steps = [...def.phases.map((p) => ({ key: p.key as string | null, label: p.label })), { key: null, label: 'Fin du projet' }];
  return (
    <section className="studio-panel" aria-labelledby="studio-published-documents">
      <h2 id="studio-published-documents">Documents attendus et leurs modèles</h2>
      {refusal && <p role="alert" className="banner banner-warning">{refusal}</p>}
      {steps.map((s) => {
        const documents = (def.deliverables ?? []).filter((d) => d.phase === s.key);
        return documents.length === 0 ? null : (
          <div key={s.key ?? ''}>
            <h3>{s.label}</h3>
            <ul className="studio-published-documents">
              {documents.map((d) => (
                <li key={d.id}>
                  <strong>{d.label}</strong>
                  <DeliverableTemplate def={def} deliverable={d} templates={templates} mode="view" onSave={async () => true} onRefused={setRefusal} />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
