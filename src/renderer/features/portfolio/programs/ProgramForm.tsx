/** Saisie d'un programme (D-578) : le nom suffit pour commencer, le reste se complète plus tard. */
import { useState, type FormEvent } from 'react';
import type { PortfolioProgram } from '../../../../core/contracts/api/portfolio-demand';
import { call } from '../../../api/client';
import { useFormDraft } from '../../../components/leave-guard';
import { usePeople } from '../../../components/people-context';
import { PersonInput } from '../../../components/PersonInput';
import { Button, ErrorBanner, FormField, Modal } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { optionalNumber } from '../requests/RequestForm';
import { closeForm } from '../../../components/close-form';
import { useEditElsewhere } from './edit-elsewhere';
import { typedNumber } from './program-text';

const valuesOf = (p: PortfolioProgram | undefined) => ({
  name: p?.name ?? '',
  description: p?.description ?? '',
  sponsor: p?.sponsor ?? '',
  owner: p?.owner ?? '',
  startsOn: p?.startsOn ?? '',
  endsOn: p?.endsOn ?? '',
  envelope: typedNumber(p?.envelope),
  currency: p?.currency ?? '€',
});
type FormValues = ReturnType<typeof valuesOf>;

/** Valeurs telles qu'elles s'enregistrent ; le montant est lisible à ce stade. */
const bodyOf = (v: FormValues) => ({ ...v, currency: v.currency.trim(), startsOn: v.startsOn || null, endsOn: v.endsOn || null, envelope: optionalNumber(v.envelope).value });

const FIELD_LABELS: Record<keyof FormValues, string> = {
  name: 'Nom du programme',
  description: 'But',
  sponsor: 'Commanditaire',
  owner: 'Responsable',
  startsOn: 'Début',
  endsOn: 'Fin prévue',
  envelope: 'Enveloppe',
  currency: 'Devise',
};
/** Un montant n'a de sens qu'avec sa devise. */
const TOGETHER = ['envelope', 'currency'] as const;

export function ProgramFormDialog({ program, onClose, onSaved }: { program?: PortfolioProgram; onClose: () => void; onSaved: (p: PortfolioProgram) => void }) {
  // Programme lu à l'ouverture : ce qui a changé ailleurs depuis ne s'écrase pas sans être nommé.
  const [opened] = useState(program);
  const { value: v, set: setV, dirty } = useFormDraft(valuesOf(program));
  const elsewhere = useEditElsewhere(FIELD_LABELS, TOGETHER);
  const { run, error, busy } = useRunner({ once: true });
  const people = usePeople();
  const set = (k: keyof FormValues, value: string) => setV((x) => ({ ...x, [k]: value }));
  const envelope = optionalNumber(v.envelope);
  const order = v.startsOn && v.endsOn && v.startsOn > v.endsOn ? 'La fin vient avant le début.' : undefined;
  const noCurrency = v.currency.trim() ? undefined : 'Une devise est attendue, par exemple €.';
  const close = () => closeForm(dirty, onClose);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (envelope.error || order || noCurrency) return;
    const saved = await run(async () => {
      if (!opened) return call('portfolio.saveProgram', bodyOf(v));
      const current = (await call('portfolio.programs', undefined)).programs.find((p) => p.id === opened.id) ?? opened;
      const patch = elsewhere.patchFor(bodyOf(valuesOf(opened)), bodyOf(v), bodyOf(valuesOf(current)));
      return patch && call('portfolio.saveProgram', { id: opened.id, rev: current.rev, name: current.name, ...patch });
    });
    if (saved) onSaved(saved);
  };
  return (
    <Modal
      title={program ? 'Modifier le programme' : 'Nouveau programme'}
      onClose={close}
      ownQuestion
      wide
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          <Button data-shortcut="save" variant="primary" type="submit" form="program-form" disabled={busy || !v.name.trim() || !!envelope.error || !!order || !!noCurrency}>
            {program ? 'Enregistrer' : 'Créer le programme'}
          </Button>
        </>
      }
    >
      <form id="program-form" className="demand-form" onSubmit={submit}>
        <ErrorBanner error={error} />
        {elsewhere.notice}
        <FormField label="Nom du programme" htmlFor="pg-name" required>
          <input id="pg-name" value={v.name} maxLength={120} onChange={(e) => set('name', e.target.value)} data-autofocus="" />
        </FormField>
        <FormField label="But" htmlFor="pg-goal" hint="Ce que ces projets doivent changer ensemble.">
          <textarea id="pg-goal" rows={3} value={v.description} onChange={(e) => set('description', e.target.value)} />
        </FormField>
        <div className="demand-grid">
          <FormField label="Commanditaire" htmlFor="pg-sponsor" hint="La personne qui demande le programme et tranche.">
            <PersonInput id="pg-sponsor" value={v.sponsor} onChange={(name) => set('sponsor', name)} choices={people} />
          </FormField>
          <FormField label="Responsable" htmlFor="pg-owner" hint="La personne qui le suit au quotidien.">
            <PersonInput id="pg-owner" value={v.owner} onChange={(name) => set('owner', name)} choices={people} />
          </FormField>
          <FormField label="Début" htmlFor="pg-start">
            <input id="pg-start" type="date" value={v.startsOn} onChange={(e) => set('startsOn', e.target.value)} />
          </FormField>
          <FormField label="Fin prévue" htmlFor="pg-end" error={order}>
            <input id="pg-end" type="date" value={v.endsOn} onChange={(e) => set('endsOn', e.target.value)} />
          </FormField>
          <FormField label="Enveloppe" htmlFor="pg-envelope" error={envelope.error} hint="Le montant accordé pour tous ses projets.">
            <input id="pg-envelope" inputMode="decimal" value={v.envelope} onChange={(e) => set('envelope', e.target.value)} />
          </FormField>
          <FormField label="Devise" htmlFor="pg-currency" error={noCurrency}>
            <input id="pg-currency" maxLength={16} value={v.currency} onChange={(e) => set('currency', e.target.value)} />
          </FormField>
        </div>
      </form>
    </Modal>
  );
}
