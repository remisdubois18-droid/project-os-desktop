/**
 * RESTES-D281, relance 2 (UC-25) — ouverture du procès-verbal depuis `RecetteTab` (`openProcesVerbal`) : les listes laissées vides
 * viennent des correspondances de **toutes** les versions publiées du modèle proposé (une version ancienne, choisie dans la
 * fenêtre, ne rouvre pas la liste) ; une lecture du modèle refusée donne la phrase prudente. Tue la mutation « dernière version
 * seule ». Le lecteur est celui que reçoit l'écran (ici simulé) ; `useQuery` n'est pas utilisé par `openProcesVerbal`.
 */
import { describe, expect, it, vi } from 'vitest';
import type { TemplateDetail, TemplateSummary } from '../../src/core/contracts/api/documents';
import type { Item, MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { campaignRestriction } from '../../src/core/quality/proces-verbal';
import type { GenerateDocumentRequest, ProjectContext } from '../../src/renderer/features/types';
import { item } from '../fixtures/bao14/items';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';

vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, error: null, loading: true, reload: () => undefined }) }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }), ToastProvider: () => null }));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({ usePrefs: () => null }));

const { openProcesVerbal } = await import('../../src/renderer/features/quality/RecetteTab');

const def = methodePV();
const full = resolveQualityConfig(def).config!;
/** Le rôle « réserves » n'est pas déclaré : la recette ne limite pas ce type à une campagne. */
const config = { ...full, reserves: undefined };
const campaign = item('c1', 'campagne', 'en_cours', {}, { ref: 'CP-1', title: 'Recette 1' });
const items: Item[] = [campaign, item('r1', 'reserve', 'ouverte', { campagne: 'c1' }, { ref: 'RS-1' }), item('r2', 'reserve', 'ouverte', { campagne: 'c2' }, { ref: 'RS-2' })];
const ctx = {
  project: { id: 'p1', name: 'Projet', status: 'active', methodKey: def.key, methodVersion: def.version } as Project,
  method: { key: def.key, version: def.version, definition: def } as unknown as MethodVersionRecord,
  items,
  moduleData: {},
} as unknown as ProjectContext;

const templates = [{ id: 'tpl-pv', originRef: 'generique.pv_recette v1', typeKey: 'document', publishedVersion: 2 }] as unknown as TemplateSummary[];
const sansListe = PV_BINDINGS.filter((b) => b.kind !== 'list');
const detail = (versions: { version: number; status: string; bindings: unknown }[]) => ({ ...templates[0], publishedVersion: 2, versions }) as unknown as TemplateDetail;
const reader = (d: TemplateDetail | null) => (async (m: string) => (m === 'documents.listTemplates' ? templates : d)) as never;
const open = async (read: never): Promise<GenerateDocumentRequest> => {
  const generate = vi.fn();
  await openProcesVerbal({ ctx, config, campaign, read, generate });
  return generate.mock.calls[0]![0] as GenerateDocumentRequest;
};
const LISTE_VIDE = 'Liste « Réserves » laissée vide : la recette ne limite pas ce type à une campagne.';

describe('openProcesVerbal : les versions publiées du modèle', () => {
  it('v1 publiée avec une liste des réserves, v2 (la dernière) sans : la liste reste vide', async () => {
    const request = await open(reader(detail([{ version: 1, status: 'published', bindings: PV_BINDINGS }, { version: 2, status: 'published', bindings: sansListe }])));
    expect(request.templateId).toBe('tpl-pv');
    expect(request.restrictLists).toContainEqual({ typeKey: 'reserve', itemIds: [] });
    expect(request.restrictLists).toEqual([...campaignRestriction(def, config, items, 'c1'), { typeKey: 'reserve', itemIds: [] }]);
    expect(request.restrictNotes[0]).toBe('Listes limitées à la campagne « CP-1 — Recette 1 ».');
    expect(request.restrictNotes).toContain(LISTE_VIDE);
  });

  it('une version qui n’est pas publiée (brouillon) ne compte pas', async () => {
    const request = await open(reader(detail([{ version: 1, status: 'draft', bindings: PV_BINDINGS }, { version: 2, status: 'published', bindings: sansListe }])));
    expect(request.restrictLists.some((r) => r.typeKey === 'reserve')).toBe(false);
    expect(request.restrictNotes).not.toContain(LISTE_VIDE);
  });

  it('lecture du modèle refusée : la restriction de la campagne et la phrase prudente (une autre liste n’est pas limitée)', async () => {
    const request = await open(reader(null));
    expect(request.restrictLists).toEqual(campaignRestriction(def, config, items, 'c1'));
    expect(request.restrictNotes).toEqual(['Listes des exécutions, des cas de test et des anomalies limitées à la campagne « CP-1 — Recette 1 » ; une autre liste du modèle n’est pas limitée.']);
  });
});
