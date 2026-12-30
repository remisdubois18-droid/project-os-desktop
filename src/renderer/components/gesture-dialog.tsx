/**
 * Fenêtre d'un geste : une saisie courte, « Annuler », puis un seul bouton qui enregistre. Servie aux achats (D-774) et à l'argent à recevoir (D-796).
 */
import { useId, useState, type ReactNode } from 'react';
import { toIsoDate } from '../../core/domain/dates';
import { Button, ErrorBanner, FormField, Modal } from './ui';
import { useRunner, type Runner } from './use-runner';

/** Un geste fait ne se date pas du futur (D-796, D-1221) : une somme payée ou reçue, une livraison, une retenue rendue. */
export const NOT_PASSED = 'Ce jour n’est pas encore passé.';

export function Dialog({ title, submit, ready, runner, onSubmit, onClose, wide = false, children }: { title: string; submit: string; ready: boolean; runner: Runner; onSubmit: () => void; onClose: () => void; wide?: boolean; children: ReactNode }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      wide={wide}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={runner.busy || !ready} onClick={onSubmit}>
            {submit}
          </Button>
        </>
      }
    >
      {children}
      <ErrorBanner error={runner.error} title="Rien n’a été enregistré." />
    </Modal>
  );
}

/** Une date, puis un geste : payer une facture, rendre une retenue de garantie. */
export function DateDialog({ initial, max, title, label, submit, success, text, save, onClose }: { initial?: string | null; /** Dernier jour accepté : un geste déjà fait n'est pas daté du futur. */ max?: string; title: string; label: string; submit: string; success: string; text: ReactNode; save: (date: string) => Promise<unknown>; onClose: (saved: boolean) => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [date, setDate] = useState(initial ?? toIsoDate(new Date()));
  const future = max !== undefined && date > max;
  const send = async () => {
    const done = await runner.run(async () => (await save(date), true), success);
    if (done) onClose(true);
  };
  return (
    <Dialog title={title} submit={submit} ready={date !== '' && !future} runner={runner} onSubmit={() => void send()} onClose={() => onClose(false)}>
      {text}
      <FormField label={label} htmlFor={id} required error={future ? NOT_PASSED : undefined}>
        <input id={id} type="date" max={max} value={date} onChange={(e) => setDate(e.target.value)} data-autofocus="" />
      </FormField>
    </Dialog>
  );
}
