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
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { usePeople } from '../../components/people-context';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { readSectionsToWrite } from '../projects/ExpectedDocuments';
import type { ItemFieldMarksContext } from '../types';
import { VisaPanelView } from './VisaPanelView';
import { checkOpenDraft, checkVisaDraft, openCircuit, openParams, visaParams, type FieldIssue, type VersionChoice, type VisaMode } from './visa-model';
import './docreviews.css';

interface Loaded {
  list: DocReviewList | null;
  versions: VersionChoice[] | null;
  currentVersion: number | null;
  canWrite: boolean;
  /** Sections « à rédiger » par numéro de version (j2b) ; une version absente : rien à dire. */
  sections: ReadonlyMap<number, number>;
}

async function load(projectId: string, documentId: string): Promise<Loaded> {
  const list = await callIfAllowed('docReview.list', { documentId }, projectId);
  if (list === null) return { list: null, versions: null, currentVersion: null, canWrite: false, sections: new Map() };
  const detail = await callIfAllowed('documents.get', { documentId }, projectId);
  // Écriture des documents : « oui » ou « sous condition » (rôle borné à un type) ; le noyau décide de chaque geste.
  const write = await permissionFor('docReview.open', projectId);
  const sections = new Map<number, number>();
  if (detail) {
    const wanted = new Set([detail.currentVersion, ...list.circuits.map((c) => c.version)]);
    for (const n of wanted) {
      if (n === null) continue;
      const count = await readSectionsToWrite(projectId, documentId, detail.versions.find((v) => v.version === n));
      if (count !== null) sections.set(n, count);
    }
  }
  return { list, versions: detail ? detail.versions.map((v) => ({ id: v.id, version: v.version })) : null, currentVersion: detail?.currentVersion ?? null, canWrite: write !== 'no', sections };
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
  const query = useQuery(
    () => load(ctx.projectId, documentId),
    [ctx.projectId, documentId],
    (notices) => notices.some((n) => n.entityKind === 'document_review' || n.entityKind === 'document' || (n.entityKind.startsWith('access_') && n.entityKind !== 'access_denial')),
  );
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
      const reviewer = (data.list ? openCircuit(data.list) : null)?.reviewers.find((r) => r.id === mode.reviewerId);
      const inscribed = reviewer?.inscribed === true;
      const issue = checkVisaDraft(mode.action, mode.draft, inscribed);
      setFieldError(issue);
      if (issue) return;
      if (mode.action === 'give') void run('give', () => call('docReview.giveVisa', visaParams('give', mode.reviewerId, mode.draft)));
      else if (mode.action === 'inscribe') void run('inscribe', () => call('docReview.inscribeVisa', visaParams('inscribe', mode.reviewerId, mode.draft)));
      else void run('change', () => call('docReview.changeVisa', visaParams('change', mode.reviewerId, mode.draft, inscribed)));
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
      sections={data.sections}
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
