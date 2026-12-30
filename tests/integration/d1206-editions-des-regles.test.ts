/** D-1206 : une règle plus stricte ne vaut que pour la suite, et tous les ordinateurs, même entrés plus tard ou mis à jour après les autres, montrent la même chose. */
import { cpSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { JUDGED_BY_META } from '../../src/backend/modules/team/changes/catch-up';
import { RULES } from '../../src/core/team/editions';
import { admet, ana, dossier, env, equipeAssemblee, ordinateur, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

const COURANTE = RULES.edition;
const vide = { otherNames: [] as string[], contact: '', phone: '', email: '', address: '', notes: '' };
const fiches = async (o: Ordinateur) => (await o.call('suppliers.list', {})).suppliers.map((c) => `${c.name} ${c.phone}`).sort();
const aVerifier = async (o: Ordinateur): Promise<number> => (await o.call('team.review', {})).entries.length;

/** Cet ordinateur fait ceci avec la version d'avant. */
async function avant<T>(fn: () => Promise<T>): Promise<T> {
  RULES.edition = 1;
  try {
    return await fn();
  } finally {
    RULES.edition = COURANTE;
  }
}
/** L'application est mise à jour, puis rouverte. */
async function metAJour(o: Ordinateur): Promise<void> {
  o.s.db.run('UPDATE workspace_meta SET value = ? WHERE key = ?', '0.0.1', JUDGED_BY_META);
  await o.call('workspace.close');
  await o.demarre(false);
}

afterEach(() => {
  RULES.edition = COURANTE;
});

describe('avec une équipe d’avant', () => {
  // L'équipe s'ouvre sans départ des règles.
  equipeAssemblee(() => {
    RULES.edition = 1;
  });

  it('ce qui était accepté le reste, pour ceux qui étaient là comme pour qui arrive ; la suite suit la nouvelle règle', async () => {
    const { bo } = await avant(async () => {
      const r = await projetPartage();
      await r.bo.call('suppliers.add', { ...vide, name: 'Sud', phone: '01' });
      await tour(r.bo, ana);
      return r;
    });
    await metAJour(ana);
    await metAJour(bo);
    await tour(ana, bo, ana);
    const cleo = await ordinateur('Cleo');
    await admet(ana, cleo);
    await tour(ana, bo, cleo);
    for (const o of [ana, bo, cleo]) expect(await fiches(o)).toEqual(['Sud 01']);
    await expect(bo.call('suppliers.add', { ...vide, name: 'Est' })).rejects.toThrow('droit « Fournisseurs »');
    // Le départ des règles n'est pas un profil à donner.
    for (const o of [ana, bo, cleo]) expect((await o.equipe()).profiles.map((p) => p.name).join()).not.toContain('édition');
    expect([await aVerifier(ana), await aVerifier(bo), await aVerifier(cleo)]).toEqual([0, 0, 0]);
  }, 120_000);

  it('un ordinateur mis à jour après les autres finit par montrer la même chose, et le dit à son auteur', async () => {
    const { bo } = await avant(async () => {
      const r = await projetPartage();
      await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
      await tour(ana, r.bo);
      return r;
    });
    await metAJour(ana);
    await tour(ana);
    // Bo n'a pas encore mis à jour : sa version accepte ce que les autres refusent.
    await avant(async () => {
      const c = (await bo.call('suppliers.list', {})).suppliers[0]!;
      await bo.call('suppliers.update', { ...vide, id: c.id, rev: c.rev, name: c.name, phone: '02' });
      await tour(bo);
    });
    await tour(ana);
    expect(await fiches(ana)).toEqual(['Nord 01']);
    expect(await avant(() => fiches(bo))).toEqual(['Nord 02']);
    await metAJour(bo);
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) expect(await fiches(o)).toEqual(['Nord 01']);
    expect(await aVerifier(bo)).toBe(1);
  }, 120_000);

  it('un second administrateur dont la copie du dossier est en retard n’ôte rien à ce qui était accepté', async () => {
    const copie = join(env.root, 'copie-dan');
    mkdirSync(copie);
    /** Le dossier et sa copie synchronisée : chacun finit par avoir tout. */
    const synchronise = (): void => {
      const recent = (de: string, vers: string): boolean => statSync(de).isDirectory() || !existsSync(vers) || statSync(de).mtimeMs > statSync(vers).mtimeMs;
      for (const [de, vers] of [[dossier, copie], [copie, dossier]] as const) cpSync(de, vers, { recursive: true, preserveTimestamps: true, filter: recent });
    };
    const passe = async (...qui: Ordinateur[]): Promise<void> => {
      for (const o of qui) {
        await tour(o);
        synchronise();
      }
    };
    const { bo, dan } = await avant(async () => {
      const { bo } = await projetPartage();
      const dan = await ordinateur('Dan');
      const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Dan', personId: null, admin: true } });
      await passe(ana);
      await dan.call('team.join', { code, deviceLabel: 'Poste Dan', folderPath: copie });
      const echange = async (...qui: Ordinateur[]): Promise<void> => {
        for (const o of qui) {
          await o.echange();
          synchronise();
        }
      };
      await echange(dan, ana, dan);
      await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
      await echange(ana, dan, dan);
      await passe(bo, ana, dan);
      await dan.call('workspace.close');
      await bo.call('suppliers.add', { ...vide, name: 'Sud', phone: '01' });
      await tour(bo, ana);
      return { bo, dan };
    });
    for (const o of [ana, bo]) await metAJour(o);
    await tour(ana, bo, ana);
    // Dan rouvre avant que sa copie ne soit à jour : son ordinateur signe aussi un départ, sans la fiche de Bo.
    await dan.demarre(false);
    await metAJour(dan);
    await tour(dan);
    synchronise();
    await passe(ana, bo, dan, ana, bo, dan);
    for (const o of [ana, bo, dan]) expect(await fiches(o)).toEqual(['Sud 01']);
    expect(await aVerifier(bo)).toBe(0);
  }, 180_000);
});
