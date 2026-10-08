/**
 * Chantier Q — variante L7/N1 : coupure par **arrêt du processus** du point réel, et non par l'écran « Point sur ce
 * poste » (qui reste la voie S8 de `point-sur-ce-poste.spec.ts`). Pendant un scénario à deux postes : `point.stop()`
 * (fin du processus Node lancé par `startPoint`, arrêt attendu par `arreterProcessus`) ; la synchronisation échoue
 * côté B (« Point injoignable »), le travail fait pendant la coupure est gardé en attente ; un nouveau point est
 * relancé sur le MÊME dossier de données (`POS_SYNC_DATA`) et le MÊME port (`POS_SYNC_PORT` fixe) : même adresse,
 * reprise sans perte (nœuds, jetons et opérations reçus conservés par le point).
 * Prérequis : coffre du poste (Windows : DPAPI natif ; Linux : trousseau — `sh tests/qualite/avec-trousseau.sh coupure-point`).
 */
import { expect, test, type Page } from '@playwright/test';
import { api, equipeDeuxPostes } from './aides';

type Run = { ok: boolean; message: string; sent: number; refused: number; received: number; receivedFailed: number };
type Journal = { counts: { pending: number } };
type Etat = { ok: boolean; message: string };
type Status = { point: { url: string } | null; token: string; node: { state: string; node: string | null } };

const sync = (p: Page) => api<Run>(p, 'sync.syncNow', undefined);

test('N1 coupure par arrêt du processus du point : sync KO et travail gardé pendant la coupure, reprise sans perte à la même adresse', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({}, async ({ pa, pb, project, point }) => {
    // 0. La liaison fonctionne avant la coupure : un objet de A arrive sur B.
    await api(pa, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Avant la coupure' });
    expect(await sync(pa)).toMatchObject({ ok: true, sent: 1 });
    expect(await sync(pb)).toMatchObject({ ok: true, received: 1 });
    const nodeAvant = await api<Status>(pb, 'sync.status', undefined);
    expect(nodeAvant.node.state).toBe('registered');

    // 1. Coupure : arrêt du PROCESSUS du point (ni écran, ni demande d'administration au point).
    await point.stop();

    // 2. Côté poste : injoignable annoncé, nœud conservé dans le coffre (inscription non perdue).
    const essai = await api<Etat>(pb, 'sync.test', undefined);
    console.log('Essai de connexion pendant la coupure :', JSON.stringify(essai));
    expect(essai.ok).toBe(false);
    expect(essai.message).toMatch(/injoignable/i);
    expect((await api<Status>(pb, 'sync.status', undefined)).node.state).toBe('registered');

    // 3. B travaille pendant la coupure : l'écriture reste locale, gardée « en attente », jamais perdue.
    await api(pb, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Pendant la coupure' });
    const coupe = await sync(pb);
    console.log('Synchronisation de B pendant la coupure :', JSON.stringify(coupe));
    expect(coupe.ok).toBe(false);
    expect(coupe.message).toMatch(/injoignable/i);
    expect((await api<Journal>(pb, 'sync.journal', {})).counts.pending).toBe(1);
    // A non plus ne joint pas le point.
    expect((await sync(pa)).ok).toBe(false);

    // 4. Reprise : un NOUVEAU point sur le MÊME dossier de données et le MÊME port — même adresse, état repris.
    await point.restart();
    const essaiApres = await api<Etat>(pb, 'sync.test', undefined);
    console.log('Essai de connexion après reprise :', JSON.stringify(essaiApres));
    expect(essaiApres.ok).toBe(true);
    // L'adresse configurée sur B est inchangée (même origine) : la liaison reprend sans reconfiguration.
    expect((await api<Status>(pb, 'sync.status', undefined)).point?.url).toBe(point.url);

    // 5. B envoie ce qu'il a fait pendant la coupure ; A le reçoit. Aucune réinscription : nœuds et jetons repris.
    const repriseB = await sync(pb);
    console.log('Synchronisation de B après reprise :', JSON.stringify(repriseB));
    expect(repriseB).toMatchObject({ ok: true, sent: 1 });
    expect(await sync(pa)).toMatchObject({ ok: true, received: 1 });
    const titres = (await api<{ title: string }[]>(pa, 'items.list', { projectId: project.id })).map((i) => i.title).sort();
    expect(titres).toEqual(['Avant la coupure', 'Pendant la coupure']);
    expect((await api<Journal>(pb, 'sync.journal', {})).counts.pending).toBe(0);
    // Le sens inverse fonctionne aussi : le point relancé sert les deux postes.
    await api(pa, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Après la reprise' });
    expect(await sync(pa)).toMatchObject({ ok: true, sent: 1 });
    expect(await sync(pb)).toMatchObject({ ok: true, received: 1 });
    expect((await api<{ title: string }[]>(pb, 'items.list', { projectId: project.id })).map((i) => i.title)).toContain('Après la reprise');
  });
});
