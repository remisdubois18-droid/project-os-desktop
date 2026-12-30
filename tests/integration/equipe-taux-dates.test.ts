/** D-1335, équipe assemblée : les changements dates d'un taux voyagent fermés avec lui, pour les seuls responsables du projet. */
import { describe, expect, it } from 'vitest';
import { acces, ajoute, quatre } from '../helpers/valeurs-fermees';
import { ana, equipeAssemblee, type Ordinateur, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();

const JANVIER = { from: '2027-01-01', amount: 618.34, currency: '€', unit: 'j' };
const dates = async (o: Ordinateur, projectId: string) => (await o.call('resources.project', { projectId })).rates.flatMap((r) => r.entries.map((e) => [e.amount, e.later]));
const garde = (o: Ordinateur): string =>
  o.s.db
    .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
    .map((t) => JSON.stringify(o.s.db.all(`SELECT * FROM "${t.name}"`)))
    .join('\n');

describe('un taux daté dans un projet partagé', () => {
  it('entre au partage, se lit et se change par un autre responsable, jamais par un membre, et reste à l’arrêt du partage', async () => {
    let marie = '';
    const { bo, cleo, dan, projet } = await quatre(async (id, action) => {
      marie = await ajoute(ana, 'Marie');
      await ana.call('resources.assign', { projectId: id, itemId: action, parts: [{ personId: marie, percent: 100 }] });
      await ana.call('resources.setRate', { personId: marie, amount: 453.77, currency: '€', unit: 'j', later: [JANVIER] });
    });
    expect(await dates(ana, projet)).toEqual([[453.77, [JANVIER]]]);
    await acces(projet, dan, 'Responsable');
    await tour(ana, bo, cleo, dan);
    await tour(ana, bo, cleo, dan);
    expect(await dates(dan, projet)).toEqual([[453.77, [JANVIER]]]);
    for (const o of [bo, cleo]) {
      expect(await dates(o, projet)).toEqual([]);
      expect(garde(o)).not.toContain('618.34');
    }

    const saMarie = (await dan.call('people.list', undefined)).people.find((p) => p.name === 'Marie')!.id;
    const juillet = { ...JANVIER, from: '2027-07-01', amount: 702.19 };
    await dan.call('resources.setRate', { projectId: projet, personId: saMarie, amount: 453.77, currency: '€', unit: 'j', later: [JANVIER, juillet] });
    await tour(dan, ana);
    expect(await dates(ana, projet)).toEqual([[453.77, [JANVIER, juillet]]]);
    // La liste d'Ana, elle, n'a pas bougé.
    expect(ana.s.db.all<{ later: string }>('SELECT later FROM resources_rates').map((r) => JSON.parse(r.later) as unknown)).toEqual([[JANVIER]]);

    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, dan);
    expect(dan.s.db.all<{ later: string }>('SELECT later FROM resources_rates').map((r) => JSON.parse(r.later) as unknown)).toEqual([[JANVIER, juillet]]);
  });

  it('le taux le plus long accepté se ferme et se lit chez un autre responsable', async () => {
    const { dan, projet } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await acces(projet, dan, 'Responsable');
    // Devise et unité qui changent à chaque fois, écrites sur trois octets par signe : le contrat en refuse un de plus.
    const long = (n: number) => Array.from({ length: n }, (_, i) => ({ from: `${2001 + i}-01-01`, amount: 999_999_999.99, currency: '元'.repeat(8), unit: (i % 2 ? '日' : '時').repeat(20) }));
    const fixe = (n: number) => ana.call('resources.setRate', { projectId: projet, personId: marie, amount: 999_999_999.98, currency: '元'.repeat(8), unit: '月'.repeat(20), later: long(n) });
    let n = 24;
    for (; n > 0; n -= 1) {
      const kept = await fixe(n).then(() => true, (e: { code?: string }) => (expect(e.code).toBe('VALIDATION'), false));
      if (kept) break;
    }
    expect(n).toBeGreaterThan(3);
    await tour(ana, dan);
    await tour(ana, dan);
    expect(await dates(dan, projet)).toEqual([[999_999_999.98, long(n)]]);
  });
});
