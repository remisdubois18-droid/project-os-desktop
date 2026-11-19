/**
 * Réglage guidé du bloc `modules.procurement` dans le brouillon de méthode du Studio (emplacement `studioInserts`, onglet
 * « Types d'objets », BAO-10). « Partir de l'exemple recommandé » ajoute les types, statuts et le bloc d'exemple
 * (`withRecommendedProcurement`) ; le formulaire règle les seuils, ratios, horizon, devise et les champs du premier type de
 * marché. Chaque changement rend un brouillon COMPLET, validé par `validateMethodDefinition` avant `apply` ; les problèmes du
 * bloc viennent de `validateProcurementConfig` (même validation que le module). Rien n'est enregistré avant « Enregistrer ».
 * Aucun seuil ni procédure n'est proposé : la méthode les saisit.
 */
import { useMemo, useState } from 'react';
import type { ProcurementConfig, ProcurementContractTypeConfig } from '../../../core/contracts/api/procurement';
import type { Issue } from '../../../core/contracts/errors';
import type { FieldType, MethodDefinition } from '../../../core/contracts/method';
import { validateMethodDefinition } from '../../../core/domain/method-validation';
import { PROCUREMENT_MODULE_ID, validateProcurementConfig, withRecommendedProcurement } from '../../../core/procurement';
import { fieldsOfType, setModuleBlock } from '../../../core/studio/module-blocks';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

const CONTRACT_FIELDS: { key: keyof ProcurementContractTypeConfig; label: string; types: FieldType[]; required?: boolean }[] = [
  { key: 'initialAmountField', label: 'Montant initial', types: ['number'], required: true },
  { key: 'ceilingField', label: 'Plafond', types: ['number'] },
  { key: 'numberField', label: 'Numéro', types: ['text'] },
  { key: 'supplierField', label: 'Titulaire', types: ['reference', 'text'] },
  { key: 'noticeDaysField', label: 'Préavis (jours)', types: ['number'] },
  { key: 'procedureField', label: 'Procédure', types: ['enum'] },
];

/** Brouillon complet après un changement ; refusé (problèmes) s'il deviendrait invalide. */
function attempt(next: MethodDefinition): { definition: MethodDefinition | null; issues: Issue[] } {
  const v = validateMethodDefinition(next);
  return v.ok ? { definition: next, issues: [] } : { definition: null, issues: v.issues };
}

const numberOrUndefined = (s: string): number | undefined => {
  const t = s.trim().replace(',', '.');
  if (t === '') return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
};

export function ProcurementStudioInsert({ draft, apply }: StudioDraftContext) {
  const [open, setOpen] = useState(false);
  const [refused, setRefused] = useState<Issue[]>([]);
  const block = draft.modules?.[PROCUREMENT_MODULE_ID];
  const checked = useMemo(() => (block === undefined ? null : validateProcurementConfig(block, draft)), [block, draft]);
  const config = (checked?.config ?? (block as ProcurementConfig | undefined)) as ProcurementConfig | undefined;
  const editable = !!config && typeof config === 'object' && Array.isArray(config.contracts);

  const commit = (next: MethodDefinition) => {
    const r = attempt(next);
    if (r.definition) {
      setRefused([]);
      apply(r.definition);
    } else setRefused(r.issues);
  };
  const setConfig = (patch: Partial<ProcurementConfig>) => {
    const next: Record<string, unknown> = { ...(config as object), ...patch };
    for (const k of Object.keys(patch)) if (next[k] === undefined) delete next[k];
    commit(setModuleBlock(draft, PROCUREMENT_MODULE_ID, next));
  };
  const contract = editable ? config!.contracts[0] : undefined;
  const setContractField = (key: keyof ProcurementContractTypeConfig, value: string) => {
    if (!contract) return;
    const c: Record<string, unknown> = { ...contract, [key]: value };
    if (value === '') delete c[key];
    setConfig({ contracts: [c as unknown as ProcurementContractTypeConfig, ...config!.contracts.slice(1)] });
  };
  const thresholds = (editable && config!.thresholds) || [];

  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="procurement-studio">
      <summary>Marchés et achats (bloc « modules.procurement »)</summary>
      {open && (
        <div className="studio-panel">
          {block === undefined ? (
            <>
              <p className="small">
                Ajoute les types « Marché ou contrat », « Avenant », « Devis », « Commande », « Facture », « Fournisseur », deux cycles de statuts génériques et
                le bloc d’exemple. Aucun élément existant n’est remplacé ; aucun seuil ni procédure d’une organisation n’est fourni.
              </p>
              <Button variant="primary" onClick={() => commit(withRecommendedProcurement(draft))}>
                Partir de l’exemple recommandé
              </Button>
            </>
          ) : !editable ? (
            <p className="small">Le bloc n’a pas une forme reconnue : corrigez-le dans « Autres blocs conservés tels quels » ou retirez-le.</p>
          ) : (
            <>
              {contract && (
                <>
                  <div className="studio-subtitle">Champs du type de marché « {draft.objectTypes.find((t) => t.key === contract.typeKey)?.label ?? contract.typeKey} »</div>
                  <div className="studio-grid">
                    {CONTRACT_FIELDS.map((f) => (
                      <div className="studio-label" key={f.key}>
                        <label htmlFor={`procurement-field-${f.key}`}>{f.label}</label>
                        <select id={`procurement-field-${f.key}`} value={(contract[f.key] as string | undefined) ?? ''} onChange={(e) => setContractField(f.key, e.target.value)}>
                          {!f.required && <option value="">— aucun —</option>}
                          {fieldsOfType(draft, contract.typeKey, f.types).map((x) => (
                            <option key={x.key} value={x.key}>
                              {x.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <div className="studio-subtitle">Réglages des alertes (vides : aucune alerte de ce genre)</div>
              <div className="studio-grid">
                <div className="studio-label">
                  <label htmlFor="procurement-warning">Seuil d’alerte du plafond (%)</label>
                  <input
                    id="procurement-warning"
                    inputMode="decimal"
                    defaultValue={config!.warningRatio !== undefined ? String(config!.warningRatio * 100) : ''}
                    onBlur={(e) => {
                      const n = numberOrUndefined(e.target.value);
                      setConfig({ warningRatio: n === undefined ? undefined : n / 100 });
                    }}
                  />
                </div>
                <div className="studio-label">
                  <label htmlFor="procurement-horizon">Préavis proche : horizon (jours du calendrier)</label>
                  <input
                    id="procurement-horizon"
                    inputMode="numeric"
                    defaultValue={config!.noticeHorizonDays !== undefined ? String(config!.noticeHorizonDays) : ''}
                    onBlur={(e) => setConfig({ noticeHorizonDays: numberOrUndefined(e.target.value) })}
                  />
                </div>
                <div className="studio-label">
                  <label htmlFor="procurement-amendments">Part des avenants signalée au-delà de (%)</label>
                  <input
                    id="procurement-amendments"
                    inputMode="decimal"
                    defaultValue={config!.amendmentRatio !== undefined ? String(config!.amendmentRatio * 100) : ''}
                    onBlur={(e) => {
                      const n = numberOrUndefined(e.target.value);
                      setConfig({ amendmentRatio: n === undefined ? undefined : n / 100 });
                    }}
                  />
                </div>
                <div className="studio-label">
                  <label htmlFor="procurement-currency">Devise (vide : celle du budget, sinon €)</label>
                  <input id="procurement-currency" defaultValue={config!.currency ?? ''} onBlur={(e) => setConfig({ currency: e.target.value.trim() || undefined })} />
                </div>
              </div>
              <div className="studio-subtitle">Seuils saisis par votre organisation (alerte « à vérifier par une personne »)</div>
              {thresholds.length === 0 && <p className="small muted">Aucun seuil : aucune alerte de seuil.</p>}
              <ul className="small" data-testid="procurement-thresholds">
                {thresholds.map((t, i) => (
                  <li key={`${t.label}-${i}`}>
                    {t.label} : {t.amount}{' '}
                    <Button size="sm" variant="ghost" onClick={() => setConfig({ thresholds: thresholds.filter((_, k) => k !== i) })}>
                      Retirer
                    </Button>
                  </li>
                ))}
              </ul>
              <ThresholdAdder onAdd={(label, amount) => setConfig({ thresholds: [...thresholds, { label, amount }] })} />
              <div className="finance-toolbar">
                <Button variant="ghost" onClick={() => commit(setModuleBlock(draft, PROCUREMENT_MODULE_ID, undefined))}>
                  Retirer le bloc des marchés et achats
                </Button>
              </div>
              <p className="small muted">Avenants, pièces et fournisseurs : réglés dans « Autres blocs conservés tels quels ».</p>
            </>
          )}
          {checked && checked.issues.length > 0 && (
            <div className="banner banner-error" role="alert" data-testid="procurement-issues">
              <strong>Bloc des marchés et achats invalide :</strong>
              <ul>
                {checked.issues.map((i, n) => (
                  <li key={n}>
                    <code>{i.path}</code> {i.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {refused.length > 0 && (
            <div className="banner banner-error" role="alert">
              <strong>Changement refusé : le brouillon deviendrait invalide.</strong>
              <ul>
                {refused.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </details>
  );
}

function ThresholdAdder({ onAdd }: { onAdd: (label: string, amount: number) => void }) {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const n = numberOrUndefined(amount);
  return (
    <div className="studio-grid">
      <div className="studio-label">
        <label htmlFor="procurement-threshold-label">Libellé du seuil</label>
        <input id="procurement-threshold-label" value={label} onChange={(e) => setLabel(e.target.value)} />
      </div>
      <div className="studio-label">
        <label htmlFor="procurement-threshold-amount">Montant</label>
        <input id="procurement-threshold-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <Button
        size="sm"
        disabled={label.trim() === '' || n === undefined || n < 0}
        onClick={() => {
          onAdd(label.trim(), n!);
          setLabel('');
          setAmount('');
        }}
      >
        Ajouter le seuil
      </Button>
    </div>
  );
}
