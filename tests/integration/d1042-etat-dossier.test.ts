/** État du dossier partagé (D-1042) : ce qu'un administrateur lit, ordinateur par ordinateur. */
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SILENT_MS, teamHealth } from '../../src/backend/modules/team/transport/health';
import { teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import type { TeamHealthView, TeamMemberView } from '../../src/core/contracts/api/team';
import { ana, dossier, equipeAssemblee, membre, passage, projetPartage, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

describe('dans une équipe', () => {
  equipeAssemblee();
  const fichiersDe = (id: string) => readdirSync(join(dossier, '.project-os-equipe', id), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));

  it('la taille se mesure à la demande, par ordinateur, et un ordinateur retiré garde sa ligne', async () => {
    const { bo } = await projetPartage();
    expect((await ana.call('team.health', { measure: false })).measure).toBeNull();
    const vue = await ana.call('team.health', { measure: true });
    const taille = (id: string) => fichiersDe(id).reduce((n, f) => n + statSync(f).size, 0);
    for (const o of [ana, bo]) expect(vue.devices.find((d) => d.id === soi(o).device_id)!.bytes).toBe(taille(soi(o).device_id));
    expect(vue.measure!.bytes).toBe(taille(soi(ana).device_id) + taille(soi(bo).device_id));
    expect(vue).toMatchObject({ place: 'folder', expected: 0 });
    expect(vue.devices.map((d) => d.state)).toEqual(['ok', 'ok']);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await ana.echange();
    const apres = await ana.call('team.health', { measure: true });
    expect(apres.devices.find((d) => d.id === soi(bo).device_id)).toMatchObject({ removed: true, memberName: 'Bo', state: 'ok' });
  });

  it('dit quel ordinateur a envoyé avec une autre version (D-1206)', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
    await tour(bo, ana);
    const autres = async () => (await ana.call('team.health', { measure: false })).devices.filter((d) => d.otherVersionAt !== null).map((d) => d.memberName);
    expect(await autres()).toEqual([]);
    // Bo n'a jamais dit sa version : Project OS y est d'avant la 0.10.12 (D-1361). Et Ana passe à une version qui range une chose de plus.
    (teamExchangeOf(ana.s, ana.app.settings).same!.seen().versions as Map<string, string | null>).set(soi(bo).device_id, null);
    ana.s.db.run("INSERT INTO _migrations (id, module, description, applied_at, app_version) VALUES ('zz.essai', 'essai', 'essai', ?, '0')", ana.s.now());
    expect(await autres()).toEqual(['Bo']);
    expect((await ana.call('team.health', { measure: false })).devices.find((d) => !d.here)).toMatchObject({ version: null, update: 'there' });
  });

  it('dit la version de chacun, et qui doit mettre à jour (D-1361)', async () => {
    const { bo } = await projetPartage();
    const chez = async () => (await ana.call('team.health', { measure: false })).devices.map((d) => [d.memberName, d.version, d.update]);
    await tour(ana);
    expect(await chez()).toEqual(expect.arrayContaining([['Ana', '0.0.0-test', null], ['Bo', '0.0.0-test', null]]));
    const rouvre = async (o: Ordinateur, version: string) => {
      o.version = version;
      await o.call('workspace.close');
      await o.demarre(false);
    };
    await rouvre(ana, '0.10.13');
    await rouvre(bo, '0.10.12');
    await tour(bo, ana);
    expect(await chez()).toEqual([['Bo', '0.10.12', 'there'], ['Ana', '0.10.13', null]]);
    // Bo met à jour, plus loin qu'Ana.
    await rouvre(bo, '0.11.0');
    await tour(bo, ana);
    expect(await chez()).toEqual([['Bo', '0.11.0', 'here'], ['Ana', '0.10.13', null]]);
  });

  it('réservé aux administrateurs', async () => {
    const { bo } = await projetPartage();
    await expect(bo.call('team.health', { measure: false })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(bo.call('team.health', { measure: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('un envoi abîmé désigne son ordinateur, jusqu’à ce qu’il soit remis', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
    const avant = new Set(fichiersDe(soi(bo).device_id));
    await bo.echange();
    const lots = fichiersDe(soi(bo).device_id).filter((f) => !avant.has(f) && !f.endsWith('.json') && !f.includes('contenus'));
    expect(lots.length).toBeGreaterThan(0);
    for (const f of lots) writeFileSync(f, 'abîmé');
    await passage(ana);
    const vue = await ana.call('team.health', { measure: false });
    expect(vue.devices[0]).toMatchObject({ id: soi(bo).device_id, state: 'damaged' });
    await bo.call('workspace.close');
    await bo.demarre(false);
    await tour(bo, ana);
    expect((await ana.call('team.health', { measure: false })).devices.map((d) => d.state)).toEqual(['ok', 'ok']);
  });
});

describe('ordinateurs muets', () => {
  const NOW = Date.parse('2026-12-29T12:00:00.000Z');
  const ilYa = (ms: number) => new Date(NOW - ms).toISOString();
  const jour = 24 * 3600_000;
  const personne = (name: string, plus: Partial<TeamMemberView['devices'][number]>) => ({ id: name, name, devices: [{ id: `poste-${name}`, label: 'Portable', here: false, addedAt: ilYa(90 * jour), lastSeenAt: ilYa(jour), ...plus }] }) as unknown as TeamMemberView;
  const etat = { listDevices: () => [], listMembers: () => [] };
  const vu = (...members: TeamMemberView[]): TeamHealthView => teamHealth({ members }, etat, { place: 'folder', weights: { at: ilYa(0), of: new Map([['poste-Zoé', { total: 10, files: 4 }], ['inconnu', { total: 7, files: 0 }]]) }, damaged: new Set(), rereadAt: null, expected: 2 }, NOW, new Map(), { here: '0.10.12', versions: new Map(), compared: new Map(), differences: [] });

  it('muet, jamais vu, tout neuf, celui d’ici', () => {
    const h = vu(
      personne('Zoé', {}),
      personne('Yann', { lastSeenAt: ilYa(SILENT_MS) }),
      personne('Lou', { lastSeenAt: null }),
      personne('Neuf', { lastSeenAt: null, addedAt: ilYa(jour) }),
      personne('Moi', { here: true, lastSeenAt: null }),
    );
    expect(Object.fromEntries(h.devices.map((d) => [d.memberName ?? '?', d.state]))).toEqual({ Yann: 'silent', Lou: 'never', Zoé: 'ok', Neuf: 'ok', Moi: 'ok', '?': 'ok' });
    // À regarder d'abord ; un dossier inconnu à la fin.
    expect(h.devices.slice(0, 2).map((d) => d.memberName).sort()).toEqual(['Lou', 'Yann']);
    expect(h.devices.at(-1)).toMatchObject({ label: null, memberName: null, removed: true });
    expect(h.measure).toMatchObject({ bytes: 17, files: 4 });
  });
});
