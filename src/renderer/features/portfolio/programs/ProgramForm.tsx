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
import { closeForm } from './close-form';
import { typedNumber } from './program-text';

export function ProgramFormDialog({ program, onClose, onSaved }: { program?: PortfolioProgram; onClose: () => void; onSaved: (p: PortfolioProgram) => void }) {
  // Version lue à l'ouverture : une modification faite ailleurs entre-temps se refuse, elle ne s'écrase pas.
  const [rev] = useState(program?.rev);
  const { value: v, set: setV, dirty } = useFormDraft({
    name: program?.name ?? '',
    description: program?.description ?? '',
    sponsor: program?.sponsor ?? '',
    owner: program?.owner ?? '',
    startsOn: program?.startsOn ?? '',
    endsOn: program?.endsOn ?? '',
    envelope: typedNumber(program?.envelope),
    currency: program?.currency ?? '€',
  });
  const { run, error, busy } = useRunner({ once: true });
  const people = usePeople();
  const set = (k: keyof typeof v, value: string) => setV((x) => ({ ...x, [k]: value }));
  const envelope = optionalNumber(v.envelope);
  const order = v.startsOn && v.endsOn && v.startsOn > v.endsOn ? 'La fin vient avant le début.' : undefined;
  const noCurrency = v.currency.trim() ? undefined : 'Une devise est attendue, par exemple €.';
  const close = () => closeForm(dirty, onClose);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (envelope.error || order || noCurrency) return;
    const saved = await run(() =>
      call('portfolio.saveProgram', { ...(program ? { id: program.id, rev } : {}), ...v, currency: v.currency.trim(), startsOn: v.startsOn || null, endsOn: v.endsOn || null, envelope: envelope.value }),
    );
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
        <FormField label="Nom du programme" htmlFor="pg-name" required>
          <input id="pg-name" value={v.name} maxLength={120} onChange={(e) => set('name', e.target.value)} autoFocus />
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
