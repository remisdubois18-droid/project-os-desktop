/**
 * Chantier Q — variante L7/N4 : réinscription d'un poste après **perte de son nœud au point** (nœud retiré de
 * `jetons-des-comptes.json`, relu à chaque requête — sortie du poste vue du point, sans arrêt ni redémarrage).
 * Contrat lu dans `src/backend/modules/sync/service.ts` (`register`) et `src/backend/sync-server/authority.ts` :
 *  - envoi du nœud perdu : refus du point `FORBIDDEN` « Nœud non attribué à ce compte par ce point : inscrivez ce
 *    poste. », opération passée « refusée » au journal (définitif) ;
 *  - réinscription d'un poste déjà inscrit : `VALIDATION` locale « Confirmez la réinscription. » tant que
 *    `confirm:true` n'est pas donné (jamais de nouveau nœud en silence) ;
 *  - réinscription sous un AUTRE compte choisi : refus `FORBIDDEN` du point (« le jeton … appartient au compte « Lou »… »),
 *    aucun nœud attribué ;
 *  - réinscription confirmée sous le bon compte : NOUVEAU nœud ; les opérations en attente passent « ancien nœud »,
 *    renvoyables seulement sur demande (`sync.syncNow { resend }`), jamais en silence.
 * Prérequis : coffre du poste (Windows : DPAPI natif ; Linux : trousseau — `sh tests/qualite/avec-trousseau.sh reinscription-poste`).
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { api, apiRaw, equipeDeuxPostes } from './aides';

type Run = { ok: boolean; message: string; sent: number; refused: number; received: number };
type Status = { node: { state: string; node: string | null } };
type Journal = {
  counts: { pending: number; refused: number; local: number };
  entries: { id: string; method: string; state: string; reason: string | null; resendable: boolean; error: { code: string; message: string } | null }[];
};
type Brut = { ok: boolean; code?: string; message?: string; data?: unknown };
type Jetons = { tokens: unknown[]; nodes: { node: string; accountId: string; registeredAt: string }[] };

const sync = (p: Page, resend: string[] = []) => api<Run>(p, 'sync.syncNow', { resend });
const journal = (p: Page) => api<Journal>(p, 'sync.journal', {});
const entry = async (p: Page, createdId: string) => (await api<{ id: string; state: string }>(p, 'sync.operationState', { createdId })).id;

test('N4 perte du nœud au point puis réinscription : confirm exigé, autre compte refusé, nouveau nœud et « ancien nœud » renvoyé sur demande', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({}, async ({ pa, pb, project, lou, obs, point }) => {
    const n1 = (await api<Status>(pb, 'sync.status', undefined)).node.node;
    expect(n1).not.toBeNull();

    // 0. Une opération de B est « refusée » par le point quand son nœud n'y est plus attribué (preuve de la perte).
    const sacrifiee = await api<{ id: string }>(pb, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Refusée après perte du nœud' });
    // Perte du nœud côté point : retiré du fichier des jetons/nœuds (relu à chaque requête ; rien d'autre ne change).
    const jetons = join(point.dir, 'donnees', 'jetons-des-comptes.json');
    const f = JSON.parse(readFileSync(jetons, 'utf8')) as Jetons;
    const avant = f.nodes.length;
    f.nodes = f.nodes.filter((n) => n.node !== n1);
    expect(f.nodes.length).toBe(avant - 1);
    writeFileSync(jetons, JSON.stringify(f, null, 2));

    const perdu = await sync(pb);
    console.log('Synchronisation de B après perte du nœud au point :', JSON.stringify(perdu));
    expect(perdu).toMatchObject({ ok: true, refused: 1, sent: 0 });
    const opSacrifiee = await entry(pb, sacrifiee.id);
    const refus = (await journal(pb)).entries.find((e) => e.id === opSacrifiee);
    console.log('Opération refusée au journal de B :', JSON.stringify(refus));
    expect(refus?.error?.code).toBe('FORBIDDEN');
    expect(refus?.error?.message).toContain('inscrivez ce poste');
    // Refus définitif : jamais renvoyable (`resendable` vise « ancien nœud »/« non inscrit », pas « refusé »).
    expect(refus?.resendable).toBe(false);

    // 1. B écrit encore (son coffre garde le nœud perdu) : l'opération reste en attente sous l'ancien nœud.
    const gardee = await api<{ id: string }>(pb, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Écrite sous le nœud perdu' });
    const opGardee = await entry(pb, gardee.id);
    expect((await journal(pb)).counts.pending).toBe(1);

    // 2. Réinscription SANS confirmation : refusée localement, aucun appel au point, message exact du contrat.
    const sansConfirm = await apiRaw(pb, 'sync.register', undefined);
    console.log('Réinscription sans confirmation :', JSON.stringify(sansConfirm));
    expect(sansConfirm).toMatchObject({ ok: false, code: 'VALIDATION' });
    expect(sansConfirm.message).toContain(`Ce poste est déjà inscrit au point (nœud ${n1})`);
    expect(sansConfirm.message).toContain('Confirmez la réinscription');
    expect((await api<Status>(pb, 'sync.status', undefined)).node.node).toBe(n1);

    // 3. Réinscription confirmée sous un AUTRE compte (Obs) : refusée par le point, aucun nœud attribué.
    await api(pb, 'access.selectAccount', { accountId: obs.id });
    const autreCompte = await apiRaw(pb, 'sync.register', { confirm: true });
    console.log('Réinscription sous le compte Obs :', JSON.stringify(autreCompte));
    expect(autreCompte).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(autreCompte.message).toContain('appartient au compte « Lou »');
    expect(autreCompte.message).toContain('« Obs »');
    expect((await api<Status>(pb, 'sync.status', undefined)).node.node).toBe(n1);

    // 4. Réinscription confirmée sous le compte du jeton (Lou) : NOUVEAU nœud attribué.
    await api(pb, 'access.selectAccount', { accountId: lou.id });
    await api(pb, 'sync.register', { confirm: true });
    const n2 = (await api<Status>(pb, 'sync.status', undefined)).node.node;
    expect(n2).not.toBeNull();
    expect(n2).not.toBe(n1);
    console.log(`Nœuds : ${n1} → ${n2}`);

    // 5. L'opération en attente passe « ancien nœud » : jamais renvoyée en silence.
    const run = await sync(pb);
    console.log('Synchronisation après réinscription :', JSON.stringify(run));
    expect(run).toMatchObject({ ok: true, sent: 0 });
    const ancienne = (await journal(pb)).entries.find((e) => e.id === opGardee);
    console.log('Opération passée « ancien nœud » :', JSON.stringify(ancienne));
    expect(ancienne).toMatchObject({ state: 'local', reason: 'old-node', resendable: true });

    // 6. Renvoi sur demande seulement : elle arrive enfin jusqu'à A.
    expect(await sync(pb, [opGardee])).toMatchObject({ ok: true, sent: 1 });
    expect(await sync(pa)).toMatchObject({ ok: true, received: 1 });
    expect((await api<{ title: string }[]>(pa, 'items.list', { projectId: project.id })).map((i) => i.title)).toContain('Écrite sous le nœud perdu');
    // Et le nouveau nœud écrit et synchronise normalement.
    await api(pb, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Écrite sous le nouveau nœud' });
    expect(await sync(pb)).toMatchObject({ ok: true, sent: 1 });
    expect(await sync(pa)).toMatchObject({ ok: true, received: 1 });
  });
});
