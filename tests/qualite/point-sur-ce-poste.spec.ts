/**
 * Chantier Q — point de synchronisation **hébergé par l'application** du poste A (UC-42, lot C6 du chantier O : écran
 * « Point sur ce poste »), utilisé de bout en bout par deux postes : A crée et démarre le point par l'écran (jeton
 * d'amorçage affiché une fois, coffre réel du poste), s'y inscrit ; B rejoint ; échange A → B ; A arrête le point :
 * B ne peut plus synchroniser, rien n'est perdu ; A le redémarre (même adresse) : B envoie ce qu'il a fait entre-temps.
 * Prérequis : trousseau (`sh tests/qualite/avec-trousseau.sh point-sur-ce-poste`).
 */
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { api, apiRaw, createWorkspace, launchAvecCoffre, nav, sandbox, choisirCompte } from './aides';

type Run = { ok: boolean; sent: number; received: number; message: string };

test.beforeAll(() => {
  // Point construit dans `dist/point` par le script du chantier O (lecture seule, comme `tests/e2e/hosting.spec.ts`).
  execFileSync(process.execPath, ['scripts/build-point.mjs'], { stdio: 'pipe' });
});

test('point hébergé par l’application de A : création par l’écran, deux postes, arrêt sans perte, redémarrage à la même adresse', async () => {
  test.setTimeout(300_000);
  const sA = sandbox();
  const sB = sandbox();
  const A = await launchAvecCoffre(sA);
  const B = await launchAvecCoffre(sB).catch(async (e: unknown) => {
    await A.close();
    throw e;
  });
  try {
    const pa = A.page;
    const pb = B.page;
    await createWorkspace(pa, sA, 'Équipe hébergée', 'Camille');
    const project = await api<{ id: string }>(pa, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await api<{ currentAccount: { id: string } }>(pa, 'access.enableTeam', { confirm: true })).currentAccount;
    const lou = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Lou' });
    const rw = await api<{ id: string }>(pa, 'access.createRole', { name: 'Responsable', fromPreset: 'responsable-projet' });
    await api(pa, 'access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'project', projectId: project.id } });

    // 1. A crée et démarre le point par l'écran « Point sur ce poste » ; jeton d'amorçage affiché une fois.
    //    Les confirmations de l'écran (« Démarrer le point », étape 5) sont la fenêtre de l'application (W4-4) : aucune
    //    boîte du système ne doit s'ouvrir.
    pa.on('dialog', (d) => {
      throw new Error(`boîte du système inattendue : ${d.message()}`);
    });
    await nav(pa).getByRole('button', { name: 'Point sur ce poste', exact: true }).click();
    await pa.getByLabel('Dossier du point').fill(join(sA.root, 'point'));
    // Confirmation explicite d'hébergement (O-L6) : sans elle « Créer et démarrer le point » reste désactivé.
    await pa.getByRole('checkbox', { name: 'Je confirme que ce poste hébergera les données de l’équipe sous ma responsabilité.' }).check();
    await pa.getByRole('button', { name: 'Créer et démarrer le point' }).click();
    const tokenCard = pa.getByRole('region', { name: 'Jeton d’amorçage du point' });
    await expect(tokenCard).toBeVisible({ timeout: 60_000 });
    const boot = await tokenCard.getByLabel('Jeton d’amorçage').inputValue();
    await tokenCard.getByRole('button', { name: 'J’ai noté le jeton' }).click();
    const status = await api<{ state: string; point: { url?: string } | null; bootstrapToken: string }>(pa, 'hosting.localStatus', undefined);
    console.log('Point de A :', JSON.stringify(status));
    const url = /http:\/\/127\.0\.0\.1:\d+/.exec(JSON.stringify(status))![0];
    expect(status.bootstrapToken).toBe('present');

    // 2. A s'inscrit à son propre point ; B rejoint sous Lou.
    await api(pa, 'sync.configure', { url, profile: 'poste' });
    const tokA = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: camille.id, bootstrapToken: boot });
    await api(pa, 'sync.setToken', { token: tokA.token });
    await api(pa, 'sync.register', undefined);
    const tokLou = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: lou.id, bootstrapToken: boot });
    await api(pb, 'sync.join', { url, profile: 'poste', token: tokLou.token, directory: join(sB.workspaces, 'Équipe hébergée') });
    await choisirCompte(pb, lou.id);

    // 3. Échange A → B.
    await api(pa, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Créée sur A' });
    expect(await api<Run>(pa, 'sync.syncNow', undefined)).toMatchObject({ ok: true, sent: 1 });
    expect(await api<Run>(pb, 'sync.syncNow', undefined)).toMatchObject({ ok: true, received: 1 });

    // 4. A arrête le point (écran) ; B travaille et ne peut pas synchroniser ; rien n'est perdu.
    await pa.getByRole('button', { name: 'Arrêter le point' }).click();
    await expect(pa.getByText('arrêté', { exact: true })).toBeVisible({ timeout: 20_000 });
    await api(pb, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Créée sur B pendant l’arrêt' });
    const coupe = await api<Run>(pb, 'sync.syncNow', undefined);
    console.log('B pendant l’arrêt :', JSON.stringify(coupe));
    expect(coupe.ok).toBe(false);
    expect((await api<{ counts: { pending: number } }>(pb, 'sync.journal', {})).counts.pending).toBe(1);

    // 5. A redémarre le point (écran) à la même adresse ; B envoie, A reçoit.
    await pa.getByRole('button', { name: 'Démarrer le point' }).click();
    const demarrer = pa.getByRole('dialog', { name: 'Démarrer le point ?' });
    await expect(demarrer).toBeVisible();
    await demarrer.getByRole('button', { name: 'Démarrer le point' }).click();
    await expect(pa.getByText('en marche', { exact: true })).toBeVisible({ timeout: 60_000 });
    expect(JSON.stringify(await api(pa, 'hosting.localStatus', undefined))).toContain(url);
    expect(await api<Run>(pb, 'sync.syncNow', undefined)).toMatchObject({ ok: true, sent: 1 });
    expect(await api<Run>(pa, 'sync.syncNow', undefined)).toMatchObject({ ok: true, received: 1 });
    const titres = (await api<{ title: string }[]>(pa, 'items.list', { projectId: project.id })).map((i) => i.title).sort();
    expect(titres).toEqual(['Créée sur A', 'Créée sur B pendant l’arrêt']);
    // Le jeton d'amorçage n'est jamais réaffiché.
    expect(await apiRaw(pa, 'hosting.localStatus', undefined).then((r) => JSON.stringify(r))).not.toContain(boot);
  } finally {
    await A.close();
    await B.close();
  }
});
