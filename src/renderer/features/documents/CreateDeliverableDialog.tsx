/**
 * « Créer ce livrable » depuis l'onglet Documents du projet (mandat D-288, tranche Doc-B2 ; L2.3-a, L2.3-l) : note de cadrage,
 * relevé de décisions, procès-verbal de mise en production. Le choix prépare la copie du modèle fourni pour la méthode du
 * projet (`create-deliverable-steps.ts`), puis l'onglet ouvre la génération existante (`GenerateDialog`) et, une fois le
 * document généré, le sélectionne et ouvre d'office l'éditeur natif de sa page (`DocumentView`, prop `openNative`, Doc-B3 :
 * éditeur unique, avec ses gardes). Un emplacement sans donnée de même nom est laissé « à rédiger dans le document » (Doc-B3) ;
 * une donnée de même nom inutilisable arrête la préparation, nommée, **avant toute écriture** : rien n'est ajouté, publié ni
 * inventé. Droits lus sans trace (`deliverableRights`), phrase propre à ce geste.
 */
import { useState } from 'react';
import { MoreHelp } from '../../components/MoreHelp';
import { PROJECT_DELIVERABLES } from '../../../core/documents/library-deliverables';
import { typesWithTrait } from '../../../core/domain/method-model';
import { call, withBatch, type Atomic } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { createDeliverable, deliverableRights } from './create-deliverable-steps';
import type { StepCall } from './example-model-steps';

const stepCall: StepCall = (method, params) => (call as unknown as (m: string, p: unknown) => Promise<never>)(method, params);

export function CreateDeliverableDialog({ ctx, onClose, onReady }: { ctx: ProjectContext; onClose: () => void; onReady: (templateId: string, title: string, key: string) => void }) {
  const def = ctx.method.definition;
  const docTypes = typesWithTrait(def, 'document');
  const [docTypeKey, setDocTypeKey] = useState(docTypes[0]?.key ?? '');
  const rights = useQuery(() => deliverableRights(async () => 'yes'), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);

  const create = async (key: string, label: string) => {
    if (busy || rights.loading) return;
    setBusy(key);
    setFailure(null);
    try {
      const r = await createDeliverable(stepCall, { libraryKey: key, def, docTypeKey, writeRefusal: rights.data ?? null, atomic: withBatch as unknown as Atomic<StepCall> });
      if (r.ok) onReady(r.templateId, label, key);
      else setFailure({ key, message: r.message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal title="Créer un livrable" onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      {/* Audit du 18/12/2026 (C3, GES-06) : une phrase d'action visible, le fonctionnement replié. */}
      <p>Choisissez le document à préparer : il est prérempli avec les données du projet, vous le complétez ensuite.</p>
      <MoreHelp label="En savoir plus">
      <p className="small">
        Le document part du modèle rangé dans « Modèles de documents ». Une partie sans information dans le projet reste « à rédiger » et une valeur
        absente est signalée, jamais inventée. Le document s’ouvre ensuite dans Project OS pour que vous le complétiez et l’enregistriez comme
        nouvelle version.
        {typesWithTrait(def, 'deliverable')[0] && (
          <>
            {' '}
            Un élément « {typesWithTrait(def, 'deliverable')[0]!.label} » du même nom est aussi créé (ou retrouvé, s’il est encore ouvert) dans la rubrique «{' '}
            {typesWithTrait(def, 'deliverable')[0]!.pluralLabel} » et relié au document : passer le document à « terminé » le valide pour le jalon.
          </>
        )}
      </p>
      </MoreHelp>
      {docTypes.length > 1 && (
        <FormField label="Type de document" htmlFor="deliverable-doc-type">
          <select id="deliverable-doc-type" value={docTypeKey} onChange={(e) => setDocTypeKey(e.target.value)}>
            {docTypes.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      <ul className="documents-rows" aria-label="Livrables">
        {PROJECT_DELIVERABLES.map((d) => (
          <li key={d.key} className="card" data-deliverable={d.key}>
            <p className="empty-title" id={`deliverable-${d.key}`}>
              {d.label}
            </p>
            <p className="small muted">{d.summary}</p>
            <Button variant="primary" disabled={busy !== null || rights.loading} onClick={() => void create(d.key, d.label)} aria-label={`Créer ce livrable : ${d.label}`}>
              {busy === d.key ? 'Préparation…' : 'Créer ce livrable'}
            </Button>
            {failure?.key === d.key && (
              <div className="banner banner-warning" role="alert" data-deliverable-stop>
                {failure.message}
              </div>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
