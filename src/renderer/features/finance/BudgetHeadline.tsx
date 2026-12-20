/**
 * En-tête de l'onglet « Budget » (audit du 18/12/2026, constat TRV-11, chantier U5) : la case « Budget du projet » et la phrase
 * « Prévu X €, déjà commandé Y € : il reste Z € » (`budgetHeadline`).
 *
 * La case est le champ d'enveloppe de la fiche du projet (D-393 : « Budget envisagé » dans les méthodes fournies), lu et modifié ici
 * comme dans la fiche (`projects.update`, champ seul) : aucune donnée nouvelle. Sans champ d'enveloppe dans la méthode, pas de case.
 * Le bouton « Enregistrer » est un bouton ordinaire (D-434 : le seul bouton bleu de la page reste celui de création).
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { BudgetSummary } from '../../../core/contracts/api/finance';
import { budgetHeadline } from '../../../core/finance/budget-headline';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { formatAmount } from '../../../core/finance/format';
import { projectWritable } from '../../../core/domain/project-writable';
import { call, toApiError, type ApiError } from '../../api/client';
import { HowComputed } from '../../components/MoreHelp';
import { Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';
import './budget-headline.css';

/**
 * Valeur saisie → montant (vide : champ effacé ; `undefined` : saisie illisible). Chiffres seulement, espaces de milliers et symbole
 * « € » final tolérés, virgule ou point décimal suivi d'au plus deux chiffres : « 0x1A » ou « 1e5 » ne passent pas.
 */
export function parseEnvelope(text: string): number | null | undefined {
  const t = text.replace(/[\s\u00a0\u202f]/g, '').replace(/€$/, '');
  if (t === '') return null;
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(t)) return undefined;
  return Number(t.replace(',', '.'));
}

function EnvelopeBox({ ctx, summary }: { ctx: ProjectContext; summary: BudgetSummary }) {
  const field = resolveFinanceConfig(ctx.method.definition).config?.budget?.envelopeField;
  const value = summary.envelope?.value ?? null;
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // Focus au clavier (hors fenêtre, `data-autofocus` ne joue pas) : le champ à l'ouverture, le bouton au retour.
  const input = useRef<HTMLInputElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (text !== null && !wasEditing.current) input.current?.focus();
    if (text === null && wasEditing.current) document.getElementById('finance-envelope-toggle')?.focus();
    wasEditing.current = text !== null;
  }, [text]);
  if (!summary.envelope || !field) return null;
  const writable = projectWritable(ctx.project);
  const editing = text !== null;
  const parsed = editing ? parseEnvelope(text) : undefined;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (parsed === undefined) return;
    setBusy(true);
    setError(null);
    try {
      await call('projects.update', { id: ctx.project.id, rev: ctx.project.rev, fields: { [field]: parsed } });
      setText(null);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="finance-kpi finance-envelope" aria-labelledby="finance-envelope-title" data-finance="budget-du-projet">
      <h2 id="finance-envelope-title">Budget du projet</h2>
      {!editing ? (
        <>
          <p className="finance-kpi-value">{value === null ? <span className="muted">Non renseigné</span> : `${formatAmount(value)} ${summary.currency}`}</p>
          {writable && (
            <Button id="finance-envelope-toggle" size="sm" onClick={() => setText(value === null ? '' : String(value).replace('.', ','))}>
              {value === null ? 'Saisir le budget du projet' : 'Modifier le budget du projet'}
            </Button>
          )}
        </>
      ) : (
        <form className="finance-envelope-form" onSubmit={save}>
          <label className="sr-only" htmlFor="finance-envelope-input">
            Budget du projet, en {summary.currency}
          </label>
          <input
            ref={input}
            id="finance-envelope-input"
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={busy}
            aria-invalid={parsed === undefined ? true : undefined}
          />
          <span aria-hidden="true">{summary.currency}</span>
          <Button size="sm" type="submit" disabled={busy || parsed === undefined}>
            Enregistrer
          </Button>
          <Button size="sm" variant="ghost" onClick={() => {
              setText(null);
              setError(null);
            }}
            disabled={busy}
          >
            Annuler
          </Button>
          {parsed === undefined && <span className="small finance-negative">Saisissez un montant en chiffres, par exemple 50 000 ou 1 234,50.</span>}
        </form>
      )}
      <p className="small muted">Champ « {summary.envelope.label} » de la fiche du projet.</p>
      <ErrorBanner error={error} />
    </section>
  );
}

/** La case « Budget du projet » et la phrase du reste, en tête de l'onglet. */
export function BudgetHeadline({ ctx, summary }: { ctx: ProjectContext; summary: BudgetSummary }) {
  const h = budgetHeadline(summary);
  if (!h && !summary.envelope) return null;
  return (
    <div className="finance-headline" data-finance="en-tete">
      {h && (
        <div className="finance-headline-text">
          <p className={h.overrun ? 'finance-headline-sentence finance-negative' : 'finance-headline-sentence'} data-finance="phrase-reste">
            {h.text}
          </p>
          <HowComputed>{h.how}</HowComputed>
        </div>
      )}
      <EnvelopeBox ctx={ctx} summary={summary} />
    </div>
  );
}
