/** Gain d'un objectif (D-1061) : ce qui est prévu, et ce qui est constaté date après date. Les gains notés s'additionnent. */
import { useState, type FormEvent, type ReactNode } from 'react';
import type { GoalGain, PortfolioGoal } from '../../../../core/contracts/api/portfolio-goals';
import { formatDateFr } from '../../../../core/domain/dates';
import { gainSentence, gainText, goalGain } from '../../../../core/portfolio/goals';
import { call } from '../../../api/client';
import { askConfirm } from '../../../components/confirm-dialog';
import { useFormDraft } from '../../../components/leave-guard';
import { Button, ErrorBanner, FormField } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { requiredNumber, typedNumber } from './program-text';

/** La saisie en cours (`dirty`) compte pour quitter la fiche de l'objectif, qui affiche `section`. */
export function useGoalGains(g: PortfolioGoal, today: string): { dirty: boolean; section: ReactNode } {
  const [open, setOpen] = useState(false);
  const { run, error, busy } = useRunner({ once: true });
  const known = (day: string) => {
    const x = g.gains.find((y) => y.on === day);
    return { on: day, text: x ? typedNumber(x.amount) : '', note: x?.note ?? '' };
  };
  const { value: draft, set: setDraft, dirty, reset } = useFormDraft(known(today));
  const { on, text, note } = draft;
  const pick = (day: string) => {
    // Le montant en cours de frappe se garde ; la remarque du jour choisi aussi, sauf si l'on en a écrit une autre.
    if (dirty && text) setDraft({ on: day, text, note: note === known(on).note ? known(day).note : note });
    else if (dirty && note) setDraft({ ...draft, on: day });
    else reset(known(day));
  };
  const old = g.gains.find((x) => x.on === on);
  const future = on > today ? 'Cette date n’est pas encore passée.' : undefined;
  const amount = requiredNumber(text);
  const archived = g.archivedAt !== null;
  const status = goalGain(g, today);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (amount.error || !on || future) return;
    void run(async () => {
      await call('portfolio.recordGain', { id: g.id, on, amount: amount.value, note });
      reset({ on, text: typedNumber(amount.value), note });
      setOpen(false);
    });
  };
  const remove = async (x: GoalGain) => {
    const ok = await askConfirm({ title: 'Retirer ce gain ?', message: `Le gain du ${formatDateFr(x.on)} (${gainText(x.amount, g.gainUnit)}) et sa remarque seront effacés.`, confirmLabel: 'Retirer le gain', cancelLabel: 'Garder' });
    if (!ok) return;
    await run(async () => {
      await call('portfolio.recordGain', { id: g.id, on: x.on, amount: null });
      if (x.on === on) reset({ on, text: '', note: '' });
    });
  };
  const section = (
    <section className="goal-gains" aria-label="Gain de l’objectif">
      <header className="program-part">
        <h3>Gain</h3>
        {!archived && !open && (
          <Button size="sm" onClick={() => setOpen(true)}>
            Noter un gain
          </Button>
        )}
      </header>
      <ErrorBanner error={error} />
      <p className={status ? 'goal-gain-now' : 'muted'}>{status ? gainSentence(status, g.gainUnit) : 'Aucun gain prévu ni noté.'}</p>
      {open && !archived && (
        <form className="goal-measure" onSubmit={submit}>
          <FormField label="Date du gain" htmlFor="gg-on" error={future}>
            <input id="gg-on" type="date" max={today} value={on} onChange={(e) => pick(e.target.value)} required />
          </FormField>
          <FormField label={`Gain obtenu (${g.gainUnit})`} htmlFor="gg-amount" error={text.trim() ? amount.error : undefined}>
            <input id="gg-amount" inputMode="decimal" value={text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} data-autofocus="" />
          </FormField>
          <FormField label="Remarque sur le gain" htmlFor="gg-note">
            <input id="gg-note" maxLength={300} value={note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          </FormField>
          <Button variant="primary" type="submit" disabled={busy || !on || !!future || !!amount.error}>
            {old ? 'Corriger le gain' : 'Enregistrer le gain'}
          </Button>
          <p className="muted">{old ? `Ce jour porte déjà un gain : ${gainText(old.amount, g.gainUnit)}. Votre saisie le remplace.` : 'Notez seulement ce qui s’ajoute depuis le dernier gain : les montants s’additionnent.'}</p>
        </form>
      )}
      {g.gains.length > 0 && (
        <div className="table-wrap">
          <table className="table" aria-label="Gains de l’objectif">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Gain</th>
                <th scope="col">Remarque</th>
                {!archived && (
                  <th scope="col">
                    <span className="sr-only">Geste</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {[...g.gains].reverse().map((x) => (
                <tr key={x.on}>
                  <th scope="row">{formatDateFr(x.on)}</th>
                  <td>{gainText(x.amount, g.gainUnit)}</td>
                  <td>{x.note || '—'}</td>
                  {!archived && (
                    <td className="portfolio-num">
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove(x)} aria-label={`Retirer le gain du ${formatDateFr(x.on)}`}>
                        Retirer
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
  return { dirty, section };
}
