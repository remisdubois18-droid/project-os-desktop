/** Mode équipe, dossier partagé qui coupe (D-534, D-490) : à chaque accès au disque, et serveur muet à chaque geste. */
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import { sharedFolders } from '../../src/backend/shared/folders';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { TEMP_SUFFIX } from '../../src/backend/util/temp-files';
import type { GestureName } from '../../src/backend/shared/gestures';
import { DossierEquipe, jamais, lots, textes } from '../helpers/equipe-dossier';
import { partage, retablirPartage } from '../helpers/partage-coupe';
import { PartageMuet } from '../helpers/partage-muet';

let e: DossierEquipe;
let muet: PartageMuet;
const regles = { ...SHARED_FOLDER_RULES };

beforeEach(async () => {
  e = new DossierEquipe();
  TEST_SERVERS.push(e.partage);
  muet = new PartageMuet(e.partage);
  sharedFolders.useProgram(muet.launch);
  await sharedFolders.ask(e.partage, e.partage, 'openTeamFolder', { folder: e.partage, create: e.teamId });
});
afterEach(() => {
  Object.assign(SHARED_FOLDER_RULES, regles);
  retablirPartage();
  muet.retire();
  TEST_SERVERS.length = 0;
  e.retire();
});

/** Une séance complète d'un ordinateur ; chaque étape peut être rejouée. */
async function seance(a: ReturnType<DossierEquipe['poste']>): Promise<void> {
  await a.transport.append('team', 1, lots(1, 2), jamais);
  await a.transport.append('team', 3, lots(3, 4), jamais);
  await a.transport.putBlob({ scope: 'team', kind: 'file', name: 'contenu' }, lots(1, 1)[0]!, jamais);
  await a.transport.acknowledge({ team: {} }, jamais);
}
async function verifier(a: ReturnType<DossierEquipe['poste']>): Promise<void> {
  const b = e.poste();
  expect(await b.transport.heads(jamais)).toMatchObject([{ deviceId: a.deviceId, seq: 4 }]);
  expect(textes(await b.transport.read({ scope: 'team', deviceId: a.deviceId, from: 1, to: 4 }, jamais))).toEqual(textes(lots(1, 4)));
  expect(textes([(await b.transport.getBlob({ scope: 'team', kind: 'file', name: 'contenu' }, jamais))!])).toEqual(textes(lots(1, 1)));
}

it('coupure franche à chaque accès au disque : refus dit, puis tout repart sans perte, sans double, sans reste', async () => {
  partage.racine = e.partage;
  const temoin = e.poste();
  partage.appels = [];
  await seance(temoin);
  const total = partage.appels.length;
  expect(partage.directs).toEqual([]);
  expect(total).toBeGreaterThan(50);
  partage.racine = '';
  e.retire();
  for (let n = 1; n <= total; n++) {
    TEST_SERVERS.length = 0;
    e = new DossierEquipe();
    TEST_SERVERS.push(e.partage);
    await sharedFolders.ask(e.partage, e.partage, 'openTeamFolder', { folder: e.partage, create: e.teamId });
    const a = e.poste();
    Object.assign(partage, { racine: e.partage, appels: [], coupe: false, coupeAu: n });
    const refus = await seance(a).then(() => null, (err: unknown) => err);
    // Seul le retrait d'un provisoire, ou un relevé facultatif, peut échouer sans être dit.
    if (refus !== null) expect(refus, `accès ${n}`).toMatchObject({ why: 'location' });
    Object.assign(partage, { coupe: false, coupeAu: 0 });
    // Une fois sur deux, l'application a été relancée entre-temps.
    await seance(n % 2 === 0 ? a : e.poste(a.deviceId));
    await verifier(a);
    expect(e.fichiers().filter((f) => f.endsWith(TEMP_SUFFIX)), `accès ${n}`).toEqual([]);
    partage.racine = '';
    e.retire();
  }
}, 120_000);

const GESTES: GestureName[] = ['readTeamSheets', 'listTeamDirs', 'placeTeamFile', 'writeTeamSheet'];
it.each(GESTES.flatMap((geste) => [[geste, false], [geste, true]] as const))('serveur muet à « %s » (l’ordre aboutit quand même : %s) : refus dit, puis tout repart', async (geste, faitQuandMeme) => {
  Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0 });
  muet.attenteCourte(60);
  const a = e.poste();
  muet.muetA = geste;
  muet.faitQuandMeme = faitQuandMeme;
  await expect(seance(a)).rejects.toMatchObject({ reason: 'away', why: 'noAnswer' });
  muet.muetA = null;
  await muet.revenu();
  await seance(a);
  await verifier(a);
});

it('abandon demandé : le geste rend la main avec la raison, la file des écritures continue', async () => {
  const a = e.poste();
  const abandon = new AbortController();
  let laisser = (): void => undefined;
  muet.retenu = { geste: 'placeTeamFile', quand: new Promise((fait) => (laisser = fait)) };
  const envoi = a.transport.append('team', 1, lots(1, 2), abandon.signal);
  await vi.waitFor(() => expect(muet.gestes).toContain('placeTeamFile'));
  abandon.abort(new Error('fermeture'));
  await expect(envoi).rejects.toThrow('fermeture');
  muet.retenu = null;
  laisser();
  await seance(a);
  await verifier(a);
});

it('fichier refusé par le serveur : dit « tenu » ou « pas le droit d’écrire »', async () => {
  const a = e.poste();
  muet.refus = (geste) => geste === 'placeTeamFile';
  await expect(seance(a)).rejects.toMatchObject({ why: 'busy' });
  muet.codeRefus = 'EACCES';
  await expect(seance(a)).rejects.toMatchObject({ why: 'noWrite' });
  muet.codeRefus = 'ENOSPC';
  await expect(seance(a)).rejects.toMatchObject({ why: 'full' });
  muet.refus = null;
  await seance(a);
  await verifier(a);
});

it('trois ordinateurs, envois coupés au hasard : chacun lit la même suite de tous', async () => {
  const postes = [e.poste(), e.poste(), e.poste()];
  const portees = ['team', `project.${randomUUID()}.${randomUUID()}`];
  let graine = 7;
  const hasard = () => (graine = (graine * 48_271) % 2_147_483_647) / 2_147_483_647;
  let coupures = 0;
  let refus = 0;
  partage.racine = e.partage;
  await Promise.all(postes.map(async (p, i) => {
    for (const scope of portees) {
      for (let depose = 0; depose < 40; ) {
        const n = Math.min(40 - depose, 1 + Math.floor(hasard() * 6));
        try {
          await p.transport.append(scope, depose + 1, lots(depose + 1, depose + n, `${i}`), jamais);
          depose += n;
        } catch (err) {
          expect(err).toMatchObject({ why: 'location' });
          refus += 1;
          Object.assign(partage, { coupe: false, coupeAu: 0 });
        }
        if (coupures < 60 && partage.coupeAu === 0) {
          coupures += 1;
          Object.assign(partage, { appels: [], coupeAu: 1 + Math.floor(hasard() * 120) });
        }
      }
    }
  }));
  Object.assign(partage, { coupe: false, coupeAu: 0 });
  expect(refus).toBeGreaterThan(30);
  // Chacun remet sa fiche à jour à son passage suivant, puis tous voient tout.
  for (const p of postes) await p.transport.heads(jamais);
  for (const p of postes) {
    expect(await p.transport.heads(jamais)).toHaveLength(6);
    for (const scope of portees) for (const [i, de] of postes.entries()) {
      expect(textes(await p.transport.read({ scope, deviceId: de.deviceId, from: 1, to: 99 }, jamais))).toEqual(textes(lots(1, 40, `${i}`)));
    }
  }
}, 60_000);
