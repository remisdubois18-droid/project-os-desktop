/**
 * BAO-8, étape 3 (UC-18 ; D-268) — section « Coût des ressources » de l'onglet « Budget » : coût prévu des ressources, coût
 * restant et budget complet (lignes + ressources), **en totaux seulement** — aucune personne, aucun taux, aucun coût par
 * élément. Tout vient de `summary.outlook.resources`, que le serveur a déjà réduit selon les droits du compte : l'écran ne
 * calcule rien et ne fait aucun appel de plus. Hors de l'état « montré » (droit, aucun taux, aucune charge, charge non
 * configurée) : la phrase du serveur, aucun montant, jamais 0. Le réalisé valorisé n'est pas relié (demande BAO-8-D8).
 */
import type { BudgetSummary } from '../../../core/contracts/api/finance';
import { OutlookAmount } from './BudgetOutlookSection';

/** Chiffres montrés (état « montré » seulement), avec le libellé et la règle écrits par le serveur. */
export function resourcesKpis(summary: BudgetSummary): { key: string; label: string; value: number | null; text: string }[] {
  const r = summary.outlook?.resources;
  if (!r || r.status !== 'shown') return [];
  const values: Record<string, number | null> = { resources_cost: r.total?.cost ?? null, resources_remaining: r.remaining?.cost ?? null, budget_complete: r.complete };
  return r.explanations.filter((e) => e.key in values).map((e) => ({ key: e.key, label: e.label, value: values[e.key] ?? null, text: e.text }));
}

export function BudgetOutlookResources({ summary }: { summary: BudgetSummary }) {
  const r = summary.outlook?.resources;
  if (!r) return null;
  const kpis = resourcesKpis(summary);
  return (
    <section className="finance-block" aria-labelledby="finance-resources-title" data-finance="cout-ressources" data-finance-resources={r.status}>
      <h2 id="finance-resources-title">Coût des ressources</h2>
      <div className="finance">
        {kpis.length === 0 ? (
          <>
            <p data-finance="cout-ressources-message">{r.message}</p>
            <p className="small muted finance-how">{r.explanations.find((e) => e.key === 'resources_cost')?.text}</p>
          </>
        ) : (
          <div className="finance-kpis">
            {kpis.map((k) => (
              <section key={k.key} className="finance-kpi" aria-labelledby={`finance-resources-kpi-${k.key}`} data-finance={`cout-ressources-${k.key}`}>
                <h3 id={`finance-resources-kpi-${k.key}`}>{k.label}</h3>
                <p className="finance-kpi-value">
                  <OutlookAmount value={k.value} currency={summary.currency} />
                </p>
                <p className="small muted finance-how">{k.text}</p>
              </section>
            ))}
          </div>
        )}
        <p className="small muted finance-how" data-finance="realise-valorise">
          {r.valuedActual.message}
        </p>
      </div>
    </section>
  );
}
