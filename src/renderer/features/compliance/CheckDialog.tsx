/** `rev` : version de l'exigence à l'ouverture ; un contrôle noté entre-temps par quelqu'un d'autre n'est pas écrasé. */
/** « Contrôle fait… » (D-800) : le jour du contrôle, et la date du prochain, proposée d'après le nombre de mois de l'exigence. */
import { useState } from 'react';
import { checkFields, type ComplianceConfig, type RequirementRow } from '../../../core/compliance';
import { isIsoDate } from '../../../core/domain/dates';
import { monthsAfter } from '../../../core/domain/validity';
import { call } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

export function CheckDialog({ row, rev, config, today, onClose }: { row: RequirementRow; rev: number; config: ComplianceConfig; today: string; onClose: (saved: boolean) => void }) {
  const [done, setDone] = useState(today);
  const proposed = (day: string) => (row.everyMonths && isIsoDate(day) ? (monthsAfter(day, row.everyMonths) ?? '') : '');
  const [next, setNext] = useState(() => proposed(today));
  const { run, error, busy } = useRunner({ once: true });
  const future = isIsoDate(done) && done > today;
  const wrong = next !== '' && isIsoDate(done) && next <= done;
  const send = async () => {
    const saved = await run(() => call('items.update', { id: row.id, rev, fields: checkFields(config, done, next || null) }), `Contrôle de ${row.ref} enregistré.`);
    if (saved) onClose(true);
  };
  return (
    <Modal
      title={`Contrôle de ${row.ref}`}
      onClose={() => onClose(false)}
      footer={
        <>
          <Button onClick={() => onClose(false)}>Annuler</Button>
          <Button variant="primary" disabled={busy || !isIsoDate(done) || future || wrong} onClick={() => void send()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <p>
        <strong>{row.title}</strong>
      </p>
      {config.requirements?.lastCheckField && (
        <FormField label="Contrôle fait le" htmlFor="compliance-done" required error={future ? 'Ce jour n’est pas encore passé.' : undefined}>
          <input
            id="compliance-done"
            type="date"
            max={today}
            value={done}
            data-autofocus=""
            onChange={(e) => {
              // La date proposée suit le jour du contrôle, sauf si la personne l'a changée.
              if (next === proposed(done)) setNext(proposed(e.target.value));
              setDone(e.target.value);
            }}
          />
        </FormField>
      )}
      {config.requirements?.nextCheckField && (
        <FormField label="Prochain contrôle" htmlFor="compliance-next" hint={row.everyMonths ? `Proposé ${row.everyMonths} mois plus tard. Pour arrêter les contrôles, videz aussi le nombre de mois dans la fiche.` : 'Vide : pas d’autre contrôle.'} error={wrong ? 'Le prochain contrôle vient après celui-ci.' : undefined}>
          <input id="compliance-next" type="date" value={next} onChange={(e) => setNext(e.target.value)} />
        </FormField>
      )}
      <ErrorBanner error={error} title="Rien n’a été enregistré." />
    </Modal>
  );
}
