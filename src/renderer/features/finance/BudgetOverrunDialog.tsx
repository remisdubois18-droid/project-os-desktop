/**
 * BAO-8, relance 1 de 4a (D-271 ; UC-18) — dépassement du payé au-delà du commandé sur une ligne de l'onglet Budget : état,
 * cause (outil ou ancien champ), coût, et gestes de l'outil.
 * - « Écrire la cause… » ouvre une boîte : cause en texte long (préremplie par la cause de l'outil, sinon par l'ancienne cause
 *   pour la confirmer, D-271 réponse 8), coût facultatif, rappel du payé, du commandé, du reste à commander et du dépassement
 *   calculé ;
 * - « Marquer vu » : cause facultative seulement (jamais pour une cause obligatoire).
 * Chaque geste relit la ligne (`items.get`) pour son `rev`, tire la somme à garder de l'aide du noyau (`itemPaidOverrun`,
 * `paidOverrunGesture` : aucun second calcul) et écrit par `items.update` avec ce `rev`. Une ligne changée entre-temps : refus
 * de version, dit dans la boîte, qui relit la ligne. Un refus du serveur est dit ; rien de la saisie n'est perdu. Rien n'est bloqué.
 * Les boutons ne sont montrés que si le projet est modifiable.
 * Relance 2 (D-271, réponses 13 et 15) : pour un dépassement nouveau (marque « dépassement disparu »), la boîte s'ouvre vide
 * (la cause d'avant reste dans l'historique) ; le geste remet la marque à vide (aide du noyau `paidOverrunGesture`).
 */
import { convertedItem, slackBetween, writtenAmount, type Vat } from '../../../core/vat';
import { useEffect, useState } from 'react';
import type { BudgetLine, BudgetTypeConfig } from '../../../core/contracts/api/finance';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { countedFromLine, itemPaidOverrun, paidOverrunAlertKind, paidOverrunGesture, type BudgetPaidOverrun, type PaidOverrunGesture } from '../../../core/finance/budget-outlook';
import { PAID_OVERRUN_COST_SOURCE, PAID_OVERRUN_OLD_CAUSE_HINT, paidOverrunLabel } from '../../../core/finance/budget-export';
import { formatMoney } from '../../../core/finance/format';
import { ApiError, call } from '../../api/client';
import { readNumber, unreadable } from '../../components/number-text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';

/** Message dit quand la ligne a changé entre la lecture et l'écriture (refus de version). */
export const OVERRUN_CONFLICT = 'Cette ligne a été modifiée entre-temps : elle a été relue. Vérifiez puis enregistrez de nouveau.';
/** Message dit quand la ligne relue n'a plus de dépassement. */
export const OVERRUN_GONE = 'Cette ligne n’a plus de dépassement du payé au-delà du commandé : rien n’est à écrire.';

interface Deps {
  def: MethodDefinition;
  cfgs: readonly BudgetTypeConfig[];
  /** TVA gérée : la fiche garde sa saisie, l'écran compte dans la base du suivi (D-1151). */
  vat: Vat | null;
}

/** Relit la ligne et son dépassement (même aide que le budget ; montants comptés d'après les pièces liées de la ligne, D-335). */
async function reread(line: Pick<BudgetLine, 'id' | 'linked' | 'converted'>, deps: Deps): Promise<{ item: Item; paid: BudgetPaidOverrun | null }> {
  const item = (await call('items.get', { id: line.id })) as Item;
  const read = deps.vat ? convertedItem(deps.def, deps.vat, item, deps.vat.tracked) : item;
  return { item, paid: itemPaidOverrun(deps.def, deps.cfgs, read, countedFromLine(line), slackBetween(line.converted, 'committed', 'actual')) };
}

/** Écrit un geste sur une ligne relue ; rend le message d'erreur à dire, ou `null` si c'est fait. */
async function writeGesture(item: Item, paid: BudgetPaidOverrun, gesture: PaidOverrunGesture, deps: Deps): Promise<string | null> {
  try {
    const fields = Object.fromEntries(Object.entries(paidOverrunGesture(paid, gesture)).map(([k, v]) => [k, typeof v === 'number' ? writtenAmount(deps.def, deps.vat, item, v) : v]));
    await call('items.update', { id: item.id, rev: item.rev, fields });
    return null;
  } catch (e) {
    if (e instanceof ApiError && e.code === 'CONFLICT') return OVERRUN_CONFLICT;
    return e instanceof Error ? e.message : String(e);
  }
}

/** État du dépassement sur la ligne, cause et coût ; l'ancienne cause porte l'info-bulle « à confirmer dans l'outil ». */
export function BudgetOverrunState({ line, currency }: { line: BudgetLine; currency: string }) {
  const p = line.paidOverrun;
  if (!p) return null;
  const money = (n: number) => `${formatMoney(n)} ${currency}`;
  const alert = paidOverrunAlertKind(p) !== null;
  return (
    <span className="finance-overrun-state" data-finance="depassement-commande">
      <span className={alert ? 'finance-flag finance-flag-warning' : 'finance-flag'} data-finance="depassement-etat">
        {paidOverrunLabel(line, money)}
      </span>{' '}
      <span className="small muted" data-finance="depassement-cout">
        coût {money(p.cost)} ({PAID_OVERRUN_COST_SOURCE[p.costSource].toLowerCase()})
      </span>
      {p.causeText !== null && (
        <span className="finance-overrun-cause small" data-finance="depassement-cause" data-cause-source={p.causeSource ?? undefined} title={p.causeSource === 'method' ? PAID_OVERRUN_OLD_CAUSE_HINT : undefined}>
          {' '}
          {p.causeSource === 'method' ? `Ancienne cause (${PAID_OVERRUN_OLD_CAUSE_HINT}) : « ${p.causeText} »` : `Cause : « ${p.causeText} »`}
        </span>
      )}
    </span>
  );
}

/** Boutons de la ligne et boîte de dialogue « Écrire la cause… ». `canWrite` : projet modifiable et `items.update` accordé. */
export function BudgetOverrunActions({ line, currency, canWrite, deps, onDone }: { line: BudgetLine; currency: string; canWrite: boolean; deps: Deps; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const p = line.paidOverrun;
  if (!p || line.excluded || !canWrite) return null;
  const canSee = !p.required && paidOverrunAlertKind(p) !== null;

  const markSeen = async () => {
    setBusy(true);
    setError(null);
    try {
      const { item, paid } = await reread(line, deps);
      if (!paid) return setError(OVERRUN_GONE);
      const err = await writeGesture(item, paid, { kind: 'seen' }, deps);
      if (err) setError(err);
      else onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="finance-overrun-actions">
      {' '}
      <button type="button" className="link-button small" data-finance="ecrire-cause" onClick={() => setOpen(true)} disabled={busy}>
        Écrire la cause…
      </button>
      {canSee && (
        <>
          {' '}
          <button type="button" className="link-button small" data-finance="marquer-vu" onClick={() => void markSeen()} disabled={busy}>
            Marquer vu
          </button>
        </>
      )}
      {error && (
        <span className="field-error small" role="alert">
          {' '}
          {error}
        </span>
      )}
      {open && (
        <BudgetOverrunDialog
          line={line}
          currency={currency}
          deps={deps}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            onDone();
          }}
        />
      )}
    </span>
  );
}

/** Boîte « Écrire la cause… » : relit la ligne à l'ouverture, écrit la cause, le coût facultatif et la somme gardée. */
export function BudgetOverrunDialog({ line, currency, deps, onClose, onSaved }: { line: BudgetLine; currency: string; deps: Deps; onClose: () => void; onSaved: () => void }) {
  const money = (n: number) => `${formatMoney(n)} ${currency}`;
  const [fresh, setFresh] = useState<{ item: Item; paid: BudgetPaidOverrun | null } | null>(null);
  const [cause, setCause] = useState(line.paidOverrun?.causeText ?? '');
  const [cost, setCost] = useState(line.paidOverrun?.costSource === 'tool' ? String(line.paidOverrun.cost) : '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setFresh(await reread(line, deps));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  useEffect(() => {
    void load();
  }, [line.id]);

  const paid = fresh?.paid ?? null;
  const costValue = readNumber(cost);
  const costInvalid = unreadable(cost) || (costValue !== null && costValue < 0);

  const save = async () => {
    if (!fresh) return;
    if (!fresh.paid) return setError(OVERRUN_GONE);
    setBusy(true);
    setError(null);
    const err = await writeGesture(fresh.item, fresh.paid, { kind: 'cause', cause, cost: costValue }, deps);
    setBusy(false);
    if (err === OVERRUN_CONFLICT) {
      setError(err);
      await load();
    } else if (err) setError(err);
    else onSaved();
  };

  return (
    <Modal
      title={`Cause du dépassement — ${line.ref} « ${line.title} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy || !fresh || cause.trim() === '' || costInvalid}>
            Enregistrer la cause
          </Button>
        </>
      }
    >
      <div data-finance="boite-depassement">
        {error && <ErrorBanner error={{ message: error }} />}
        <ul className="finance-overrun-recall small">
          <li>Payé : {money(line.actual ?? 0)}</li>
          <li>Commandé : {money(line.committed ?? 0)}</li>
          <li>Reste à commander : {line.toCommit === null || line.toCommit === undefined ? '—' : money(line.toCommit)}</li>
          <li data-finance="boite-depassement-calcule">Dépassement calculé (payé − commandé) : {paid ? money(paid.computed) : line.paidOverrun ? money(line.paidOverrun.computed) : '—'}</li>
        </ul>
        {line.paidOverrun?.causeSource === 'method' && <p className="small muted">Cause lue dans un ancien champ de la méthode : confirmez-la ou réécrivez-la ici.</p>}
        {line.paidOverrun?.lapsed && line.paidOverrun.treatedFor !== null && (
          <p className="small muted" data-finance="boite-depassement-nouveau">
            Nouveau dépassement : le précédent, traité pour {money(line.paidOverrun.treatedFor)}, a disparu. Sa cause, son coût et sa marque « vu » restent dans l’historique de la ligne.
          </p>
        )}
        <FormField label="Cause du dépassement" htmlFor="finance-overrun-cause" required>
          <textarea id="finance-overrun-cause" rows={4} value={cause} onChange={(e) => setCause(e.target.value)} />
        </FormField>
        <FormField label={`Coût du dépassement (${currency}), facultatif`} htmlFor="finance-overrun-cost" hint="Vide : le coût est calculé (payé − commandé)." error={costInvalid ? 'Saisissez un nombre positif.' : undefined}>
          <input id="finance-overrun-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
        </FormField>
      </div>
    </Modal>
  );
}
