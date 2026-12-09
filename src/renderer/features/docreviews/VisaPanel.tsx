/**
 * Encart « Visas » de la fiche d'un document (BAO-21, étape 3) : lectures et gestes. Lectures par l'aperçu des droits
 * (`callIfAllowed`) : un compte qui ne lit pas les visas voit « Visas non lus par votre compte », sans appel refusé ni refus
 * inscrit. Chaque geste est celui de la personne de l'écran (un clic, un formulaire) : rien n'est posé, clos ni validé d'office,
 * et rien n'est rechargé ni changé dans la fiche de l'élément (un visa ne touche pas le document). Tranche j2b (D-291, Q23) : le
 * nombre de sections « à rédiger » est lu pour la version courante et pour chaque version qui a un circuit ; il informe, le visa
 * reste possible ; une lecture refusée ou impossible n'en dit rien.
 */
import { useState } from 'react';
import type { DocReviewList } from '../../../core/contracts/api/docReviews';
import type { DocumentVersion } from '../../../core/contracts/api/documents';
import type { ProjectRoleView } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePeople } from '../../components/people-context';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { readSectionsToWrite } from '../projects/ExpectedDocuments';
import type { ItemFieldMarksContext } from '../types';
import { VisaPanelView } from './VisaPanelView';
import { dayOfInstant } from '../../../core/domain/obligations';
import { checkOpenDraft, checkVisaDraft, localToday, openCircuit, openParams, standingDay, standingParam, visaParams, type FieldIssue, type VersionChoice, type VisaMode } from './visa-model';
import './docreviews.css';

export interface VisaPanelLoaded {
  list: DocReviewList | null;
  versions: VersionChoice[] | null;
  currentVersion: number | null;
  canWrite: boolean;
  /** Fichiers des versions (j2b) : de quoi lire le nombre de sections, dans une requête à part. `null` : versions non lues. */
  files: Pick<DocumentVersion, 'id' | 'version' | 'fileName' | 'intact'>[] | null;
}

/** Lecture de l'encart : circuits, versions, droit d'écrire. Le nombre de sections n'y est pas lu (relance 1 de j2b). */
export async function loadVisaPanel(projectId: string, documentId: string): Promise<VisaPanelLoaded> {
  const list = await callIfAllowed('docReview.list', { documentId }, projectId);
  if (list === null) return { list: null, versions: null, currentVersion: null, canWrite: false, files: null };
  const detail = await callIfAllowed('documents.get', { documentId }, projectId);
  // Écriture des documents : « oui » ou « sous condition » (rôle borné à un type) ; le noyau décide de chaque geste.
  const write = await permissionFor('docReview.open', projectId);
  return {
    list,
    versions: detail ? detail.versions.map((v) => ({ id: v.id, version: v.version })) : null,
    currentVersion: detail?.currentVersion ?? null,
    canWrite: write !== 'no',
    files: detail ? detail.versions.map((v) => ({ id: v.id, version: v.version, fileName: v.fileName, intact: v.intact })) : null,
  };
}

/**
 * Sections « à rédiger » par numéro de version (j2b, relance 1 : requête à part, après l'encart) : version courante et versions qui
 * ont un circuit. Une version non lue, refusée, altérée ou qui n'est pas un DOCX est absente : rien n'est dit.
 */
export async function loadVisaSections(projectId: string, documentId: string, loaded: VisaPanelLoaded | undefined): Promise<Map<number, number>> {
  const sections = new Map<number, number>();
  if (!loaded?.list || !loaded.files) return sections;
  for (const n of new Set([loaded.currentVersion, ...loaded.list.circuits.map((c) => c.version)])) {
    if (n === null) continue;
    const count = await readSectionsToWrite(projectId, documentId, loaded.files.find((v) => v.version === n));
    if (count !== null) sections.set(n, count);
  }
  return sections;
}

/**
 * Rôles du projet (mandat D-288, s24a : nature de l'avis), lus à part de l'encart par l'aperçu des droits : sans droit sur
 * `phases.overview`, aucun appel ni refus inscrit. Sans droit ou en panne : `null`, et l'encart reste celui d'avant ; une panne de
 * cette lecture ne cache jamais les visas (requête distincte de celle de l'encart).
 */
export async function loadVisaRoles(projectId: string): Promise<ProjectRoleView[] | null> {
  try {
    return (await callIfAllowed('phases.overview', { projectId }, projectId))?.roles ?? null;
  } catch {
    return null;
  }
}

const DONE: Readonly<Record<string, string>> = {
  open: 'Circuit de visa ouvert.',
  give: 'Votre visa est posé.',
  inscribe: 'Le visa reçu est inscrit.',
  change: 'Le visa est changé ; l’ancien visa et la cause sont gardés dans l’historique.',
  close: 'Circuit de visa clos. Le document n’a pas changé d’état.',
  withdraw: 'Circuit de visa retiré. Le document n’a pas changé d’état.',
};

export function VisaPanel({ ctx }: { ctx: ItemFieldMarksContext }) {
  const documentId = ctx.item.id;
  const people = usePeople();
  const concerns = (notices: readonly { entityKind: string }[]) => notices.some((n) => n.entityKind === 'document_review' || n.entityKind === 'document' || (n.entityKind.startsWith('access_') && n.entityKind !== 'access_denial'));
  const query = useQuery(() => loadVisaPanel(ctx.projectId, documentId), [ctx.projectId, documentId], concerns);
  const sectionsKey = query.data?.files ? `${query.data.files.map((v) => `${v.id}${v.intact ? '' : '!'}`).join('.')}|${query.data.currentVersion}|${(query.data.list?.circuits ?? []).map((c) => c.version).join('.')}` : '';
  const sections = useQuery(() => loadVisaSections(ctx.projectId, documentId, query.data), [ctx.projectId, documentId, sectionsKey], concerns);
  // Une attribution de rôle (notice du projet) ou un changement de droits relit les rôles ; l'encart lui-même n'est pas relu.
  const roles = useQuery(() => loadVisaRoles(ctx.projectId), [ctx.projectId], (n) => n.some((x) => (x.projectId === ctx.projectId && x.entityKind === 'project') || (x.entityKind.startsWith('access_') && x.entityKind !== 'access_denial')));
  const [mode, setMode] = useState<VisaMode>({ kind: 'idle' });
  const [fieldError, setFieldError] = useState<FieldIssue | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (query.error) return null;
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
      const issue = checkOpenDraft(mode.draft, data.list?.team ? people : null);
      setFieldError(issue);
      if (issue || !data.versions) return;
      void run('open', () => call('docReview.open', openParams(documentId, mode.draft, data.versions!)));
    } else if (mode.kind === 'visa') {
      const circuit = data.list ? openCircuit(data.list) : null;
      const reviewer = circuit?.reviewers.find((r) => r.id === mode.reviewerId);
      const inscribed = reviewer?.inscribed === true;
      // Mandat D-288, j4b : « Date du visa reçu » contrôlée avant l'appel (même phrase que le noyau) ; refus dit, formulaire ouvert.
      const today = localToday();
      const issue = checkVisaDraft(mode.action, mode.draft, inscribed, { today, openedOn: circuit ? dayOfInstant(circuit.openedAt) : null });
      setFieldError(issue);
      if (issue) return;
      // Rôles encore en lecture : le visa attend (sinon il serait gardé sans relevé, relecture j4b M3).
      if (roles.loading && roles.data === undefined) return;
      // Relevé du rôle au moment du visa (D-298), par la règle unique du noyau ; le service le contrôle au poste d'origine.
      const extra = { today, givenAs: reviewer ? standingParam(reviewer, roles.data ?? null, standingDay(mode.action, mode.draft, inscribed, today)) : undefined };
      if (mode.action === 'give') void run('give', () => call('docReview.giveVisa', visaParams('give', mode.reviewerId, mode.draft, false, extra)));
      else if (mode.action === 'inscribe') void run('inscribe', () => call('docReview.inscribeVisa', visaParams('inscribe', mode.reviewerId, mode.draft, true, extra)));
      else void run('change', () => call('docReview.changeVisa', visaParams('change', mode.reviewerId, mode.draft, inscribed, extra)));
    } else if (mode.kind === 'end') {
      const circuitId = mode.circuitId;
      void run(mode.end, () => (mode.end === 'close' ? call('docReview.close', { circuitId }) : call('docReview.withdraw', { circuitId })));
    }
  };

  return (
    <VisaPanelView
      list={data.list}
      versions={data.versions}
      currentVersion={data.currentVersion}
      sections={sections.data ?? null}
      roles={roles.data ?? null}
      canWrite={data.canWrite}
      people={people}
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
