/**
 * D-386 (audit du 2026-12-16, FUN-N18) — « Procès-verbal » d'une campagne quand l'espace n'a pas encore le modèle fourni : le geste
 * prépare le modèle « Procès-verbal de recette » (comme « Créer un livrable… ») puis ouvre la fenêtre sur lui ; un refus de la
 * préparation est dit tel quel et la fenêtre ne s'ouvre pas ; jamais la note de cadrage proposée à la place.
 */
import { describe, expect, it, vi } from 'vitest';
import type { TemplateSummary } from '../../src/core/contracts/api/documents';
import type { Item, MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { PV_LIBRARY_KEY } from '../../src/core/quality/proces-verbal';
import { item } from '../fixtures/bao14/items';
import { methodePV } from '../fixtures/bao14/methode';

const { openProcesVerbal, PvPrepareError, PV_NOT_READY } = await import('../../src/renderer/features/quality/RecetteTab');

const def = methodePV();
const config = resolveQualityConfig(def).config!;
const docType = def.objectTypes.find((t) => t.traits.includes('document'))!.key;
const campaign: Item = item('c1', 'campagne', 'en_cours', {}, { ref: 'CP-1', title: 'Recette 1' });
const ctx = {
  project: { id: 'p1', status: 'active' } as Project,
  method: { key: def.key, version: def.version, definition: def } as unknown as MethodVersionRecord,
  items: [campaign],
};
const tpl = (id: string, originRef: string | null): TemplateSummary => ({ id, originRef, typeKey: docType, publishedVersion: 1 }) as unknown as TemplateSummary;
const cadrage = tpl('note', 'generique.note_cadrage v1');

function reader(lists: TemplateSummary[][]) {
  let n = 0;
  return vi.fn(async (method: string) => (method === 'documents.listTemplates' ? (lists[Math.min(n++, lists.length - 1)] ?? []) : null)) as never;
}

describe('FUN-N18 — modèle du procès-verbal préparé à la demande', () => {
  it('aucun modèle de procès-verbal : préparé, puis la fenêtre s’ouvre sur lui', async () => {
    const prepare = vi.fn(async () => ({ ok: true as const }));
    const generate = vi.fn();
    await openProcesVerbal({ ctx, config, campaign, read: reader([[cadrage], [cadrage, tpl('pv', `${PV_LIBRARY_KEY} v2`)]]), generate, prepare });
    expect(prepare).toHaveBeenCalledWith(docType);
    expect(generate).toHaveBeenCalledTimes(1);
    expect((generate.mock.calls[0]![0] as { templateId: string | null }).templateId).toBe('pv');
  });

  it('préparation refusée : la phrase du geste, aucune fenêtre', async () => {
    const generate = vi.fn();
    const p = openProcesVerbal({ ctx, config, campaign, read: reader([[cadrage]]), generate, prepare: async () => ({ ok: false as const, message: 'Droit refusé.' }) });
    await expect(p).rejects.toBeInstanceOf(PvPrepareError);
    await expect(p).rejects.toThrow('Droit refusé.');
    expect(generate).not.toHaveBeenCalled();
  });

  it('modèle déjà prêt : rien n’est préparé', async () => {
    const prepare = vi.fn(async () => ({ ok: true as const }));
    const generate = vi.fn();
    await openProcesVerbal({ ctx, config, campaign, read: reader([[cadrage, tpl('pv', `${PV_LIBRARY_KEY} v2`)]]), generate, prepare });
    expect(prepare).not.toHaveBeenCalled();
    expect((generate.mock.calls[0]![0] as { templateId: string | null }).templateId).toBe('pv');
  });

  it('préparation sans modèle publié ensuite : jamais la note de cadrage, la phrase « pas prêt »', async () => {
    const generate = vi.fn();
    const p = openProcesVerbal({ ctx, config, campaign, read: reader([[cadrage], [cadrage]]), generate, prepare: async () => ({ ok: true as const }) });
    await expect(p).rejects.toThrow(PV_NOT_READY);
    expect(generate).not.toHaveBeenCalled();
  });
});
