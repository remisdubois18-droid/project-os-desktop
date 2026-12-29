/**
 * D-335 (réponse du propriétaire du 2026-12-15) : sous une ligne dont le réel des pièces liées diffère du montant saisi, geste
 * « Reprendre le montant des pièces » : la saisie est alignée sur les pièces (relue pour son `rev`), et l'alerte d'écart disparaît.
 * Pour corriger autrement, la personne modifie la ligne elle-même.
 */
import type { MethodDefinition } from '../../../core/contracts/method';
import { writtenAmount, type Vat } from '../../../core/vat';
import { useState } from 'react';
import type { BudgetLine, BudgetTypeConfig } from '../../../core/contracts/api/finance';
import type { Item } from '../../../core/contracts/entities';
import { alignWithPiecesFields } from '../../../core/finance/budget';
import { ApiError, call } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';

export const ALIGN_CONFLICT = 'Cette ligne a été modifiée entre-temps : le budget a été relu, vérifiez puis recommencez.';

export function BudgetPiecesAlign({ line, def, vat, cfgs, canWrite, onDone }: { line: BudgetLine; def: MethodDefinition; vat: Vat | null; cfgs: readonly BudgetTypeConfig[]; canWrite: boolean; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cfg = cfgs.find((c) => c.typeKey === line.typeKey);
  if (!canWrite || !cfg || Object.keys(alignWithPiecesFields(line, cfg)).length === 0) return null;

  const align = async () => {
    setBusy(true);
    setError(null);
    try {
      const item = (await call('items.get', { id: line.id })) as Item;
      // Le montant des pièces est dans la base du suivi ; la ligne le garde dans la sienne (D-1151).
      const fields = Object.fromEntries(Object.entries(alignWithPiecesFields(line, cfg)).map(([k, v]) => [k, typeof v === 'number' ? writtenAmount(def, vat, item, v) : v]));
      await call('items.update', { id: item.id, rev: item.rev, fields });
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'CONFLICT') {
        setError(ALIGN_CONFLICT);
        onDone();
      } else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="small" data-finance="aligner-pieces">
      <Button size="sm" disabled={busy} onClick={() => void align()}>
        Reprendre le montant des pièces
      </Button>
      {error && <ErrorBanner error={{ message: error }} />}
    </div>
  );
}
