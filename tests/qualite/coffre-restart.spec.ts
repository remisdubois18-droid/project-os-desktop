/**
 * Chantier Q — variante L7/N2 : persistance du coffre du poste (DPAPI sous Windows, trousseau sous Linux) à travers
 * un **redémarrage complet** de l'application. `sync.setToken` écrit le jeton lié dans `secrets.json` du profil
 * (`userData`) via `safeStorage` ; l'application est fermée puis relancée avec le MÊME `userData` : l'inscription et
 * le jeton sont relus du coffre, `sync.test` et `syncNow` réussissent sans rien ressaisir. Le fichier sur disque est
 * inspecté : il ne contient ni le jeton ni le nœud en clair (valeurs chiffrées seulement).
 * Prérequis : coffre du poste (Windows : DPAPI natif ; Linux : trousseau — `sh tests/qualite/avec-trousseau.sh coffre-restart`).
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOOT, api, apiRaw, attendreFin, createWorkspace, espaceRouvert, launchAvecCoffre, sandbox, startPoint } from './aides';
import { archiveInitiale } from '../e2e/helpers/archive-initiale';

type Run = { ok: boolean; message: string; sent: number; received: number };
type Etat = { ok: boolean; message: string };
type Status = { point: { url: string } | null; token: string; node: { state: string; node: string | null } };

test('N2 jeton et nœud gardés par le coffre à travers un redémarrage complet (même userData), aucun secret en clair sur disque', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const pointDir = join(s.root, 'point');
  let point: Awaited<ReturnType<typeof startPoint>> | null = null;
  let session = await launchAvecCoffre(s);
  try {
    // 0. Espace d'équipe et point réel ; Camille s'inscrit : jeton + nœud écrits dans le coffre du poste.
    const p1 = session.page;
    await createWorkspace(p1, s, 'Coffre N2', 'Camille');
    const camille = (await api<{ currentAccount: { id: string } }>(p1, 'access.enableTeam', { confirm: true })).currentAccount;
    await api(p1, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const archive = join(pointDir, 'etat-initial.zip');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(pointDir, { recursive: true });
    await archiveInitiale(p1, archive);
    point = await startPoint(pointDir, archive);
    await api(p1, 'sync.configure', { url: point.url, profile: 'poste' });
    const tok = await api<{ token: string }>(p1, 'sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
    const stored = await apiRaw(p1, 'sync.setToken', { token: tok.token });
    test.skip(!stored.ok && stored.code === 'UNSUPPORTED', `coffre du poste indisponible (${stored.message}) : lancer par tests/qualite/avec-trousseau.sh`);
    await api(p1, 'sync.register', undefined);
    const avant = await api<Status>(p1, 'sync.status', undefined);
    expect(avant.token).toBe('ok');
    expect(avant.node.state).toBe('registered');
    const nodeAvant = avant.node.node;

    // 1. Le fichier du coffre sur disque : lisible, versionné, et AUCUN secret en clair (ni jeton, ni nœud).
    const coffre = join(s.userData, 'secrets.json');
    expect(existsSync(coffre)).toBe(true);
    const brut = readFileSync(coffre, 'utf8');
    const json = JSON.parse(brut) as { version: number; secrets: Record<string, string> };
    expect(json.version).toBe(1);
    expect(Object.keys(json.secrets).some((k) => k.startsWith('sync/point-'))).toBe(true);
    expect(Object.keys(json.secrets).some((k) => k.startsWith('sync/node-'))).toBe(true);
    expect(brut).not.toContain(tok.token);
    expect(brut).not.toContain(nodeAvant ?? '<aucun>');
    console.log('secrets.json :', Object.keys(json.secrets).join(', '), '— aucune valeur en clair');

    // 2. Fermeture COMPLÈTE de l'application : la fenêtre est fermée (`window-all-closed` → `app.quit()`) et la fin
    //    du processus est attendue — sortie propre, qui écrit aussi « Local State » (clé os_crypt du coffre ; un
    //    arrêt dur la perdrait et rendrait le chiffré indéchiffrable — vérifié par reproduction hors test).
    await p1.close();
    const sortie = await attendreFin(session.proc);
    console.log('Sortie applicative après fermeture de la fenêtre :', sortie);
    await session.close();
    session = await launchAvecCoffre(s);
    const p2 = session.page;
    await espaceRouvert(p2);
    await expect(p2.locator('.sidebar-ws-name')).toHaveText('Coffre N2');

    // 3. Jeton et nœud relus du coffre : liaison et inscription conservées, sans ressaisie.
    const apres = await api<Status>(p2, 'sync.status', undefined);
    expect(apres.token).toBe('ok');
    expect(apres.node.state).toBe('registered');
    expect(apres.node.node).toBe(nodeAvant);
    expect(apres.point?.url).toBe(point.url);
    const essai = await api<Etat>(p2, 'sync.test', undefined);
    console.log('Essai de connexion après redémarrage :', JSON.stringify(essai));
    expect(essai.ok).toBe(true);
    // Synchronisation complète : la liaison fonctionne de bout en bout après le redémarrage.
    const run = await api<Run>(p2, 'sync.syncNow', undefined);
    console.log('Synchronisation après redémarrage :', JSON.stringify(run));
    expect(run.ok).toBe(true);
  } finally {
    await session.close();
    await point?.stop();
  }
});
