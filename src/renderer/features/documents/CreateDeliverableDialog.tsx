/**
 * « Créer ce livrable » depuis l'onglet Documents du projet (mandat D-288, tranche Doc-B2 ; L2.3-a, L2.3-l) : note de cadrage,
 * relevé de décisions, procès-verbal de mise en production. Le choix prépare la copie du modèle fourni pour la méthode du
 * projet (`create-deliverable-steps.ts`). Un emplacement sans donnée de même nom est laissé « à rédiger dans le document »
 * (Doc-B3) ; une donnée de même nom inutilisable arrête la préparation, nommée, **avant toute écriture** : rien n'est ajouté,
 * publié ni inventé. Droits lus sans trace (`deliverableRights`), phrase propre à ce geste.
 *
 * NOV-01 (audit du 21/12/2026) : une fois la copie prête, la génération suit **dans cette même fenêtre**, sans seconde fenêtre
 * « Générer un document » : d'abord, si des rubriques de la fiche projet reprises par le document sont vides, la fenêtre les nomme
 * et propose de les remplir (ouverture de la fiche, section dépliée) ou de générer quand même ; puis le document est généré avec
 * le nom du livrable pour titre. La fenêtre « Générer un document » ne s'ouvre plus que lorsque la génération demande une saisie
 * (champ obligatoire du type Document, signataires d'un procès-verbal à vérifier, ou champs du document que le modèle reprend) :
 * `onReady`, comme avant. `start` (facultatif) :
 * livrable à préparer dès l'ouverture (bouton « Créer une note de cadrage » de la fenêtre « Générer un document » sans modèle).
 */
import { useEffect, useRef, useState } from 'react';
import type { DocumentsResults, TemplateDetail } from '../../../core/contracts/api/documents';
import { PROJECT_DELIVERABLES } from '../../../core/documents/library-deliverables';
import { checkGenerationValues, generationStartValues, usedDocFieldKeys } from '../../../core/documents/generation-fields';
import { isRedactionMissing } from '../../../core/documents/sources';
import { findType, typesWithTrait } from '../../../core/domain/method-model';
import { signatairesWarning } from '../../../core/quality/proces-verbal';
import { call, withBatch, type Atomic } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, FormField, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { createDeliverable, deliverableRights } from './create-deliverable-steps';
import type { StepCall } from './example-model-steps';
import { MOTS } from './mots-modeles';
import { sectionToOpen, sheetGaps, sheetSectionAnchor, type SheetGap } from './sheet-gaps';

const stepCall: StepCall = (method, params) => (call as unknown as (m: string, p: unknown) => Promise<never>)(method, params);

/** Copie prête dont la génération attend la réponse de la personne sur les rubriques vides de la fiche. */
interface Pending {
  templateId: string;
  key: string;
  label: string;
  gaps: SheetGap[];
}

export function CreateDeliverableDialog({
  ctx,
  onClose,
  onReady,
  onGenerated,
  start,
}: {
  ctx: ProjectContext;
  onClose: () => void;
  /** La génération demande une saisie : la fenêtre « Générer un document » prend le relais avec ce modèle et ce titre. */
  onReady: (templateId: string, title: string, key: string) => void;
  /** Document généré dans cette fenêtre (NOV-01). */
  onGenerated: (documentId: string, title: string, key: string) => void;
  start?: string | undefined;
}) {
  const def = ctx.method.definition;
  const toast = useToast();
  const docTypes = typesWithTrait(def, 'document');
  const [docTypeKey, setDocTypeKey] = useState(docTypes[0]?.key ?? '');
  const rights = useQuery(() => deliverableRights(async () => 'yes'), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const started = useRef(false);

  /** Génère dans cette fenêtre, ou passe la main à « Générer un document » quand une saisie est demandée. */
  const generate = async (templateId: string, key: string, label: string, detail: TemplateDetail) => {
    const docType = findType(def, docTypeKey);
    const published = detail.versions.filter((v) => v.status === 'published').at(-1);
    const fields = docType?.fields ?? [];
    const checked = checkGenerationValues(fields, generationStartValues(fields));
    const signataires = docType && published ? signatairesWarning(def, docType.key, published.bindings) : null;
    // Relecture : le modèle reprend des champs du document (procès-verbal, dossier d'exploitation de la Méthode simple 1.14.0, STU-08) :
    // la fenêtre « Générer un document » les propose à la saisie, au lieu de les laisser « valeur absente ».
    const asksDocFields = usedDocFieldKeys(published?.bindings ?? []).length > 0;
    if (checked.issues.length > 0 || signataires || asksDocFields) {
      onReady(templateId, label, key);
      return;
    }
    const g = await call('documents.generate', {
      projectId: ctx.project.id,
      templateId,
      title: label,
      ...(Object.keys(checked.values).length ? { fields: checked.values } : {}),
    });
    toast.success(generatedSentence(g));
    onGenerated(g.document.item.id, label, key);
  };

  const create = async (key: string, label: string) => {
    if (busy || rights.loading) return;
    setBusy(key);
    setFailure(null);
    try {
      const r = await createDeliverable(stepCall, { libraryKey: key, def, docTypeKey, writeRefusal: rights.data ?? null, atomic: withBatch as unknown as Atomic<StepCall> });
      if (!r.ok) {
        setFailure({ key, message: r.message });
        return;
      }
      const detail = await call('documents.getTemplate', { templateId: r.templateId });
      const published = detail.versions.filter((v) => v.status === 'published').at(-1);
      const gaps = sheetGaps(def, ctx.project, published?.bindings ?? []);
      if (gaps.length > 0) setPending({ templateId: r.templateId, key, label, gaps });
      else await generate(r.templateId, key, label, detail);
    } catch (e) {
      setFailure({ key, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const generateAnyway = async (p: Pending) => {
    if (busy) return;
    setBusy(p.key);
    try {
      await generate(p.templateId, p.key, p.label, await call('documents.getTemplate', { templateId: p.templateId }));
    } catch (e) {
      setPending(null);
      setFailure({ key: p.key, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const fillSheet = (p: Pending) => {
    const section = sectionToOpen(p.gaps);
    onClose();
    ctx.showTab('sheet', section ? { anchor: sheetSectionAnchor(section) } : undefined);
  };

  // Livrable demandé dès l'ouverture (« Créer une note de cadrage »), une seule fois, une fois les droits lus.
  useEffect(() => {
    if (!start || started.current || rights.loading) return;
    const d = PROJECT_DELIVERABLES.find((x) => x.key === start);
    if (!d) return;
    started.current = true;
    void create(d.key, d.label);
  });

  if (pending) {
    return (
      <Modal
        title={`Avant de générer : ${pending.label}`}
        onClose={onClose}
        footer={
          <>
            <Button onClick={() => void generateAnyway(pending)} disabled={busy !== null}>
              {busy ? 'Génération…' : 'Générer quand même'}
            </Button>
            <Button variant="primary" onClick={() => fillSheet(pending)} disabled={busy !== null}>
              Remplir la fiche projet
            </Button>
          </>
        }
      >
        <div data-deliverable-gaps={pending.gaps.length}>
          <p>{MOTS.rubriquesVides(pending.gaps.length, pending.label)}</p>
          <ul className="small">
            {pending.gaps.map((g) => (
              <li key={g.key}>{g.label}</li>
            ))}
          </ul>
          <p className="small muted">{MOTS.rubriquesVidesSuite}</p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Créer un livrable" onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <p className="small">
        Le livrable est préparé à partir du modèle fourni (rangé dans « Modèles de documents »), relié par le nom aux données du projet, puis généré. Une section sans donnée de même nom est
        laissée « à rédiger » dans le document et une valeur absente y est signalée, jamais inventée ; le document s’ouvre ensuite dans Project OS pour que vous le complétiez et l’enregistriez
        comme nouvelle version.
        {typesWithTrait(def, 'deliverable')[0] && (
          <>
            {' '}
            Un élément « {typesWithTrait(def, 'deliverable')[0]!.label} » du même nom est aussi créé (ou retrouvé, s’il est encore ouvert) dans la rubrique «{' '}
            {typesWithTrait(def, 'deliverable')[0]!.pluralLabel} » et relié au document : passer le document à « terminé » le valide pour le jalon.
          </>
        )}
      </p>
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
        {PROJECT_DELIVERABLES.map((d, i) => (
          <li key={d.key} className="card" data-deliverable={d.key}>
            <p className="empty-title" id={`deliverable-${d.key}`}>
              {d.label}
            </p>
            <p className="small muted">{d.summary}</p>
            {/* NOV-01 : un seul bouton bleu, celui de la note de cadrage (le premier livrable d'un projet). */}
            <Button variant={i === 0 ? 'primary' : undefined} disabled={busy !== null || rights.loading} onClick={() => void create(d.key, d.label)} aria-label={`Créer ce livrable : ${d.label}`}>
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

/** Compte rendu de la génération, mêmes mots que la fenêtre « Générer un document » (sections « à rédiger » à part). */
export function generatedSentence(g: DocumentsResults['documents.generate']): string {
  const toWrite = g.report.missing.filter(isRedactionMissing).length;
  const absent = g.report.missing.length - toWrite;
  return `${g.document.item.ref} : version ${g.version.version} générée${absent ? ` — ${MOTS.valeursAbsentes(absent)}` : ''}${toWrite ? ` — ${MOTS.sectionsARediger(toWrite)}` : ''}${g.report.notices?.length ? ` — ${g.report.notices.join(' ')}` : ''}`;
}
