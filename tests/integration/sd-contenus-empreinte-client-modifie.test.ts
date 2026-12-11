/**
 * Correctif SD-CONTENUS-EMPREINTE (CH-299) — **mesure d'une limite hors de ce correctif** (rejeu et point, non corrigés
 * ici ; rendue en demande) : chaque attente **passe** et décrit l'état réel, qui n'est **pas voulu**.
 *
 * Un client modifié (compte Sacha : Alpha seulement, jamais lecteur de Beta, sans les octets) pousse directement au point
 * une opération `cardfile.add` en forme `fileRef` sur une carte d'Alpha, avec l'empreinte et la taille du fichier joint de
 * Beta. Le point l'accepte sans son contenu. Un poste honnête (O, compte Noor, qui lit Beta et dont le magasin tient ce
 * contenu) la reçoit, la rejoue — le rejeu pose les octets de Beta sous la carte d'Alpha — puis dépose le contenu au point
 * sous Alpha, où le compte de Sacha peut alors le lire.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { monde, OCTETS_JOINT, posteO, type Monde, type PosteO } from './sd-contenus-empreinte-monde';

let m: Monde;
let P: PosteO;
beforeAll(async () => {
  m = await monde();
  P = await posteO(m);
}, 120_000);
afterAll(async () => {
  await m?.fermer();
});

describe('SD-CONTENUS-EMPREINTE, limite mesurée : opération fileRef poussée au point par un client modifié', () => {
  it('état actuel, non voulu : acceptée sans contenu, posée par le rejeu d’un poste honnête, déposée sous Alpha, lisible par Sacha', async () => {
    // Poste de Sacha : joint honnêtement (nœud inscrit), puis une écriture ordinaire sert de gabarit d'opération.
    const jeton = await m.jeton(m.sacha.id);
    const { b: s } = await m.joindre('S', 'avant', jeton);
    await s.call('access.selectAccount', { accountId: m.sacha.id });
    expect(s.requireSession().db.all<{ name: string }>('SELECT name FROM projects ORDER BY name').map((r) => r.name)).toEqual(['Alpha']);
    await s.call('items.create', { projectId: m.alpha, typeKey: 'action', title: 'Gabarit' });
    const g = s.requireSession().db.get<{ account_id: string; account_name: string; hlc: string | null; at: string; node: string }>(`SELECT account_id, account_name, hlc, at, node FROM sync_ops ORDER BY rowid DESC LIMIT 1`)!;
    // Le « client modifié » : la même opération, réécrite en `cardfile.add` par empreinte, envoyée sans passer par le poste.
    const ref = { sha256: P.document.sha256, size: P.document.size, fileName: 'pris.txt' };
    const op = { id: newId(), method: 'cardfile.add', params: { itemId: P.carteAlpha.id, fileRef: ref, projectId: m.alpha }, createdIds: [newId()], baseRevs: {}, accountId: g.account_id, accountName: g.account_name, hlc: g.hlc, at: g.at, node: g.node };
    const envoi = await fetch(`${m.url}/v1/ops`, { method: 'POST', headers: { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' }, body: JSON.stringify({ node: g.node, ops: [op] }) });
    const reponse = JSON.stringify(await envoi.json());
    expect([envoi.status, reponse]).toEqual([200, expect.stringContaining('"status":"applied"')]);
    // Avant le cycle de O : le point ne sert pas ce contenu à Sacha (aucun projet lisible ne le tient).
    const lire = (): Promise<Response> => fetch(`${m.url}/v1/contents/${ref.sha256}?projectId=${m.alpha}`, { headers: { authorization: `Bearer ${jeton}` } });
    expect((await lire()).status).toBe(404);
    // Poste honnête O (Noor lit Beta, son magasin tient le contenu) : reçoit, rejoue, pose les octets de Beta sous Alpha.
    const avant = m.requetes().length;
    const bilan = await P.o.call('sync.syncNow');
    expect(bilan).toMatchObject({ ok: true });
    const posee = (await P.o.call('cardfile.list', { itemId: P.carteAlpha.id })).files.find((f) => f.fileName === 'pris.txt');
    expect(posee).toMatchObject({ state: 'available', size: ref.size });
    expect(readFileSync(posee!.absolutePath!, 'utf8')).toBe(OCTETS_JOINT);
    // Puis le dépose au point sous Alpha (ce cycle ou le suivant).
    await P.o.call('sync.syncNow');
    const depots = m.requetes().slice(avant).filter((r) => r.method === 'PUT' && r.url.includes(ref.sha256));
    expect(depots.map((r) => r.status)).toContain(200);
    // Le compte de Sacha lit alors les octets de Beta au point, sous Alpha.
    const lu = await lire();
    expect(lu.status).toBe(200);
    expect(await lu.text()).toBe(OCTETS_JOINT);
  });
});
