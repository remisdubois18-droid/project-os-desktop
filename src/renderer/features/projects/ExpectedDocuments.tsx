/**
 * « Documents à fournir » d'une étape, ou de la fin du projet (SM-17, UC-20, UC-22, §17 ; D-139 Q-FOURNI, ARB-R-05). Calculé à la lecture
 * depuis la méthode du projet et les éléments que le compte lit : rien n'est stocké, rien n'est créé d'office ; « Créer ce document »
 * crée l'élément qui le porte. Un document est « fourni » quand un élément qui le porte est dans un état de catégorie « fait » :
 * « Abandonné », « Annulé », la coche du tableau et l'archivage d'une carte ne comptent jamais (ARB-I-09). Quand la méthode exige
 * davantage (mandat D-288, L2.4 : pièce, version identifiée, visas nominatifs), la ligne dit ce qui manque et où le fournir, par la
 * même règle que le passage (`carrierEvidence`), sur les faits que le compte lit. Tranche j2b (D-291, Q23) : pour un tel document, la
 * ligne dit aussi combien de sections restent « à rédiger » dans la version qui fait preuve (sinon la version courante) ; ce nombre
 * informe, il ne bloque rien ; une version illisible (refus, panne, fichier qui n'est pas un DOCX) n'en dit rien.
 */
import { useState } from 'react';
import type { DocumentDetail, DocumentVersion } from '../../../core/contracts/api/documents';
import type { Deliverable } from '../../../core/contracts/method-v2';
import { sectionsToWriteOf, sectionsToWriteText } from '../../../core/documents/sources';
import { interpretMethod } from '../../../core/domain/method-reader';
import type { Item } from '../../../core/contracts/entities';
import type { ExpectedObligationView } from '../../../core/contracts/entities';
import type { MethodModel } from '../../../core/domain/method-reader';
import {
  becameRequiredText,
  deliverableObligationsFromViews,
  deliverableStatuses,
  EVIDENCE_LABELS,
  evidenceFactsOf,
  evidenceOf,
  evidenceRoleOf,
  needsDocumentFacts,
  needsVisaFacts,
  RESERVES_EXCLUDED_LABEL,
  VISA_TARGET_LABELS,
  type DeliverableStatus,
  type DocumentEvidenceFacts,
  type EvidenceGapKind,
  type EvidenceSources,
} from '../../../core/domain/obligations';
import { projectWritable } from '../../../core/domain/project-writable';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';

const OBLIGATION_LABELS = { required: 'Obligatoire', optional: 'Facultatif' } as const;

/**
 * Documents attendus à montrer pour une étape. Avec la vue du noyau (`phases.overview.expected`, SM-26) : l'obligation EFFECTIVE, celle que lit le passage
 * d'étape (règles de la méthode, éléments tranchés au changement de version). Sans elle (réponse d'une version plus ancienne) : la méthode seule.
 */
export function expectedDocumentRows(model: MethodModel, items: readonly Item[], views: readonly ExpectedObligationView[] | undefined, phaseKey: string | null, sources?: EvidenceSources): DeliverableStatus[] {
  const statuses = deliverableStatuses(model, items, undefined, views ? deliverableObligationsFromViews(model, views) : undefined, sources);
  return statuses.filter((s) => s.obligation.deliverable.phase === phaseKey);
}

/**
 * Où fournir ce qui manque (mandat D-288, L2.4-h) : une phrase par sorte de manque, dans l'ordre du geste. La fiche du document porte
 * ses versions et l'encart « Visas » ; les rôles se nomment dans « Rôles du projet » de cet onglet.
 */
const WHERE: Record<EvidenceGapKind, string> = {
  unreadable: 'demandez à une personne qui lit ce document de vérifier la pièce',
  file: 'déposez le fichier dans la fiche du document',
  state: 'passez le document à un état « fait » depuis sa fiche',
  validation: 'repassez le document à un état « fait » après le dépôt du fichier',
  review: 'examinez la dernière version puis validez-la depuis la fiche du document',
  role: 'nommez la personne dans « Rôles du projet »',
  visa: 'ouvrez un circuit de visa sur cette version dans la fiche du document (encart « Visas »)',
  reserves: 'faites changer le visa en « Favorable » dans l’encart « Visas » de la fiche du document (l’ancien visa reste dans l’historique)',
  // Mandat D-288, j4b (D-297) : visa d'une autre personne que le titulaire, refusé par la règle de délégation.
  delegation: 'vérifiez l’absence du titulaire et ses délégataires prévus dans « Rôles du projet », ou demandez le visa du titulaire',
};
export function whereToProvide(kinds: readonly EvidenceGapKind[]): string {
  return [...new Set(kinds)].map((k) => WHERE[k]).join(' ; ');
}

/** Niveau de preuve exigé, en toutes lettres (« Visas nominatifs (Sponsor) sur la version courante »). */
export function evidenceWords(s: DeliverableStatus, roleLabel: (key: string) => string): string {
  const e = evidenceOf(s.obligation.deliverable);
  if (e.level !== 'visa') return EVIDENCE_LABELS[e.level];
  const reserves = e.reserves === 'excluded' ? ` — ${RESERVES_EXCLUDED_LABEL}` : '';
  return `${EVIDENCE_LABELS.visa} (${e.visaRoles.map(roleLabel).join(', ')}) ${VISA_TARGET_LABELS[e.visaOf]}${reserves}`;
}

/**
 * Sections « à rédiger » d'une version (tranche j2b, D-291 Q23) : lue par `documents.readNative` sous l'aperçu des droits
 * (`callIfAllowed` : aucun appel refusé ni refus inscrit), pour une version `.docx` intacte seulement. Refus, panne, fichier altéré
 * ou qui n'est pas un DOCX : `null`, rien n'est dit (jamais 0). Lue aussi par l'encart « Visas ».
 */
export async function readSectionsToWrite(projectId: string, documentId: string, version: Pick<DocumentVersion, 'id' | 'fileName' | 'intact'> | undefined): Promise<number | null> {
  if (!version || !version.intact || !version.fileName.toLowerCase().endsWith('.docx')) return null;
  try {
    return sectionsToWriteOf(await callIfAllowed('documents.readNative', { documentId, versionId: version.id }, projectId));
  } catch {
    return null;
  }
}

/** Nombre de sections « à rédiger » d'un porteur : version courante, et versions lues (absente : rien à dire). */
export interface CarrierSections {
  current: number | null;
  counts: Map<number, number>;
}

/**
 * Lecture du nombre de sections pour les porteurs dont la fiche a été lue (j2b, relance 1 : requête à part de « Documents à
 * fournir ») : la version courante (montrée tant que la preuve n'est pas faite) et la version validée seulement si elle peut faire
 * preuve (niveau « version », ou visas de la version validée). Une lecture refusée ou impossible ne dit rien.
 */
export async function readCarrierSections(
  projectId: string,
  wanted: readonly Pick<Deliverable, 'id' | 'evidence'>[],
  carriers: readonly Pick<Item, 'id' | 'methodElement'>[],
  details: ReadonlyMap<string, Pick<DocumentDetail, 'currentVersion' | 'lastValidatedVersion' | 'versions'>>,
): Promise<Map<string, CarrierSections>> {
  const out = new Map<string, CarrierSections>();
  for (const i of carriers) {
    const detail = details.get(i.id);
    if (!detail) continue;
    const byValidated = wanted.some((d) => d.id === i.methodElement && (evidenceOf(d).level === 'version' || (evidenceOf(d).level === 'visa' && evidenceOf(d).visaOf === 'validated')));
    const counts = new Map<number, number>();
    for (const n of new Set([detail.currentVersion, byValidated ? detail.lastValidatedVersion : null])) {
      if (n === null) continue;
      const count = await readSectionsToWrite(projectId, i.id, detail.versions.find((v) => v.version === n));
      if (count !== null) counts.set(n, count);
    }
    out.set(i.id, { current: detail.currentVersion, counts });
  }
  return out;
}

/** Fiche d'un porteur gardée par la lecture des faits (versions : nombre de sections « à rédiger », j2b ; version citée, v4-suites). */
type EvidenceDetail = Pick<DocumentDetail, 'currentVersion' | 'lastValidatedVersion' | 'versions'>;

/** Documents de l'étape qui exigent plus qu'une déclaration, et les éléments (non supprimés) qui les portent. */
function evidenceTargets(model: MethodModel, items: readonly Item[], phaseKey: string | null) {
  const wanted = model.deliverables.filter((d) => d.phase === phaseKey && needsDocumentFacts(d));
  const carriers = items.filter((i) => !i.deletedAt && wanted.some((d) => d.id === i.methodElement && d.typeKey === i.typeKey));
  return { wanted, carriers };
}

/**
 * Faits des pièces et des visas des porteurs d'une étape (mandat D-288, L2.4-h ; extrait pour la demande de décision, v4-suites D,
 * CH-12) : seulement pour un document qui exige plus qu'une déclaration ; `documents.get`, et `docReview.list` au niveau « visas »,
 * sous les droits du compte. Une pièce illisible (refus, panne, pas de fichier géré) n'a aucun fait : la preuve n'est pas faite.
 * `keep` (facultatif) reçoit la fiche lue de chaque porteur (`details`) et l'échec de sa lecture (`failures`), pour qu'une lecture
 * suivante n'appelle pas une seconde fois (ni un second refus).
 */
export async function readEvidenceFacts(
  model: MethodModel,
  items: readonly Item[],
  phaseKey: string | null,
  keep?: { details?: Map<string, EvidenceDetail>; failures?: Map<string, unknown> },
): Promise<Map<string, DocumentEvidenceFacts>> {
  const { wanted, carriers } = evidenceTargets(model, items, phaseKey);
  const out = new Map<string, DocumentEvidenceFacts>();
  for (const i of carriers) {
    const visas = wanted.some((d) => d.id === i.methodElement && needsVisaFacts(d));
    try {
      const detail = await call('documents.get', { documentId: i.id });
      let circuits: Awaited<ReturnType<typeof readCircuits>> | undefined;
      if (visas) circuits = await readCircuits(i.id);
      out.set(i.id, evidenceFactsOf(detail, circuits));
      keep?.details?.set(i.id, detail);
    } catch (e) {
      // Pièce illisible pour ce compte (ou pas encore de fichier géré) : aucun fait, la preuve n'est pas faite.
      keep?.failures?.set(i.id, e);
    }
  }
  return out;
}

/** « Obligatoire » ou « Facultatif » selon l'obligation effective, jamais la valeur de la méthode seule. */
export const obligationWord = (required: boolean): string => OBLIGATION_LABELS[required ? 'required' : 'optional'];

/** Où ce document est contrôlé, en toutes lettres. */
function whereChecked(s: DeliverableStatus, pointLabel: (id: string) => string): string {
  const c = s.obligation.checkpoint;
  switch (c.kind) {
    case 'point':
      return `demandé pour « ${pointLabel(c.pointId!)} »`;
    case 'exit':
      return 'contrôlé à la sortie de l’étape';
    case 'closure':
      return 'contrôlé à la clôture du projet';
    case 'reminder':
      return 'cette étape n’a pas de point de validation : un rappel, rien n’empêche le passage';
  }
}

export function ExpectedDocuments({ ctx, phaseKey }: { ctx: ProjectContext; phaseKey: string | null }) {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const model = interpretMethod(ctx.method.definition);
  // L'obligation effective vient du noyau : l'écran et le passage d'étape disent la même chose (D4 de SM-22).
  const overview = useQuery(() => call('phases.overview', { projectId: ctx.project.id }), [ctx.project.id, ctx.project.rev], (n) => n.some((x) => x.projectId === ctx.project.id));
  const views = overview.data?.expected?.documents;
  // Preuve exigée au jalon (mandat D-288, L2.4-h) : faits lus par l'API sous les droits du compte (fiche du document, circuits de
  // visa), seulement pour un document qui exige plus qu'une déclaration ; une pièce que le compte ne lit pas reste « non vérifiable ».
  const { wanted, carriers } = evidenceTargets(model, ctx.items, phaseKey);
  const factsKey = carriers.map((i) => `${i.id}:${i.rev}`).join(',');
  const facts = useQuery(
    async () => {
      // Tranche j2b : versions de chaque porteur, gardées pour la lecture du nombre de sections (requête à part, plus bas).
      const details = new Map<string, EvidenceDetail>();
      const documents = await readEvidenceFacts(model, ctx.items, phaseKey, { details });
      return { documents, details };
    },
    [factsKey, ctx.project.rev],
    (n) => n.some((x) => x.projectId === ctx.project.id),
  );
  // Tranche j2b, relance 1 : le nombre de sections « à rédiger » se lit dans une requête à part, après les faits de la preuve ;
  // l'état de la preuve s'affiche sans l'attendre, et un échec de cette lecture ne dit rien.
  const details = wanted.length > 0 ? facts.data?.details : undefined;
  const versionsKey = details ? [...details].map(([id, d]) => `${id}:${d.versions.map((v) => `${v.id}${v.intact ? '' : '!'}`).join('.')}:${d.currentVersion}:${d.lastValidatedVersion}`).join(',') : '';
  const sectionCounts = useQuery(
    () => (details ? readCarrierSections(ctx.project.id, wanted, carriers, details) : Promise.resolve(new Map<string, CarrierSections>())),
    [versionsKey, ctx.project.rev],
    (n) => n.some((x) => x.projectId === ctx.project.id),
  );
  const roles = overview.data?.roles ?? [];
  const sources: EvidenceSources | undefined = wanted.length > 0 && facts.data
    ? {
        documents: facts.data.documents,
        // Aide unique (j4b) : même rôle qu'au noyau, absences datées du titulaire comprises.
        role: (key) => evidenceRoleOf(key, roles, roleLabel),
      }
    : undefined;
  const checking = wanted.length > 0 && !facts.data;
  const rows = overview.loading && !overview.data ? [] : expectedDocumentRows(model, ctx.items, views, phaseKey, sources);
  if (rows.length === 0) return null;
  const pointLabel = (id: string) => model.phases.flatMap((p) => p.points).find((p) => p.id === id)?.label ?? 'point de validation';
  function roleLabel(key: string): string {
    return (ctx.method.definition.projectRoles ?? []).find((r) => r.key === key)?.label ?? key;
  }
  const itemOf = (id: string) => ctx.items.find((i) => i.id === id);
  /** Sections « à rédiger » de la version qui fait preuve, sinon de la version courante (j2b) ; rien si le nombre n'est pas lu. */
  const sectionsLine = (s: DeliverableStatus, carrierId: string | undefined): string | null => {
    const id = s.evidence.proof?.itemId ?? carrierId;
    const read = id ? sectionCounts.data?.get(id) : undefined;
    if (!read) return null;
    const version = s.evidence.proof?.version ?? read.current;
    return version === null ? null : sectionsToWriteText(read.counts.get(version), version);
  };
  const writable = projectWritable(ctx.project);

  const create = async (s: DeliverableStatus) => {
    const d = s.obligation.deliverable;
    setBusy(d.id);
    setError(null);
    try {
      const item = await call('items.create', { projectId: ctx.project.id, typeKey: d.typeKey, title: d.label, methodElement: d.id });
      toast.success(`Document « ${d.label} » créé`);
      ctx.openItem(item.id);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-label={phaseKey === null ? 'Documents à fournir à la fin du projet' : 'Documents à fournir'} data-expected-documents>
      <h3>{phaseKey === null ? 'Documents à fournir à la fin du projet' : 'Documents à fournir'}</h3>
      <ErrorBanner error={error} />
      <ul className="cockpit-list">
        {rows.map((s) => {
          const d = s.obligation.deliverable;
          // Un porteur « Abandonné » ou « Annulé » ne fournira jamais le document : il n'est pas montré comme en cours, et le document peut être recréé.
          const carrier = itemOf(s.providedIds[0] ?? s.openCarrierIds[0] ?? '');
          const level = s.evidence.level;
          const gaps = s.evidence.gaps;
          const sections = level !== 'state' ? sectionsLine(s, carrier?.id) : null;
          return (
            <li key={d.id} className="cockpit-entry" data-expected-document={s.provided ? 'provided' : 'missing'} data-evidence-level={level}>
              <span>
                <strong>{d.label}</strong>{' '}
                <Badge tone={s.obligation.required ? 'warning' : 'neutral'}>{obligationWord(s.obligation.required)}</Badge>
                {s.obligation.rule?.since && becameRequiredText({ required: s.obligation.required, becameRequiredOn: s.obligation.rule.since }, 'devenu') ? (
                  <span className="small muted"> — {becameRequiredText({ required: s.obligation.required, becameRequiredOn: s.obligation.rule.since }, 'devenu')}</span>
                ) : null}
                {s.obligation.categoryLabel ? <span className="small muted"> — {s.obligation.categoryLabel}</span> : null}
                <span className="small muted"> — {whereChecked(s, pointLabel)}</span>
                {level !== 'state' ? <span className="small muted" data-evidence-required> — preuve exigée : {evidenceWords(s, roleLabel)}</span> : null}
              </span>{' '}
              {s.provided ? (
                <span className="small">
                  Fourni
                  {s.evidence.proof?.version != null ? ` (version ${s.evidence.proof.version})` : ''}
                  {s.evidence.notes?.length ? <span data-evidence-notes> — {s.evidence.notes.map((n) => n.text).join(' ; ')}</span> : null}
                  {carrier ? (
                    <>
                      {' '}
                      :{' '}
                      <button type="button" className="link-button" onClick={() => ctx.openItem(carrier.id)}>
                        {carrier.ref} {carrier.title}
                      </button>
                    </>
                  ) : null}
                </span>
              ) : carrier && level !== 'state' ? (
                <span className="small" data-evidence-gaps>
                  {checking ? (
                    'À fournir : vérification de la pièce en cours…'
                  ) : (
                    <>
                      À fournir : {gaps.map((g) => g.text).join(' ; ') || 'preuve non faite'}. Où : {whereToProvide(gaps.map((g) => g.kind))} —{' '}
                    </>
                  )}
                  <button type="button" className="link-button" onClick={() => ctx.openItem(carrier.id)}>
                    {carrier.ref} {carrier.title}
                  </button>
                </span>
              ) : carrier ? (
                <span className="small">
                  À fournir : un élément existe, pas encore réussi —{' '}
                  <button type="button" className="link-button" onClick={() => ctx.openItem(carrier.id)}>
                    {carrier.ref} {carrier.title}
                  </button>
                </span>
              ) : (
                <>
                  <span className="small">À fournir </span>
                  {writable && (
                    <Button size="sm" disabled={busy === d.id} onClick={() => void create(s)}>
                      Créer ce document
                    </Button>
                  )}
                </>
              )}
              {sections ? (
                <span className="small muted" data-sections-to-write>
                  {' '}
                  — {sections} (pour information : le jalon n’en dépend pas)
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Circuits de visa d'un document, lus sous les droits du compte ; refus : aucun circuit lu (la preuve des visas n'est pas faite). */
async function readCircuits(documentId: string) {
  try {
    return (await call('docReview.list', { documentId })).circuits;
  } catch {
    return undefined;
  }
}
