/**
 * Documents attendus d'une étape, ou de la fin du projet, dans le Studio (SM-17, §7, §17, D-139 Q-FOURNI). Un document a un nom, une
 * obligation (« Obligatoire » : le passage est refusé tant qu'il n'est pas fourni ; « Facultatif » : jamais), une catégorie et, s'il y en
 * a, le point de validation qui le demande ; sans point, il est contrôlé à la sortie de l'étape (à la clôture pour la fin du projet).
 * Sans droit d'écrire, rien ne s'édite : tout reste écrit. Aucune clé ni aucun identifiant à l'écran.
 * Mandat D-288 (L2.4-a) : « Preuve exigée au jalon » — déclaration simple (par défaut, comportement d'avant), pièce obligatoire,
 * version identifiée ou visas nominatifs des rôles choisis, sur la version courante ou la version validée. Tranche j2b (D-291, Q14) :
 * au niveau « visas », l'auteur peut cocher « Un visa « Favorable avec réserves » ne suffit pas » (non coché : il suffit, comme avant).
 */
import { useState } from 'react';
import { linkedTemplate, templateChoices } from '../../../core/documents/template-serving';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { Deliverable, DeliverableEvidence, EvidenceLevel, VisaTarget } from '../../../core/contracts/method-v2';
import { EVIDENCE_LABELS, evidenceOf, RESERVES_EXCLUDED_LABEL, VISA_TARGET_LABELS, withDeliverableEvidence } from '../../../core/domain/obligations';
import {
  addCategory,
  addDeliverable,
  deliverablesAt,
  documentTypes,
  pointChoices,
  removeCategory,
  removeDeliverable,
  renameCategory,
  updateDeliverable,
  type DeliverablePatch,
} from '../../../core/studio/deliverable-editing';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button } from '../../components/ui';
import { useCan } from './ArchiveDialogs';

const OBLIGATION_LABELS = { required: 'Obligatoire', optional: 'Facultatif' } as const;
const EXIT_CHOICE = 'La sortie de l’étape';
const LEVELS: readonly EvidenceLevel[] = ['state', 'file', 'version', 'visa'];

/** Preuve exigée au jalon en toutes lettres (mandat D-288, L2.4-a) ; déclaration simple : rien à dire (comportement d'avant). */
export function evidenceText(def: MethodDefinition, d: Deliverable): string | null {
  const e = evidenceOf(d);
  if (e.level === 'state') return null;
  if (e.level !== 'visa') return EVIDENCE_LABELS[e.level];
  const label = (key: string) => (def.projectRoles ?? []).find((r) => r.key === key)?.label ?? 'rôle absent de la méthode';
  const reserves = e.reserves === 'excluded' ? ` — ${RESERVES_EXCLUDED_LABEL}` : '';
  return `${EVIDENCE_LABELS.visa} (${e.visaRoles.map(label).join(', ') || 'aucun rôle'}) ${VISA_TARGET_LABELS[e.visaOf]}${reserves}`;
}

export function StepDeliverables({ def, stepKey, canEdit, onChange }: { def: MethodDefinition; stepKey: string | null; canEdit: boolean; onChange: (def: MethodDefinition) => void }) {
  // Dernier refus ou dernière information de l'écran : il disparaît à l'action suivante.
  const [refusal, setRefusal] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState('');
  // Modèles de document de la méthode (module Documents) : le lien d'un modèle à un document attendu n'est jamais dans la définition.
  const templates = useQuery(() => call('documents.listTemplates', { methodKey: def.key }), [def.key]);
  const canLink = useCan('documents.setDeliverableTemplate');
  const documents = deliverablesAt(def, stepKey);
  const categories = def.deliverableCategories ?? [];
  const types = documentTypes(def);
  const choices = stepKey === null ? [] : pointChoices(def, stepKey);
  const categoryName = (d: Deliverable) => categories.find((c) => c.id === d.category)?.label;
  const pointName = (d: Deliverable) => choices.find((p) => p.id === d.point)?.label;
  const apply = (next: MethodDefinition) => {
    setRefusal(null);
    setNotice(null);
    onChange(next);
  };
  // Lecture seule et rien à dire : la liste des sortes d'élément attendues de l'étape (`StepPanel`) reste seule.
  if (!canEdit && documents.length === 0) return null;
  const link = (d: Deliverable, templateId: string) => {
    setRefusal(null);
    setNotice(null);
    call('documents.setDeliverableTemplate', { methodKey: def.key, deliverableId: d.id, templateId: templateId || null }).then(
      () => templates.reload(),
      (e: unknown) => setRefusal(`${toApiError(e).message} Un document ajouté à l’instant doit d’abord être enregistré dans le brouillon.`),
    );
  };
  const patch = (d: Deliverable, change: DeliverablePatch) => {
    const r = updateDeliverable(def, d.id, change);
    if ('refused' in r) setRefusal(r.refused);
    else apply(r.def);
  };
  const roles = def.projectRoles ?? [];
  const setEvidence = (d: Deliverable, evidence: DeliverableEvidence | null) => {
    const r = withDeliverableEvidence(def, d.id, evidence);
    if ('refused' in r) setRefusal(r.refused);
    else apply(r.def);
  };

  return (
    <div className="studio-step-deliverables" data-step-deliverables>
      {stepKey === null && <h3>Documents à fournir à la fin du projet</h3>}
      {refusal && (
        <p role="alert" className="banner banner-warning">
          {refusal}
        </p>
      )}
      {notice && (
        <p role="status" className="banner banner-info">
          {notice}
        </p>
      )}
      {documents.length === 0 && <p className="muted small">{stepKey === null ? 'Aucun document attendu à la fin du projet.' : 'Aucun document nommé : ajoutez-en un ci-dessous.'}</p>}
      {documents.map((d, j) => {
        if (!canEdit) {
          return (
            <p key={d.id} className="small" data-document={j + 1}>
              <strong>{d.label}</strong> — {OBLIGATION_LABELS[d.obligation]}
              {categoryName(d) ? ` — ${categoryName(d)}` : ''}
              {pointName(d) ? ` — demandé pour « ${pointName(d)} »` : ''}
              {evidenceText(def, d) ? ` — preuve exigée : ${evidenceText(def, d)}` : ''}
              {linkedTemplate(templates.data ?? [], d.id) ? ` — modèle « ${linkedTemplate(templates.data ?? [], d.id)!.name} »` : ''}
            </p>
          );
        }
        return (
          <fieldset key={d.id} className="studio-card studio-document" data-document={j + 1}>
            <legend>
              {d.label || `Document ${j + 1}`} — {OBLIGATION_LABELS[d.obligation]}
            </legend>
            <div className="studio-grid">
              <label className="studio-inline-label">
                Nom{' '}
                <input aria-label={`Nom du document « ${d.label} »`} value={d.label} maxLength={120} onChange={(e) => patch(d, { label: e.target.value })} />
              </label>
              <label className="studio-inline-label">
                Obligation{' '}
                <select aria-label={`Obligation du document « ${d.label} »`} value={d.obligation} onChange={(e) => patch(d, { obligation: e.target.value as Deliverable['obligation'] })}>
                  <option value="optional">{OBLIGATION_LABELS.optional}</option>
                  <option value="required">{OBLIGATION_LABELS.required}</option>
                </select>
              </label>
              <label className="studio-inline-label">
                Catégorie{' '}
                <select aria-label={`Catégorie du document « ${d.label} »`} value={d.category ?? ''} onChange={(e) => patch(d, { category: e.target.value || null })}>
                  <option value="">Aucune</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              {stepKey !== null && (
                <label className="studio-inline-label">
                  Demandé pour{' '}
                  <select aria-label={`Point de validation qui demande le document « ${d.label} »`} value={d.point ?? ''} onChange={(e) => patch(d, { point: e.target.value || null })}>
                    <option value="">{EXIT_CHOICE}</option>
                    {choices.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {types.length > 1 && (
                <label className="studio-inline-label">
                  Type d’élément{' '}
                  <select aria-label={`Type d’élément du document « ${d.label} »`} value={d.typeKey} onChange={(e) => patch(d, { typeKey: e.target.value })}>
                    {def.objectTypes.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {canLink && (
                <label className="studio-inline-label">
                  Modèle de document{' '}
                  <select aria-label={`Modèle de document du document « ${d.label} »`} value={linkedTemplate(templates.data ?? [], d.id)?.id ?? ''} onChange={(e) => link(d, e.target.value)}>
                    <option value="">Aucun</option>
                    {templateChoices(templates.data ?? [], { methodKey: def.key, typeKey: d.typeKey }).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="studio-inline-label">
                Preuve exigée au jalon{' '}
                <select
                  aria-label={`Preuve exigée au jalon pour le document « ${d.label} »`}
                  value={evidenceOf(d).level}
                  onChange={(e) => {
                    const level = e.target.value as EvidenceLevel;
                    const current = evidenceOf(d);
                    setEvidence(d, level === 'visa' ? { level, visaRoles: [...current.visaRoles], visaOf: current.visaOf, reserves: current.reserves } : { level });
                  }}
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {EVIDENCE_LABELS[l]}
                    </option>
                  ))}
                </select>
              </label>
              {evidenceOf(d).level === 'visa' && (
                <fieldset className="studio-inline-label" data-visa-roles>
                  <legend>Visas attendus</legend>
                  {roles.length === 0 && <span className="small muted">Aucun rôle de projet dans la méthode : ajoutez-en un dans « Rôles du projet ».</span>}
                  {roles.map((r) => {
                    const e = evidenceOf(d);
                    const checked = e.visaRoles.includes(r.key);
                    return (
                      <label key={r.key} className="small">
                        <input
                          type="checkbox"
                          aria-label={`Visa du rôle « ${r.label} » pour le document « ${d.label} »`}
                          checked={checked}
                          onChange={() => setEvidence(d, { level: 'visa', visaRoles: checked ? e.visaRoles.filter((k) => k !== r.key) : [...e.visaRoles, r.key], visaOf: e.visaOf, reserves: e.reserves })}
                        />{' '}
                        {r.label}
                      </label>
                    );
                  })}
                  {/* Rôle cité mais retiré de la méthode : montré, jamais effacé en silence (la validation le signale). */}
                  {evidenceOf(d)
                    .visaRoles.filter((k) => !roles.some((r) => r.key === k))
                    .map((k) => (
                      <span key={k} className="small muted">
                        Rôle absent de la méthode{' '}
                      </span>
                    ))}
                  <label className="small">
                    Version visée{' '}
                    <select
                      aria-label={`Version visée pour le document « ${d.label} »`}
                      value={evidenceOf(d).visaOf}
                      onChange={(ev) => setEvidence(d, { level: 'visa', visaRoles: [...evidenceOf(d).visaRoles], visaOf: ev.target.value as VisaTarget, reserves: evidenceOf(d).reserves })}
                    >
                      <option value="current">La version courante</option>
                      <option value="validated">La version validée</option>
                    </select>
                  </label>
                  {/* Tranche j2b (D-291, Q14) : non cochée par défaut, un visa avec réserves suffit, comme avant. */}
                  <label className="small" data-visa-reserves>
                    <input
                      type="checkbox"
                      aria-label={`${RESERVES_EXCLUDED_LABEL} pour le document « ${d.label} »`}
                      checked={evidenceOf(d).reserves === 'excluded'}
                      onChange={(ev) => setEvidence(d, { level: 'visa', visaRoles: [...evidenceOf(d).visaRoles], visaOf: evidenceOf(d).visaOf, ...(ev.target.checked ? { reserves: 'excluded' as const } : {}) })}
                    />{' '}
                    {RESERVES_EXCLUDED_LABEL}
                  </label>
                </fieldset>
              )}
              <label className="studio-inline-label">
                Description{' '}
                <textarea aria-label={`Description du document « ${d.label} »`} rows={2} maxLength={2000} value={d.description ?? ''} onChange={(e) => patch(d, { description: e.target.value || null })} />
              </label>
            </div>
            <div className="studio-card-actions" role="group" aria-label={`Actions du document « ${d.label} »`}>
              <Button
                size="sm"
                aria-label={`Retirer le document « ${d.label} »`}
                onClick={() => {
                  const r = removeDeliverable(def, d.id);
                  if ('refused' in r) setRefusal(r.refused);
                  else apply(r.def);
                }}
              >
                Retirer
              </Button>
            </div>
          </fieldset>
        );
      })}
      {canEdit && (
        <>
          <p>
            <Button
              size="sm"
              onClick={() => {
                const r = addDeliverable(def, stepKey);
                if ('refused' in r) setRefusal(r.refused);
                else apply(r.def);
              }}
            >
              Ajouter un document
            </Button>
          </p>
          <details className="studio-categories">
            <summary>Catégories de documents</summary>
            {categories.length === 0 && <p className="muted small">Aucune catégorie.</p>}
            {categories.map((c) => (
              <p key={c.id} className="studio-inline-label">
                <input aria-label={`Nom de la catégorie « ${c.label} »`} value={c.label} maxLength={120} onChange={(e) => apply(renameCategory(def, c.id, e.target.value))} />{' '}
                <Button
                  size="sm"
                  aria-label={`Retirer la catégorie « ${c.label} »`}
                  onClick={() => {
                    const r = removeCategory(def, c.id);
                    apply(r.def);
                    if (r.released.length > 0) setNotice(`Catégorie « ${c.label} » retirée : ${r.released.map((x) => `« ${x} »`).join(', ')} n’a plus de catégorie.`);
                  }}
                >
                  Retirer la catégorie
                </Button>
              </p>
            ))}
            <p className="studio-inline-label">
              <input aria-label="Nom de la nouvelle catégorie" value={newCategory} maxLength={120} onChange={(e) => setNewCategory(e.target.value)} />{' '}
              <Button
                size="sm"
                onClick={() => {
                  const r = addCategory(def, newCategory);
                  if ('refused' in r) setRefusal(r.refused);
                  else {
                    setNewCategory('');
                    apply(r.def);
                  }
                }}
              >
                Ajouter une catégorie
              </Button>
            </p>
          </details>
        </>
      )}
    </div>
  );
}
