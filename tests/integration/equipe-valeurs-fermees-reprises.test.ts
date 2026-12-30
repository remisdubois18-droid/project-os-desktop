/** Notes et taux fermés (D-544) : mise à jour d'une base, droits perdus hors ligne, valeurs parties d'elles-mêmes, fiches réunies. */
import { describe, expect, it } from 'vitest';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { admet, ana, equipeAssemblee, membre, ordinateur, Ordinateur, soi, tour } from '../helpers/equipe-assemblee';
import { LUN, MAR, NOTE, TAUX, idDe, ajoute, saisir, notes, taux, fixe, acces, quatre, ligne, triche, verrou, partage, restaure, listeTaux } from '../helpers/valeurs-fermees';

equipeAssemblee();

describe('mise à jour, droits perdus hors ligne, fiches réunies', () => {
  it('mise à jour : la vieille note de Bo ne remplace pas celle, plus récente, d’Ana', async () => {
    const { bo, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2);
    await tour(bo, ana, bo);
    // Base de Bo d'avant D-544 : sa note est seulement ici, aucune table fermée.
    teamChangesOf(bo.s).locally(() => bo.s.db.run("UPDATE timesheets_entries SET note = 'Vieille', updated_at = '2026-01-01T00:00:00.000Z'"));
    const migs = bo.s.db.all<{ id: string }>("SELECT id FROM _migrations WHERE id IN ('team.0901_sealed','resources.0003_project_rates')");
    expect(migs.length).toBe(2);
    for (const t of ['sealed_keys', 'sealed_notes', 'sealed_rates', 'team_shown_notes', 'team_drawn_keys', 'resources_project_rates']) {
      for (const g of bo.s.db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ?", t)) bo.s.db.run(`DROP TRIGGER "${g.name}"`);
      bo.s.db.run(`DROP TABLE ${t}`);
    }
    bo.s.db.run('ALTER TABLE resources_rates DROP COLUMN later');
    bo.s.db.run("DELETE FROM _migrations WHERE id IN ('team.0901_sealed','resources.0003_project_rates','resources.0004_dated_rates')");
    await bo.app.call('workspace.close');
    // Ana, déjà à jour, note ces heures aujourd'hui.
    await saisir(ana, projet, lui, item, LUN, 2, 'Récente');
    await tour(ana);
    await bo.demarre(false);
    expect(notes(bo)).toEqual(['Vieille']);
    await tour(bo, ana, bo, ana);
    expect([notes(ana), notes(bo)]).toEqual([['Récente'], ['Récente']]);
  });

  it('fusion et taux de liste changé pendant l’arrêt : entre à la reprise', async () => {
    const { bo, projet, item } = await quatre();
    const md = await ajoute(ana, 'M. Dupont');
    await ajoute(ana, 'Marie');
    await saisir(ana, projet, md, item, LUN, 2);
    await fixe(ana, projet, md, 400);
    await tour(ana, bo);
    await ana.call('team.unshareProject', { projectId: projet });
    await ana.call('people.merge', { keep: 'Marie', absorb: 'M. Dupont', confirmed: true });
    await ana.call('resources.setRate', { personId: await idDe(ana, 'Marie'), amount: 600, currency: '€', unit: 'j' });
    expect(await taux(ana, projet)).toEqual([600]);
    await ana.call('team.shareProject', await partage(projet, [bo, 'Tâches']));
    await tour(ana, bo, ana);
    expect(await taux(ana, projet)).toEqual([600]);
  });

  it('personne retirée de la liste, partage arrêté ensuite : son taux ne revient pas dans la liste', async () => {
    const { bo, projet } = await quatre();
    const md = await ajoute(ana, 'M. Dupont');
    const marie = await ajoute(ana, 'Marie');
    await fixe(ana, projet, md, 400);
    await fixe(ana, projet, marie, 500);
    await tour(ana, bo);
    await ana.call('people.remove', { id: md });
    await ana.call('team.unshareProject', { projectId: projet });
    expect(listeTaux(ana)).toEqual([500]);
  });

  it('fusion chez Ana, taux de la liste : Dan responsable le voit aussi pour ces heures', async () => {
    const { dan, projet, item } = await quatre();
    await acces(projet, dan, 'Responsable');
    await ajoute(ana, 'Marie');
    const md = await ajoute(ana, 'M. Dupont');
    await saisir(ana, projet, md, item, LUN, 2);
    await tour(ana, dan, ana);
    await ana.call('people.merge', { keep: 'Marie', absorb: 'M. Dupont', confirmed: true });
    await ana.call('resources.setRate', { personId: await idDe(ana, 'Marie'), amount: 500, currency: '€', unit: 'j' });
    await tour(ana, dan, ana, dan);
    expect(await taux(ana, projet)).toEqual([500]);
    const v = await dan.call('resources.project', { projectId: projet });
    const la = v.people.find((p) => p.name === 'M. Dupont')!;
    expect(v.rates.filter((r) => r.personId === la.personId).flatMap((r) => r.entries.map((e) => e.amount))).toEqual([500]);
  });

  it('heures retirées, puis d’autres saisies sans note depuis un ordinateur arrivé entre-temps : la vieille note ne revient pas', async () => {
    const { bo, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, 'Vieille');
    await tour(bo, ana, bo);
    await saisir(bo, projet, lui, item, LUN, 0);
    await tour(bo, ana);
    const second = await new Ordinateur(ana.env, 'Bo-bis').demarre();
    await admet(ana, second, false, (await membre(bo)).id);
    await tour(ana, bo, ana, second, bo, second);
    await saisir(second, projet, lui, item, LUN, 1);
    expect(notes(second)).toEqual([null]);
    await tour(second, ana, bo, second);
    expect([ana, bo, second].map(notes)).toEqual([[null], [null], [null]]);
  });

  it('notes d’heures retirées, personne retirée de la liste : effaçables', async () => {
    const { projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2, 'S3CRET');
    await tour(ana);
    await saisir(ana, projet, marie, item, LUN, 0);
    await tour(ana);
    const purge = await ana.call('people.remove', { id: marie }).then(() => 'ok', (e: unknown) => String(e));
    const efface = await ana.call('timesheets.erasePerson', { projectId: projet, personId: marie }).then(() => 'ok', (e: unknown) => String(e));
    expect({ purge, efface, reste: ana.s.db.all('SELECT shown FROM team_shown_notes') }).toEqual({ purge: 'ok', efface: 'ok', reste: [] });
  });

  it.each(['meme temps', 'avant'])('Dan restauré referme les notes des autres, rétrogradé (%s) : ni carte ni note', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, 'S3CRET-BO');
    await tour(bo, ana, dan);
    expect(notes(dan)).toEqual(['S3CRET-BO']);
    await restaure(dan, async () => {
      await saisir(dan, projet, lui, item, MAR, 1);
      await tour(dan);
    });
    await tour(dan);
    await tour(ana);
    // Dan referme de lui-même, sans avoir reçu la rétrogradation d'Ana, qui l'a déjà signée.
    await acces(projet, dan, 'Lecture');
    await dan.echange();
    await tour(ana, dan, ana, dan);
    const r = JSON.stringify(await dan.call('team.review', {}));
    expect(notes(dan).every((n) => n === null)).toBe(true);
    expect(r.includes('S3CRET-BO')).toBe(false);
  });

  it('Dan rétrogradé puis partage arrêté pendant qu’il est hors ligne : il ne garde pas les taux', async () => {
    const { dan, projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2);
    await fixe(ana, projet, marie, TAUX);
    await acces(projet, dan, 'Responsable');
    await tour(ana, dan, ana, dan);
    expect(await taux(dan, projet)).toEqual([TAUX]);
    await acces(projet, dan, 'Lecture');
    await tour(ana);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana);
    await tour(dan, dan);
    expect(listeTaux(dan)).toEqual([]);
  });

  it('dates trafiquées : tout converge, une saisie honnête suivante gagne', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(dan, projet, lui, item, LUN, 2, 'Un');
    await tour(dan, ana, bo);
    const brut = () => dan.s.db.get<{ sealed: string }>('SELECT sealed FROM sealed_notes')!.sealed.split('~')[0]!;
    const futur = `999999999999999:ffff:${soi(dan).device_id}`;
    for (const d of [futur, '', '000000000000000:0000:z']) {
      triche(dan, projet, ligne('update', 'sealed_notes', [projet, item, lui, LUN], { sealed: `${brut()}~${d}` }));
      await saisir(bo, projet, lui, item, LUN, 2, `Bo ${d.length}`);
      await tour(dan, bo, ana, dan, bo, ana);
      expect(new Set([ana, bo, dan].map((o) => notes(o)[0])).size, d).toBe(1);
      await saisir(bo, projet, lui, item, LUN, 2, `Après ${d.length}`);
      await tour(bo, ana, dan);
      expect([ana, bo, dan].map((o) => notes(o)[0]), d).toEqual([1, 2, 3].map(() => `Après ${d.length}`));
    }
  });

  it('note écrite coffre verrouillé, heures retirées par Ana au même moment', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, 'Une');
    await tour(bo, ana, dan, bo);
    const ouvre = verrou(bo);
    await saisir(bo, projet, lui, item, LUN, 3, 'Longue saisie');
    await saisir(ana, projet, lui, item, LUN, 0);
    await tour(ana);
    ouvre();
    await tour(bo, ana, dan, bo, ana);
    expect([ana, bo, dan].map((o) => o.s.db.all('SELECT quantity, note FROM timesheets_entries'))).toEqual([1, 2, 3].map(() => [{ quantity: 3, note: 'Longue saisie' }]));
  });

  it.each([['liste', false], ['projet', true]])('sans équipe : fusion puis taux saisi depuis (%s)', async (_n, avec) => {
    const seul = await ordinateur('Seul');
    await seul.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const projet = (await seul.call('projects.create', { name: 'Solo', code: 'SOLO', methodKey: 'exemple.simple_pilotage' })).id;
    const md = await ajoute(seul, 'M. Dupont');
    const marie = await ajoute(seul, 'Marie');
    await seul.call('resources.setRate', { personId: md, amount: 400, currency: '€', unit: 'j' });
    await seul.call('people.merge', { keep: 'Marie', absorb: 'M. Dupont', confirmed: true });
    await seul.call('resources.project', { projectId: projet });
    await seul.call('resources.person', { personId: marie, projectId: projet });
    await seul.call('resources.setRate', { personId: marie, amount: 600, currency: '€', unit: 'j', ...(avec ? { projectId: projet } : {}) });
    expect(listeTaux(seul)).toEqual([600]);
  });

  it.each(['Aucun', 'retiré'])('Dan sans accès (%s) puis partage arrêté, hors ligne', async (mode) => {
    const { bo, dan, projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2, NOTE);
    await fixe(ana, projet, marie, TAUX);
    await acces(projet, dan, 'Responsable');
    await tour(ana, dan, ana, dan, bo);
    if (mode === 'Aucun') await acces(projet, dan, 'Aucun');
    else await ana.call('team.removeMember', { memberId: (await membre(dan)).id });
    await tour(ana);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana);
    for (let i = 0; i < 2; i += 1) await dan.app.call('team.exchangeNow').catch(() => undefined);
    expect(listeTaux(dan)).toEqual([]);
  });

  it('partage arrêté, puis Dan retiré, appris ensemble : le taux qu’il gérait rejoint sa liste', async () => {
    const { bo, dan, projet, item } = await quatre();
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 2, NOTE);
    await fixe(ana, projet, marie, TAUX);
    await acces(projet, dan, 'Responsable');
    await tour(ana, dan, ana, dan, bo);
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana);
    await ana.call('team.removeMember', { memberId: (await membre(dan)).id });
    await tour(ana);
    for (let i = 0; i < 2; i += 1) await dan.app.call('team.exchangeNow').catch(() => undefined);
    expect(listeTaux(dan)).toEqual([TAUX]);
  });

  it.each(['retrait', 'deux taux'])('sans équipe : fusion puis %s depuis le projet', async (mode) => {
    const seul = await ordinateur('Seul');
    await seul.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const projet = (await seul.call('projects.create', { name: 'Solo', code: 'SOLO', methodKey: 'exemple.simple_pilotage' })).id;
    const md = await ajoute(seul, 'M. Dupont');
    const marie = await ajoute(seul, 'Marie');
    await seul.call('resources.setRate', { personId: md, amount: 400, currency: '€', unit: 'j' });
    if (mode !== 'retrait') await seul.call('resources.setRate', { personId: marie, amount: 300, currency: '€', unit: 'j' });
    await seul.call('people.merge', { keep: 'Marie', absorb: 'M. Dupont', confirmed: true });
    const amount = mode === 'retrait' ? null : 600;
    await seul.call('resources.setRate', { personId: marie, amount, currency: '€', unit: 'j', projectId: projet });
    expect(listeTaux(seul)).toEqual(amount === null ? [] : [600]);
  });

  it('taux de la liste entré de lui-même, refusé : Dan, plus responsable, ne reçoit pas de carte pour une saisie qu’il n’a pas faite', async () => {
    const { dan, projet, item } = await quatre();
    await acces(projet, dan, 'Responsable');
    await tour(ana, dan, ana, dan);
    const marie = await ajoute(ana, 'Marie');
    const saMarie = await ajoute(dan, 'Marie');
    await dan.call('resources.setRate', { personId: saMarie, amount: 300, currency: '€', unit: 'j' });
    await saisir(ana, projet, marie, item, LUN, 2);
    await tour(ana);
    await dan.echange();
    await acces(projet, dan, 'Lecture');
    await tour(ana, dan, ana, dan);
    const { entries } = await dan.call('team.review', {});
    expect(entries).toEqual([]);
  });

  it('note de 500 signes chez un lecteur, valeur illisible posée par qui gère, puis reprise', async () => {
    const { bo, dan, projet, item } = await quatre();
    const lui = await idDe(bo, 'Bo');
    await saisir(bo, projet, lui, item, LUN, 2, 'Bonne');
    await tour(bo, ana, dan);
    const faux = `0c0c0c0c-1111-4222-8333-444455556666.${Buffer.alloc(1532, 7).toString('base64')}`;
    triche(dan, projet, ligne('update', 'sealed_notes', [projet, item, lui, LUN], { sealed: faux }));
    await tour(dan, bo, ana, bo, ana);
    expect(notes(bo)).toEqual(notes(ana));
    await saisir(bo, projet, lui, item, LUN, 2, 'Refaite');
    await tour(bo, ana, dan);
    expect([ana, bo, dan].map(notes)).toEqual([['Refaite'], ['Refaite'], ['Refaite']]);
  });

  it('pliage : l’ordre d’arrivée ne change rien, dates égales, vides ou futures comprises', async () => {
    const { foldRow } = await import('../../src/backend/modules/team/changes/fold');
    const table = teamChangesOf(ana.s).catalog.byName.get('sealed_rates')!;
    const st = (n: number, d: string) => `${String(n).padStart(15, '0')}:0000:${d}`;
    const base = `0c0c0c0c-1111-4222-8333-444455556666.`;
    const dates = ['', st(1, 'a'), st(2, 'b'), st(9, 'z'), null];
   
    for (const x of dates) for (const y of dates) for (const z of dates) {
      const w = [[x, 'a'], [y, 'b'], [z, 'c']].map(([d, dev], i) => ({ kind: 'insert', deviceId: dev, seq: 1, stamp: st(i + 2, dev!), seen: {}, cleaning: false, cells: [{ column: 'project_id', value: 'p' }, { column: 'person_id', value: 'm' }, { column: 'sealed', value: `${base}${i}${d === null ? '' : `~${d}`}` }] }));
      const vus = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((o) => { const v = foldRow(table, o.map((i) => w[i]) as never, () => ''); return JSON.stringify([v.values.sealed, v.since.get('sealed'), v.conflicts]); });
      expect(new Set(vus).size).toBe(1);
    }
  });

  it('fiches réunies chez Ana ; Dan change le taux d’une seule fiche', async () => {
    const { dan, projet, item } = await quatre();
    await acces(projet, dan, 'Responsable');
    await ajoute(ana, 'Marie');
    const md = await ajoute(ana, 'M. Dupont');
    await saisir(ana, projet, md, item, LUN, 2);
    await tour(ana, dan, ana);
    await ana.call('people.merge', { keep: 'Marie', absorb: 'M. Dupont', confirmed: true });
    await fixe(ana, projet, await idDe(ana, 'Marie'), 500);
    await tour(ana, dan);
    await fixe(dan, projet, await idDe(dan, 'M. Dupont'), 700);
    await tour(dan, ana, dan, ana);
    expect(await taux(ana, projet)).toEqual([700]);
  });

  it('seule responsable, ordinateur restauré d’une copie plus ancienne : ses taux et ses notes d’après la copie se relisent, et durent', async () => {
    const { bo, dan, projet, item } = await quatre();
    await acces(projet, dan, 'Lecture');
    const marie = await ajoute(ana, 'Marie');
    await saisir(ana, projet, marie, item, LUN, 1, 'Avant la copie');
    await fixe(ana, projet, marie, 100);
    await tour(ana, bo, dan);
    await restaure(ana, async () => {
      await fixe(ana, projet, marie, 200);
      await saisir(ana, projet, marie, item, MAR, 1, 'Après la copie');
      await saisir(ana, projet, marie, item, LUN, 1, 'Changée après');
      await tour(ana, bo, dan);
    });
    const avant = soi(ana).device_id;
    await tour(ana, ana, bo, dan, ana, bo, dan, ana);
    expect(soi(ana).device_id).not.toBe(avant);
    const lu = async () => [await taux(ana, projet), notes(ana)];
    expect(await lu()).toEqual([[200], ['Changée après', 'Après la copie']]);
    // La clé est redonnée à l'identité neuve : l'ancienne ne sert plus.
    ana.coffre.delete(`team/device.${avant}`);
    await ana.app.call('workspace.close');
    await ana.demarre(false);
    await tour(ana, bo, dan, ana);
    expect(await lu()).toEqual([[200], ['Changée après', 'Après la copie']]);
    expect(notes(dan)).toEqual([null, null]);
  });
});
