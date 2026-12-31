/** « Prendre ce total » (D-1410) : une commande sans montant reçoit, d'un clic, le total de ses articles. Rien n'est écrit sans ce clic. */
import type { Item } from '../../../core/contracts/entities';
import type { ProcurementConfig, ProcurementOrderLineRow } from '../../../core/contracts/api/procurement';
import { orderAmountFields } from '../../../core/procurement';
import { vatOf } from '../../../core/vat';
import { call } from '../../api/client';
import { rowGestureFocus } from '../../components/gesture-focus';
import { Button, ErrorBanner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';

export function TakeLinesTotal({ ctx, config, item, lines }: { ctx: ProjectContext; config: ProcurementConfig; item: Item; lines: readonly ProcurementOrderLineRow[] }) {
  const { run, error, busy } = useRunner({ once: true });
  const fields = orderAmountFields(ctx.method.definition, config, vatOf(ctx.project.fields), ctx.items, item, lines);
  if (!fields) return null;
  const take = (button: HTMLElement) => {
    const end = rowGestureFocus(button);
    void run(() => call('items.update', { id: item.id, rev: item.rev, fields }), `${item.ref} : le total des articles est pris comme montant.`).then((done) => end(!!done));
  };
  return (
    <>
      <Button size="sm" disabled={busy} onClick={(e) => take(e.currentTarget)}>
        Prendre ce total comme montant<span className="sr-only"> de {item.ref}</span>
      </Button>
      <ErrorBanner error={error} title="Montant non changé." />
    </>
  );
}
