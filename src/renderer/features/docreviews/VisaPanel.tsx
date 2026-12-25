/**
 * Encart « Visas » de la fiche d'un document (BAO-21, étape 3) : lectures et gestes. Une lecture
 * en échec est dite. Chaque geste est celui de la personne de l'écran (un clic, un formulaire) : rien n'est posé, clos ni validé d'office,
 * et rien n'est rechargé ni changé dans la fiche de l'élément (un visa ne touche pas le document). Tranche j2b (D-291, Q23) : le
 * nombre de sections « à rédiger » est lu pour la version courante et pour chaque version qui a un circuit ; il informe, le visa
 * reste possible ; une lecture impossible n'en dit rien.
 */
import { useState } from 'react';
import type { DocReviewList } from '../../../core/contracts/api/docReviews';
import type { DocumentVersion } from '../../../core/contracts/api/documents';
import type { ProjectRoleView } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { readSectionsToWrite } from '../projects/ExpectedDocuments';
import type { ItemFieldMarksContext } from '../types';
import { VisaPanelView, VisasUnread } from './VisaPanelView';
import { dayOfInstant } from '../../../core/domain/obligations';
import { checkOpenDraft, checkVisaDraft, localToday, openCircuit, openParams, visaParams, type FieldIssue, type VersionChoice, type VisaMode } from './visa-model';
import './docreviews.css';

export interface VisaPanelLoaded {
  list: DocReviewList;
  versions: VersionChoice[];
  currentVersion: number | null;
  /** Fichiers des versions (j2b) : de quoi lire le nombre de sections, dans une requête à part. */
  files: Pick<DocumentVersion, 'id' | 'version' | 'fileName' | 'intact'>[];
}

/** Lecture de l'encart : circuits et versions. Le nombre de sections n'y est pas lu (relance 1 de j2b). */
export async function loadVisaPanel(documentId: string): Promise<VisaPanelLoaded> {
  const list = await call('docReview.list', { documentId });
  const detail = await call('documents.get', { documentId });
  return {
    list,
    versions: detail.versions.map((v) => ({ id: v.id, version: v.version })),
    currentVersion: detail.currentVersion,
    files: detail.versions.map((v) => ({ id: v.id, version: v.version, fileName: v.fileName, intact: v.intact })),
  };
}

/**
 * Sections « à rédiger » par numéro de version (j2b, relance 1 : requête à part, après l'encart) : version courante et versions qui
 * ont un circuit. Une version non lue, altérée ou qui n'est pas un DOCX est absente : rien n'est dit.
 */
export async function loadVisaSections(projectId: string, documentId: string, loaded: VisaPanelLoaded | undefined): Promise<Map<number, number>> {
  const sections = new Map<number, number>();
  if (!loaded) return sections;
  for (const n of new Set([loaded.currentVersion, ...loaded.list.circuits.map((c) => c.version)])) {
    if (n === null) continue;
    const count = await readSectionsToWrite(projectId, documentId, loaded.files.find((v) => v.version === n));
    if (count !== null) sections.set(n, count);
  }
  return sections;
}

/**
 * Rôles du projet (mandat D-288, s24a : nature de l'avis), lus à part de l'encart. En panne :
 * `null`, et l'encart ne dit aucun rôle ; cette panne ne cache jamais les visas (requête distincte de celle de l'encart).
 */
export async function loadVisaRoles(projectId: string): Promise<ProjectRoleView[] | null> {
  return (await call('phases.overview', { projectId })).roles ?? null;
}

const DONE: Readonly<Record<string, string>> = {
  open: 'Circuit de visa ouvert.',
  inscribe: 'Le visa reçu est inscrit.',
  give: 'Votre visa est donné.',
  change: 'Le visa est changé ; l’ancien visa et la cause sont gardés dans l’historique.',
  close: 'Circuit de visa clos. Le document n’a pas changé d’état.',
  renew: 'Circuit de visa ouvert sur la nouvelle version, avec les mêmes relecteurs.',
  withdraw: 'Circuit de visa retiré. Le document n’a pas changé d’état.',
};

export function VisaPanel({ ctx }: { ctx: ItemFieldMarksContext }) {
  const documentId = ctx.item.id;
  const concerns = (notices: readonly { entityKind: string }[]) => notices.some((n) => n.entityKind === 'document_review' || n.entityKind === 'document');
  // Projet clos ou rouvert, document supprimé ou restauré pendant que la fiche est ouverte : les gestes offerts changent.
  const query = useQuery(() => loadVisaPanel(documentId), [ctx.projectId, documentId, ctx.sheet?.writable, ctx.item.deletedAt], concerns);
  const sectionsKey = query.data ? `${query.data.files.map((v) => `${v.id}${v.intact ? '' : '!'}`).join('.')}|${query.data.currentVersion}|${query.data.list.circuits.map((c) => c.version).join('.')}` : '';
  const sections = useQuery(() => loadVisaSections(ctx.projectId, documentId, query.data), [ctx.projectId, documentId, sectionsKey], concerns);
  // Une attribution de rôle (notice du projet) relit les rôles ; l'encart lui-même n'est pas relu.
  const roles = useQuery(() => loadVisaRoles(ctx.projectId), [ctx.projectId], (n) => n.some((x) => x.projectId === ctx.projectId && x.entityKind === 'project'));
  const [mode, setMode] = useState<VisaMode>({ kind: 'idle' });
  const [fieldError, setFieldError] = useState<FieldIssue | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (query.error) return <VisasUnread />;
  const data = query.data;
  if (!data) return null;

  const run = async (done: string, fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
      setMode({ kind: 'idle' });
      setFieldError(null);
      setNotice(DONE[done] ?? null);
      query.reload();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (mode.kind === 'open') {
      const issue = checkOpenDraft(mode.draft);
      setFieldError(issue);
      if (issue) return;
      void run('open', () => call('docReview.open', openParams(documentId, mode.draft, data.versions)));
    } else if (mode.kind === 'visa') {
      const circuit = openCircuit(data.list);
      // Mandat D-288, j4b : « Date du visa reçu » contrôlée avant l'appel (même phrase que le noyau) ; refus dit, formulaire ouvert.
      const today = localToday();
      const issue = checkVisaDraft(mode.action, mode.draft, { today, openedOn: circuit ? dayOfInstant(circuit.openedAt) : null });
      setFieldError(issue);
      if (issue) return;
      // Le rôle au moment du visa (D-298) est calculé par le service au poste d'origine (relance 1, R1) : rien à envoyer.
      const extra = { today };
      if (mode.action === 'inscribe') void run('inscribe', () => call('docReview.inscribeVisa', visaParams('inscribe', mode.reviewerId, mode.draft, extra)));
      else if (mode.action === 'give') void run('give', () => call('docReview.giveVisa', visaParams('give', mode.reviewerId, mode.draft)));
      else if (mode.action === 'changeOwn') void run('change', () => call('docReview.changeVisa', visaParams('changeOwn', mode.reviewerId, mode.draft)));
      else void run('change', () => call('docReview.changeVisa', visaParams('change', mode.reviewerId, mode.draft, extra)));
    } else if (mode.kind === 'end') {
      const circuitId = mode.circuitId;
      if (mode.end === 'renew') {
        const target = data.versions.find((v) => v.version === data.currentVersion);
        if (target) void run('renew', () => call('docReview.renew', { circuitId, versionId: target.id, version: target.version }));
      } else void run(mode.end, () => (mode.end === 'close' ? call('docReview.close', { circuitId }) : call('docReview.withdraw', { circuitId })));
    }
  };

  return (
    <VisaPanelView
      list={data.list}
      versions={data.versions}
      currentVersion={data.currentVersion}
      sections={sections.data ?? null}
      roles={roles.data ?? null}
      mode={mode}
      busy={busy}
      error={error}
      fieldError={fieldError}
      notice={notice}
      onMode={(next, issue = null) => {
        setMode(next);
        setFieldError(issue);
        setError(null);
        if (next.kind !== 'idle') setNotice(null);
      }}
      onSubmit={submit}
    />
  );
}
