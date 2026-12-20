/**
 * « Créer ce livrable » depuis l'onglet Documents du projet (mandat D-288, tranche Doc-B2 ; L2.3-a, L2.3-l) : note de cadrage,
 * relevé de décisions, procès-verbal de mise en production. Le choix prépare la copie du modèle fourni pour la méthode du
 * projet (`create-deliverable-steps.ts`), puis l'onglet ouvre la génération existante (`GenerateDialog`) et, une fois le
 * document généré, le sélectionne et ouvre d'office l'éditeur natif de sa page (`DocumentView`, prop `openNative`, Doc-B3 :
 * éditeur unique, avec ses gardes). Un emplacement sans donnée de même nom est laissé « à rédiger dans le document » (Doc-B3) ;
 * une donnée de même nom inutilisable arrête la préparation, nommée, **avant toute écriture** : rien n'est ajouté, publié ni
 * inventé. Droits lus sans trace (`deliverableRights`), phrase propre à ce geste.
 *
 * D1 (VIS-10, GES-04, audit du 18/12/2026) : un livrable se choisit dans la liste (une ligne par modèle, choix par clic), puis un seul
 * bouton bleu « Créer ce livrable » en pied de fenêtre — plus un gros bouton bleu par carte.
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
  const [chosen, setChosen] = useState<string>(PROJECT_DELIVERABLES[0]?.key ?? '');
  const choice = PROJECT_DELIVERABLES.find((d) => d.key === chosen);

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
    <Modal
      title="Créer un livrable"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Fermer</Button>
          <Button
            variant="primary"
            disabled={!choice || busy !== null || rights.loading}
            onClick={() => choice && void create(choice.key, choice.label)}
            aria-label={choice ? `Créer ce livrable : ${choice.label}` : 'Créer ce livrable'}
          >
            {busy !== null ? 'Préparation…' : 'Créer ce livrable'}
          </Button>
        </>
      }
    >
      {/* Audit du 18/12/2026 (MOT-08, MOT-09) : une phrase visible ; le détail, en phrases courtes, replié sous « En savoir plus ». */}
      <MoreHelp lead="Choisissez un livrable : Project OS le prépare avec les données du projet, puis l’ouvre pour que vous le complétiez.">
        <p>Le livrable part du modèle fourni, rangé dans « Modèles de documents ».</p>
        <p>Une section sans donnée reste « à rédiger » dans le document. Une valeur absente y est signalée, jamais inventée.</p>
        <p>Vous complétez le document dans Project OS, puis vous l’enregistrez comme nouvelle version.</p>
        {typesWithTrait(def, 'deliverable')[0] && (
          <p>
            Un élément « {typesWithTrait(def, 'deliverable')[0]!.label} » du même nom est aussi créé dans la rubrique « {typesWithTrait(def, 'deliverable')[0]!.pluralLabel} ».
            S’il existe déjà et reste ouvert, il est repris. Passer le document à « terminé » le valide pour le jalon.
          </p>
        )}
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
      <fieldset className="deliverable-choice" aria-label="Livrables">
        <legend className="sr-only">Livrable à créer</legend>
        {PROJECT_DELIVERABLES.map((d) => (
          <label key={d.key} className={`deliverable-option${d.key === chosen ? ' is-chosen' : ''}`} data-deliverable={d.key}>
            <input type="radio" name="deliverable" value={d.key} checked={d.key === chosen} disabled={busy !== null} onChange={() => { setChosen(d.key); setFailure(null); }} />
            <span>
              <span className="deliverable-option-title" id={`deliverable-${d.key}`}>
                {d.label}
              </span>
              <span className="small muted deliverable-option-text">{d.summary}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {failure && (
        <div className="banner banner-warning" role="alert" data-deliverable-stop data-deliverable-failed={failure.key}>
          {failure.message}
        </div>
      )}
    </Modal>
  );
}
