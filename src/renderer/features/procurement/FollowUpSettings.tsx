/**
 * Réglage du suivi jusqu'au paiement, des réceptions et du matériel remis dans le Studio (D-773 à D-778). Chaque espace s'ajoute d'un bouton
 * et se retire de même ; ses champs et ses statuts se choisissent dans des listes. Rien n'est imposé : un réglage vide ne donne aucune alerte.
 */
import type { ProcurementConfig, ProcurementPieceTypeConfig } from '../../../core/contracts/api/procurement';
import type { FieldType, MethodDefinition } from '../../../core/contracts/method';
import { findWorkflow } from '../../../core/domain/method-model';
import { hasChoiceReason, hasPayments, hasReceipts, withRecommendedChoiceReason, withRecommendedPayments, withRecommendedReceipts } from '../../../core/procurement';
import { fieldsOfType } from '../../../core/studio/module-blocks';
import { Button } from '../../components/ui';

type Setting = { key: string; label: string; types: FieldType[]; required?: boolean };

const INVOICE: Setting[] = [
  { key: 'dueField', label: 'Échéance de paiement', types: ['date'] },
  { key: 'depositField', label: 'Acompte à déduire', types: ['number'] },
  { key: 'penaltyField', label: 'Pénalités', types: ['number'] },
  { key: 'retentionField', label: 'Retenue de garantie', types: ['number'] },
  { key: 'retentionDueField', label: 'Retenue à rendre le', types: ['date'] },
  { key: 'retentionReleasedField', label: 'Retenue rendue le', types: ['date'] },
];
const QUOTE: Setting[] = [{ key: 'choiceReasonField', label: 'Motif du choix', types: ['longtext', 'text'] }];
const ORDER_LINE: Setting[] = [
  { key: 'orderField', label: 'Commande', types: ['reference'], required: true },
  { key: 'quantityField', label: 'Quantité', types: ['number'], required: true },
  { key: 'unitPriceField', label: 'Prix unitaire', types: ['number'] },
  { key: 'expectedField', label: 'Livraison attendue', types: ['date'] },
];
const RECEIPT: Setting[] = [
  { key: 'orderField', label: 'Commande', types: ['reference'], required: true },
  { key: 'dateField', label: 'Date de réception', types: ['date'], required: true },
  { key: 'noteField', label: 'Numéro du bon', types: ['text'] },
  { key: 'fileField', label: 'Bon joint', types: ['file'] },
  { key: 'personField', label: 'Reçu par', types: ['person'] },
];
const RECEIPT_LINE: Setting[] = [
  { key: 'receiptField', label: 'Réception', types: ['reference'], required: true },
  { key: 'orderLineField', label: 'Ligne de commande', types: ['reference'], required: true },
  { key: 'deliveredField', label: 'Quantité livrée', types: ['number'], required: true },
  { key: 'refusedField', label: 'Quantité refusée', types: ['number'] },
  { key: 'reasonField', label: 'Motif du refus', types: ['text', 'longtext'] },
];
const EQUIPMENT: Setting[] = [
  { key: 'serialField', label: 'Numéro de série', types: ['text'] },
  { key: 'quantityField', label: 'Quantité', types: ['number'] },
  { key: 'orderLineField', label: 'Ligne de commande', types: ['reference'] },
  { key: 'holderField', label: 'Remis à', types: ['person', 'text'] },
  { key: 'placeField', label: 'Lieu', types: ['text', 'enum', 'reference'] },
  { key: 'handoverField', label: 'Remis le', types: ['date'] },
  { key: 'warrantyField', label: 'Fin de garantie', types: ['date'] },
  { key: 'oldField', label: 'Ancien matériel', types: ['text', 'reference'] },
  { key: 'oldReturnedField', label: 'Ancien matériel repris le', types: ['date'] },
];

function Fields<T extends { typeKey: string }>({ draft, id, cfg, settings, onChange }: { draft: MethodDefinition; id: string; cfg: T; settings: readonly Setting[]; onChange: (next: T) => void }) {
  const values = cfg as unknown as Record<string, unknown>;
  return (
    <div className="studio-grid">
      {settings.map((s) => (
        <div className="studio-label" key={s.key}>
          <label htmlFor={`${id}-${s.key}`}>{s.label}</label>
          <select
            id={`${id}-${s.key}`}
            value={(values[s.key] as string | undefined) ?? ''}
            onChange={(e) => {
              const next: Record<string, unknown> = { ...values, [s.key]: e.target.value };
              if (e.target.value === '') delete next[s.key];
              onChange(next as unknown as T);
            }}
          >
            {!s.required && <option value="">— aucun —</option>}
            {fieldsOfType(draft, cfg.typeKey, s.types).map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
}

/** Statuts désignés, cochés dans l'ordre de la méthode ; aucun : le réglage est retiré. */
function States({ draft, typeKey, legend, value, onChange }: { draft: MethodDefinition; typeKey: string; legend: string; value: readonly string[] | undefined; onChange: (next: string[] | undefined) => void }) {
  const states = findWorkflow(draft, typeKey)?.states.filter((s) => s.category !== 'cancelled') ?? [];
  if (states.length === 0) return null;
  return (
    <fieldset className="studio-checks">
      <legend className="small">{legend}</legend>
      {states.map((s) => (
        <label className="check" key={s.key}>
          <input
            type="checkbox"
            checked={value?.includes(s.key) ?? false}
            onChange={(e) => {
              const next = states.map((x) => x.key).filter((k) => (k === s.key ? e.target.checked : value?.includes(k)));
              onChange(next.length > 0 ? next : undefined);
            }}
          />{' '}
          {s.label}
        </label>
      ))}
    </fieldset>
  );
}

export function FollowUpSettings({ draft, config, commit, setConfig }: { draft: MethodDefinition; config: ProcurementConfig; commit: (next: MethodDefinition) => void; setConfig: (patch: Partial<ProcurementConfig>) => void }) {
  const pieces = config.pieces ?? [];
  const label = (typeKey: string) => draft.objectTypes.find((t) => t.key === typeKey)?.label ?? typeKey;
  const setPiece = (i: number, next: ProcurementPieceTypeConfig) => {
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) as unknown as ProcurementPieceTypeConfig;
    setConfig({ pieces: pieces.map((p, k) => (k === i ? clean : p)) });
  };
  const replace = <K extends 'orderLines' | 'receipts' | 'receiptLines' | 'equipment'>(part: K, i: number, next: NonNullable<ProcurementConfig[K]>[number]) =>
    setConfig({ [part]: (config[part] as unknown[]).map((c, k) => (k === i ? next : c)) } as Partial<ProcurementConfig>);
  const tracked = pieces.some((p) => p.kind !== 'quote');
  // Statuts propres à la méthode : l'ajout ne devine pas lesquels valent un accord ou un « bon à payer ».
  const unset = tracked && !hasPayments(config) && pieces.some((p) => p.dueField);
  const ordered = pieces.some((p) => p.kind === 'order');
  return (
    <>
      {pieces.some((p) => p.kind === 'quote') && <div className="studio-subtitle">Comparaison des offres</div>}
      {!hasChoiceReason(config) && (
        <div className="finance-toolbar">
          <Button onClick={() => commit(withRecommendedChoiceReason(draft))}>Ajouter le motif du choix aux devis</Button>
        </div>
      )}
      {pieces.map((p, i) =>
        p.kind === 'quote' && p.choiceReasonField ? (
          <details key={p.typeKey} className="studio-fold" data-testid={`procurement-piece-${p.typeKey}`}>
            <summary>{label(p.typeKey)}</summary>
            <Fields draft={draft} id={`procurement-piece-${p.typeKey}`} cfg={p} settings={QUOTE} onChange={(next) => setPiece(i, next)} />
          </details>
        ) : null,
      )}
      <div className="studio-subtitle">Suivi jusqu’au paiement</div>
      {tracked && !hasPayments(config) && JSON.stringify(withRecommendedPayments(draft)) !== JSON.stringify(draft) && (
        <div className="finance-toolbar">
          <Button onClick={() => commit(withRecommendedPayments(draft))}>Ajouter l’accord, le bon à payer et l’échéance</Button>
        </div>
      )}
      {unset && <p className="small muted">Vos statuts sont gardés. Cochez ci-dessous ceux d’une commande pas encore passée, et ceux d’une facture à payer.</p>}
      {pieces.map((p, i) => {
        if (p.kind === 'quote') return null;
        const id = `procurement-piece-${p.typeKey}`;
        return (
          <details key={p.typeKey} className="studio-fold" data-testid={id}>
            <summary>{label(p.typeKey)}</summary>
            {p.kind === 'order' ? (
              <States draft={draft} typeKey={p.typeKey} legend="Commande pas encore passée : hors du commandé" value={p.pendingStates} onChange={(pendingStates) => setPiece(i, { ...p, pendingStates })} />
            ) : (
              <>
                <States draft={draft} typeKey={p.typeKey} legend="Paiement autorisé" value={p.approvedStates} onChange={(approvedStates) => setPiece(i, { ...p, approvedStates })} />
                <Fields draft={draft} id={id} cfg={p} settings={INVOICE} onChange={(next) => setPiece(i, next)} />
              </>
            )}
          </details>
        );
      })}
      <div className="studio-subtitle">Réceptions et matériel remis</div>
      {ordered && !hasReceipts(config) && (
        <div className="finance-toolbar">
          <Button onClick={() => commit(withRecommendedReceipts(draft))}>Ajouter les réceptions et le matériel remis</Button>
        </div>
      )}
      {(
        [
          ['orderLines', ORDER_LINE],
          ['receipts', RECEIPT],
          ['receiptLines', RECEIPT_LINE],
          ['equipment', EQUIPMENT],
        ] as const
      ).map(([part, settings]) =>
        (config[part] ?? []).map((c, i) => (
          <details key={c.typeKey} className="studio-fold" data-testid={`procurement-${part}-${c.typeKey}`}>
            <summary>{label(c.typeKey)}</summary>
            <Fields draft={draft} id={`procurement-${part}-${c.typeKey}`} cfg={c} settings={settings} onChange={(next) => replace(part, i, next)} />
          </details>
        )),
      )}
      {(config.receiptLines ?? []).length > 0 && (
        <Button size="sm" variant="ghost" onClick={() => setConfig({ orderLines: undefined, receipts: undefined, receiptLines: undefined, equipment: config.equipment?.map((e) => ({ ...e, orderLineField: undefined })) })}>
          Ne plus suivre les réceptions
        </Button>
      )}
      {(config.equipment ?? []).length > 0 && (
        <Button size="sm" variant="ghost" onClick={() => setConfig({ equipment: undefined })}>
          Ne plus suivre le matériel
        </Button>
      )}
    </>
  );
}
