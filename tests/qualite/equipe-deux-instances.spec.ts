/**
 * Chantier Q — vérification Linux du mode équipe (UC-42, `UC42.verif-deux-instances`, LIV-20260930-1540-Q) :
 * un point de synchronisation **réel** (processus séparé construit depuis `src/backend/sync-server/main.ts`, sources
 * jamais modifiées ; boucle locale, dossier temporaire) et **deux instances** de l'application Electron (deux dossiers
 * de données distincts ; la seconde rejoint l'équipe par `sync.join`, jamais par une copie de dossier, LK6-1).
 *
 * Exige un coffre du poste disponible : lancer par `sh tests/qualite/avec-trousseau.sh equipe-deux-instances`
 * (trousseau réel et jetable). Sans trousseau, le test est ignoré avec son motif (rien n'est simulé). Les instances
 * sont lancées sans le chargeur Electron de Playwright, qui impose `--password-store=basic` (voir `launchAvecCoffre`).
 *
 * `sync.join`, l'émission et la révocation des jetons sont appelés par le pont de l'interface (parcours préparé avant
 * l'écran « Rejoindre une équipe » du chantier P). Le reste passe par l'interface : création d'objets,
 * « Synchroniser maintenant », listes, arbitrage d'un conflit (« Garder la mienne »).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { BOOT, api, apiRaw, createWorkspace, equipeDeuxPostes, launchAvecCoffre, nav, sandbox, startPoint, choisirCompte, donnerLeDroitDInviter } from './aides';
import { ongletProjet } from '../e2e/helpers/onglets-projet';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { archiveInitiale } from '../e2e/helpers/archive-initiale';

/** « Synchroniser maintenant » depuis l'écran du point ; rend le message affiché. */
async function syncUi(page: Page): Promise<string> {
  await nav(page).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
  const shown = page.locator('p.banner[role="status"]').filter({ hasNotText: /horloge/i });
  const before = await shown.count();
  await page.getByRole('button', { name: 'Synchroniser maintenant' }).click();
  await expect(shown).toHaveCount(before === 0 ? 1 : before);
  return (await shown.last().textContent()) ?? '';
}

async function openActions(page: Page, project: string): Promise<void> {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: project }).first().click();
  await ongletProjet(page, 'Actions');
}

test('deux instances et un point réel : inscription, envoi, réception, concurrence, droits, révocation', async () => {
  test.setTimeout(300_000);
  const sA = sandbox();
  const sB = sandbox();
  const pointDir = join(sA.root, '..', `${basename(sA.root)}-point`);
  mkdirSync(pointDir, { recursive: true });
  let point: Awaited<ReturnType<typeof startPoint>> | null = null;
  const A = await launchAvecCoffre(sA);
  const B = await launchAvecCoffre(sB).catch(async (e: unknown) => {
    await A.close();
    throw e;
  });
  try {
    const pa = A.page;
    const pb = B.page;
    await createWorkspace(pa, sA, 'Équipe Q', 'Camille');

    // 1. Poste A : espace d'équipe, projet, comptes Lou (lecture et écriture sur Alpha) et Obs (observateur).
    const alpha = await api<{ id: string }>(pa, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await api<{ currentAccount: { id: string } }>(pa, 'access.enableTeam', { confirm: true })).currentAccount;
    const lou = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Lou' });
    const obs = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Obs' });
    const rw = await api<{ id: string }>(pa, 'access.createRole', { name: 'Lecture et écriture', fromPreset: 'responsable-projet' });
    const ro = await api<{ id: string }>(pa, 'access.createRole', { name: 'Lecture', fromPreset: 'observateur' });
    await api(pa, 'access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'project', projectId: alpha.id } });
    await api(pa, 'access.assign', { accountId: obs.id, roleId: ro.id, scope: { kind: 'project', projectId: alpha.id } });
    await donnerLeDroitDInviter(pa, lou.id);

    // 2. Point réel : état initial = sauvegarde de l'espace de A.
    const archive = join(pointDir, 'etat-initial.zip');
    await archiveInitiale(pa, archive);
    point = await startPoint(pointDir, archive);

    // 3. A s'inscrit avec le jeton de son compte (émis par le premier administrateur avec le jeton d'amorçage).
    await api(pa, 'sync.configure', { url: point.url, profile: 'poste' });
    const tokA = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
    const stored = await apiRaw(pa, 'sync.setToken', { token: tokA.token });
    test.skip(!stored.ok && stored.code === 'UNSUPPORTED', `coffre du poste indisponible (${stored.message}) : lancer par tests/qualite/avec-trousseau.sh`);
    expect(stored.ok).toBe(true);
    const regA = await api<{ node: { state: string } }>(pa, 'sync.register', undefined);
    expect(regA.node.state).toBe('registered');
    const tokLou = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });

    // 4. B rejoint l'équipe par l'état du point (dossier neuf, jamais une copie), puis choisit Lou.
    const joined = await api<{ node: string }>(pb, 'sync.join', { url: point.url, profile: 'poste', token: tokLou.token, directory: join(sB.workspaces, 'Équipe Q') });
    expect(joined.node).toBeTruthy();
    await choisirCompte(pb, lou.id);
    await pb.reload();
    await expect(pb.locator('.sidebar-ws-name')).toHaveText('Équipe Q');

    // 5. Modification sur A (interface) → visible sur B après synchronisation (interface).
    await openActions(pa, 'Alpha');
    await pa.getByRole('button', { name: '+ Action' }).click();
    await pa.getByRole('dialog').getByLabel('Titre').fill('Action de Camille');
    await pa.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
    await expect(pa.getByRole('dialog')).toBeHidden();
    console.log('Synchronisation A (écran) :', await syncUi(pa));
    console.log('Synchronisation B (écran) :', await syncUi(pb));
    await openActions(pb, 'Alpha');
    await expect(pb.locator('.view-list')).toContainText('Action de Camille');

    // 6. Modification sur B → visible sur A, écrite au nom de Lou.
    await pb.getByRole('button', { name: '+ Action' }).click();
    await pb.getByRole('dialog').getByLabel('Titre').fill('Action de Lou');
    await pb.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
    await expect(pb.getByRole('dialog')).toBeHidden();
    const runB = await api<{ ok: boolean; sent: number }>(pb, 'sync.syncNow', undefined);
    expect(runB).toMatchObject({ ok: true, sent: 1 });
    expect(await api<{ ok: boolean; received: number }>(pa, 'sync.syncNow', undefined)).toMatchObject({ ok: true, received: 1 });
    const itemsA = await api<{ id: string; title: string; rev: number }[]>(pa, 'items.list', { projectId: alpha.id });
    const louItem = itemsA.find((i) => i.title === 'Action de Lou')!;
    expect(louItem).toBeTruthy();
    const hist = await api<{ actorName: string }[]>(pa, 'history.list', { entityId: louItem.id, limit: 10 });
    expect(hist.every((e) => e.actorName === 'Lou')).toBe(true);

    // 7. Modification concurrente du même champ, hors synchronisation, puis A synchronise d'abord, B ensuite.
    const target = itemsA.find((i) => i.title === 'Action de Camille')!;
    const onB = await api<{ rev: number }>(pb, 'items.get', { id: target.id });
    await api(pa, 'items.update', { id: target.id, rev: target.rev, title: 'Titre de Camille (A)' });
    await api(pb, 'items.update', { id: target.id, rev: onB.rev, title: 'Titre de Lou (B)' });
    const c1 = await api<Record<string, unknown>>(pa, 'sync.syncNow', undefined);
    const c2 = await api<Record<string, unknown>>(pb, 'sync.syncNow', undefined);
    const c3 = await api<Record<string, unknown>>(pa, 'sync.syncNow', undefined);
    const titleA = (await api<{ title: string }>(pa, 'items.get', { id: target.id })).title;
    const titleB = (await api<{ title: string }>(pb, 'items.get', { id: target.id })).title;
    const journalB = await api<{ entries: { method: string; state: string; error?: { code: string } }[] }>(pb, 'sync.journal', {});
    type Conflict = { id: string; kind: string; state: string; fields: { key: string; base: unknown; mine: unknown; theirs: unknown }[] };
    const conflictsB = await api<Conflict[]>(pb, 'sync.conflicts', {});
    const histB = await api<{ actorName: string; changes?: unknown }[]>(pb, 'history.list', { entityId: target.id, limit: 20 });
    console.log('Concurrence :', JSON.stringify({ c1, c2, c3, titleA, titleB, conflictsB }, null, 1));
    // C4 (intégré dans `c893e7b`) : le point refuse l'opération de B (CONFLICT) ; B reçoit la valeur de A et garde un
    // conflit ouvert « même champ » avec les deux valeurs ; l'historique de B garde les deux. Aucune perte.
    expect(titleA).toBe('Titre de Camille (A)');
    expect(journalB.entries.some((e) => e.method === 'items.update' && e.state === 'refused' && e.error?.code === 'CONFLICT')).toBe(true);
    const conflict = conflictsB.find((x) => x.state === 'open' && x.kind === 'same-field')!;
    expect(conflict.fields).toEqual([{ key: 'title', base: 'Action de Camille', mine: 'Titre de Lou (B)', theirs: 'Titre de Camille (A)' }]);
    expect(JSON.stringify(histB)).toContain('Titre de Lou (B)');
    // Arbitrage sur B par l'écran « Point de synchronisation » (section « Conflits de synchronisation »,
    // `ConflictsSection.tsx`) : « Garder la mienne », puis synchronisation : les deux postes convergent.
    await nav(pb).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
    const card = pb.getByTestId('sync-conflict');
    await expect(card).toHaveCount(1);
    await expect(card.getByRole('table', { name: 'Valeurs en conflit' })).toContainText('Titre de Lou (B)');
    await expect(card.getByRole('table', { name: 'Valeurs en conflit' })).toContainText('Titre de Camille (A)');
    await card.getByRole('button', { name: 'Garder la mienne' }).click();
    await expect(pb.getByTestId('sync-conflict')).toHaveCount(0);
    expect(await api<{ ok: boolean; sent: number }>(pb, 'sync.syncNow', undefined)).toMatchObject({ ok: true, sent: 1 });
    expect(await api<{ ok: boolean; received: number }>(pa, 'sync.syncNow', undefined)).toMatchObject({ ok: true, received: 1 });
    expect((await api<{ title: string }>(pa, 'items.get', { id: target.id })).title).toBe('Titre de Lou (B)');
    expect((await api<{ title: string }>(pb, 'items.get', { id: target.id })).title).toBe('Titre de Lou (B)');
    expect((await api<Conflict[]>(pb, 'sync.conflicts', {})).filter((x) => x.state === 'open')).toEqual([]);

    // 8. Droits : sur B, le compte Obs (lecture) ne peut pas écrire.
    await choisirCompte(pb, obs.id);
    const denied = await apiRaw(pb, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Écrit par Obs' });
    expect(denied).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    await choisirCompte(pb, lou.id);

    // 9. Révocation du jeton de Lou (premier administrateur, depuis A) : B est refusé par le point ; rien n'est perdu.
    await api(pb, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Après révocation' });
    expect(await api<{ revoked: boolean }>(pa, 'sync.revokeAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).toMatchObject({ revoked: true });
    const refused = await api<{ ok: boolean; message: string }>(pb, 'sync.syncNow', undefined);
    expect(refused.ok).toBe(false);
    expect(refused.message).toMatch(/Jeton refusé/);
    expect((await api<{ counts: { pending: number } }>(pb, 'sync.journal', {})).counts.pending).toBeGreaterThanOrEqual(1);
    expect((await api<{ title: string }[]>(pb, 'items.list', { projectId: alpha.id })).map((i) => i.title)).toContain('Après révocation');
  } finally {
    await A.close();
    await B.close();
    await point?.stop();
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// COLLAB-S4-PREUVE (UC-42, UC-09, UC-19) — les cinq conflits à deux postes (A2, A3, A5, A6, RV1) sur l'application
// assemblée : deux instances Electron, un point séparé, trousseau réel. Les écritures concurrentes passent par le pont ;
// l'arbitrage passe par l'écran « Point de synchronisation » (section « Conflits de synchronisation »).
// ---------------------------------------------------------------------------------------------------------------------

function methodeARolesS4(): MethodDefinition {
  const d = structuredClone(phasesMethod);
  return {
    ...d,
    key: 'qualite.conflits',
    version: '1.0.0',
    name: 'Méthode à rôles (essai S4)',
    projectRoles: [
      { key: 'chef', label: 'Chef de projet' },
      { key: 'sponsor', label: 'Sponsor' },
    ],
  };
}

type Run = { ok: boolean; sent: number; received: number; refused: number; receivedFailed: number };
type Carte = { id: string; kind: string; state: string; fields: { key: string; base: unknown; mine: unknown; theirs: unknown }[]; choices: string[] };
type Ref = { number: number; label: string; snapshot: unknown; captured_at?: unknown; capturedAt?: unknown };

test('S4 conflits à deux postes : même note, même point, référence de base, rôle et compte — carte lisible, arbitrage, convergence', async ({}, testInfo) => {
  test.setTimeout(420_000);
  await equipeDeuxPostes({ methode: { key: 'qualite.conflits', version: '1.0.0', definition: methodeARolesS4() } }, async ({ pa, pb, project, camille, lou }) => {
    const sync = (p: Page) => api<Run>(p, 'sync.syncNow', undefined);
    const conflits = async (p: Page) => (await api<Carte[]>(p, 'sync.conflicts', {})).filter((c) => c.state === 'open');
    const capture = async (p: Page, nom: string) => {
      await nav(p).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
      await expect(p.getByTestId('sync-conflict').first()).toBeVisible();
      const chemin = testInfo.outputPath(`${nom}.png`);
      await p.getByTestId('sync-conflict').first().screenshot({ path: chemin });
      console.log(`Capture : ${chemin}`);
    };
    /** Arbitrage par l'écran : carte unique, texte attendu dans la carte, jamais d'identifiant brut. */
    const arbitrer = async (p: Page, nom: string, attendu: RegExp[], bouton: string | RegExp, saisie?: { libelle: string; valeur: string }) => {
      await capture(p, nom);
      const carte = p.getByTestId('sync-conflict');
      await expect(carte).toHaveCount(1);
      const texte = (await carte.innerText()).replace(/\s+/g, ' ');
      console.log(`Carte ${nom} : ${texte}`);
      for (const re of attendu) expect(texte).toMatch(re);
      // Tableau des valeurs et nom de l'objet : jamais d'identifiant ni de clé brute (le paragraphe de message du point
      // est contrôlé à part : QA-13).
      const lisible = (await carte.getByRole('table', { name: 'Valeurs en conflit' }).innerText()) + ' ' + (await carte.getByTestId('sync-conflict-entity').innerText());
      expect(lisible).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-|\bagenda\.|\broles\.|generalNotes|accountId/i);
      await carte.getByRole('button', { name: bouton }).click();
      if (saisie) {
        await carte.getByLabel(saisie.libelle).fill(saisie.valeur);
        await carte.getByRole('button', { name: 'Enregistrer et envoyer la valeur choisie' }).click();
      }
      await expect(p.getByTestId('sync-conflict')).toHaveCount(0);
    };
    const converger = async () => {
      await sync(pb);
      await sync(pa);
      await sync(pb);
    };

    // 0. Réunion d'Alpha avec deux points d'ordre du jour, synchronisée sur les deux postes.
    const reunion = (await api<{ meeting: { id: string } }>(pa, 'meetings.schedule', { projectId: project.id, title: 'Comité S4', date: '2026-11-09' })).meeting.id;
    const point1 = await api<{ id: string }>(pa, 'meetings.addAgendaPoint', { meetingId: reunion, title: 'Charge de Claire' });
    const point2 = await api<{ id: string }>(pa, 'meetings.addAgendaPoint', { meetingId: reunion, title: 'Budget' });
    await sync(pa);
    expect(await sync(pb)).toMatchObject({ ok: true, receivedFailed: 0 });
    const lire = (p: Page) => api<{ generalNotes?: string; agenda: { id: string; title: string; notes?: string }[] }>(p, 'meetings.get', { meetingId: reunion });

    // 1. A3 — même note générale : A écrit et synchronise, B (qui n'a pas tiré) écrit autre chose.
    await api(pa, 'meetings.updateNotes', { meetingId: reunion, generalNotes: 'Séance de Camille' });
    await sync(pa);
    await api(pb, 'meetings.updateNotes', { meetingId: reunion, generalNotes: 'Séance de Lou' });
    const r3 = await sync(pb);
    console.log('A3 B →', JSON.stringify(r3));
    expect(r3).toMatchObject({ ok: true, refused: 1 });
    expect((await lire(pb)).generalNotes).toBe('Séance de Camille'); // aligné sur le point ; la saisie de Lou reste dans la carte
    await arbitrer(pb, 'a3-notes', [/notes de la réunion/, /Séance de Lou/, /Séance de Camille/], /Saisir/, { libelle: 'Valeur choisie pour notes de la réunion', valeur: 'Séance arbitrée' });
    await converger();
    expect((await lire(pa)).generalNotes).toBe('Séance arbitrée');
    expect((await lire(pb)).generalNotes).toBe('Séance arbitrée');
    expect(await conflits(pa)).toEqual([]);
    expect(await conflits(pb)).toEqual([]);

    // 2. A2 — champs différents du même point : aucun conflit, les deux saisies conservées.
    await api(pa, 'meetings.updateAgendaPoint', { id: point1.id, title: 'Charge de Claire (A)' });
    await sync(pa);
    await api(pb, 'meetings.updateAgendaPoint', { id: point1.id, notes: 'Notes de Lou' });
    expect(await sync(pb)).toMatchObject({ ok: true, refused: 0 });
    await converger();
    for (const p of [pa, pb]) expect((await lire(p)).agenda.find((x) => x.id === point1.id)).toMatchObject({ title: 'Charge de Claire (A)', notes: 'Notes de Lou' });
    expect(await conflits(pb)).toEqual([]);

    // 2 bis. A2 — même champ du même point : conflit, « Prendre acte », convergence.
    await api(pa, 'meetings.updateAgendaPoint', { id: point2.id, notes: 'Budget vu par Camille' });
    await sync(pa);
    await api(pb, 'meetings.updateAgendaPoint', { id: point2.id, notes: 'Budget vu par Lou' });
    expect(await sync(pb)).toMatchObject({ ok: true, refused: 1 });
    await arbitrer(pb, 'a2-point', [/notes du point « Budget »/, /Budget vu par Lou/, /Budget vu par Camille/], /Prendre acte/);
    await converger();
    for (const p of [pa, pb]) expect((await lire(p)).agenda.find((x) => x.id === point2.id)?.notes).toBe('Budget vu par Camille');

    // 3. A6 — même personne, compte différent : conflit lisible (noms de comptes), convergence.
    await api(pa, 'phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Claire' });
    await sync(pa);
    await sync(pb);
    await api(pa, 'phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Claire', accountId: camille.id });
    await sync(pa);
    await api(pb, 'phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Claire', accountId: lou.id });
    expect(await sync(pb)).toMatchObject({ ok: true, refused: 1 });
    // Constat (QA-14) : Lou n'a pas la liste des comptes → la carte dit « un compte de l'espace » des deux côtés (lisible,
    // jamais un identifiant, mais les deux comptes ne se distinguent pas).
    console.log('access.accounts sur B (Lou) :', JSON.stringify(await apiRaw(pb, 'access.accounts', undefined)).slice(0, 160));
    await arbitrer(pb, 'a6-role', [/compte associé au rôle « chef »/, /un compte de l’espace/], /Prendre acte/);
    await converger();
    type Vue = { roles?: { key: string; person: string | null; accountId: string | null }[] };
    for (const p of [pa, pb]) expect((await api<Vue>(p, 'phases.overview', { projectId: project.id })).roles?.find((r) => r.key === 'chef')).toMatchObject({ person: 'Claire', accountId: camille.id });

    // 4. RV1 — A nomme un rôle, B un autre : aucun conflit, mêmes rôles partout.
    await api(pa, 'phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Claire', accountId: camille.id });
    await api(pa, 'phases.assignRole', { projectId: project.id, roleKey: 'sponsor', person: 'Dominique' });
    await sync(pa);
    await api(pb, 'phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Claire', accountId: camille.id });
    expect(await sync(pb)).toMatchObject({ ok: true, refused: 0 });
    await converger();
    expect(await conflits(pb)).toEqual([]);
    const rolesA = (await api<Vue>(pa, 'phases.overview', { projectId: project.id })).roles;
    expect((await api<Vue>(pb, 'phases.overview', { projectId: project.id })).roles).toEqual(rolesA);

    // 5. A5 — référence capturée sur A pendant qu'un jalon est planifié sur B : même référence partout.
    await api(pa, 'baselines.capture', { projectId: project.id, label: 'Référence S4' });
    await sync(pa);
    await api(pb, 'phases.plan', { projectId: project.id, phaseKey: 'cadrage', plannedEnd: '2026-12-16' });
    expect(await sync(pb)).toMatchObject({ ok: true, refused: 0, receivedFailed: 0 });
    await converger();
    // Le contenu de l'instantané n'est lu que par `baselines.compare` : jalons et budget « de la référence », objets
    // ajoutés/retirés/changés. `capturedAt` est exclu (L4 de la conception : l'heure peut différer d'une milliseconde).
    const vue = async (p: Page) => {
      const liste = await api<Ref[]>(p, 'baselines.list', { projectId: project.id });
      return Promise.all(
        liste.map(async (b) => {
          const c = await api<{ baseline: Ref & { itemCount: number }; milestones: unknown; milestonesCaptured: boolean; budget: unknown; added: unknown; removed: unknown; changed: unknown }>(p, 'baselines.compare', { projectId: project.id, baselineId: (b as Ref & { id: string }).id });
          return { number: c.baseline.number, label: c.baseline.label, itemCount: c.baseline.itemCount, milestonesCaptured: c.milestonesCaptured, milestones: c.milestones, budget: c.budget, added: c.added, removed: c.removed, changed: c.changed };
        }),
      );
    };
    const refA = await vue(pa);
    const refB = await vue(pb);
    console.log('Références A :', JSON.stringify(refA));
    console.log('Références B égales à A (numéro, libellé, instantané) :', JSON.stringify(refA) === JSON.stringify(refB));
    expect(refA.length).toBeGreaterThan(0);
    expect(refB).toEqual(refA);
    // L'auteur (A) n'avait pas vu la date de B : la référence ne la contient pas, partout.
    expect(JSON.stringify(refA)).toContain('"baseline":null');
    expect(await conflits(pa)).toEqual([]);
    expect(await conflits(pb)).toEqual([]);
  });
});

// QA-13 : le message du point (`authority.ts`, inchangé : un poste ancien et le journal gardent son texte) cite la clé brute
// (« agenda.<identifiant>.notes », « generalNotes ») ; le poste l'affiche avec les libellés du tableau (CORR-QA13-14).
test('QA-13 le message d’un conflit de note de réunion ne cite ni clé brute ni identifiant', async ({}, testInfo) => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({}, async ({ pa, pb, project }) => {
    const reunion = (await api<{ meeting: { id: string } }>(pa, 'meetings.schedule', { projectId: project.id, title: 'Comité QA-13', date: '2026-11-09' })).meeting.id;
    const point = await api<{ id: string }>(pa, 'meetings.addAgendaPoint', { meetingId: reunion, title: 'Budget' });
    await api(pa, 'sync.syncNow', undefined);
    await api(pb, 'sync.syncNow', undefined);
    await api(pa, 'meetings.updateAgendaPoint', { id: point.id, notes: 'Notes de Camille' });
    await api(pa, 'meetings.updateNotes', { meetingId: reunion, generalNotes: 'Séance de Camille' });
    await api(pa, 'sync.syncNow', undefined);
    await api(pb, 'meetings.updateAgendaPoint', { id: point.id, notes: 'Notes de Lou' });
    await api(pb, 'meetings.updateNotes', { meetingId: reunion, generalNotes: 'Séance de Lou' });
    await api(pb, 'sync.syncNow', undefined);
    await nav(pb).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
    const cartes = pb.getByTestId('sync-conflict');
    await expect(cartes).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      const carte = cartes.nth(i);
      const chemin = testInfo.outputPath(`qa13-carte-${i}.png`);
      await carte.screenshot({ path: chemin });
      console.log(`Capture : ${chemin}`);
      const message = (await carte.locator('p.small').filter({ hasText: /^Conflit :/ }).first().innerText()).replace(/\s+/g, ' ');
      console.log('QA-13 message :', message.slice(0, 200));
      // Forme neutre depuis D-267, sans accord ni « modifié » : même règle que `ConflictsSection.tsx`.
      expect(message).toMatch(/^Conflit : changement fait aussi sur un autre poste depuis votre lecture — (notes du point « Budget »|notes de la réunion) ;/);
      expect(message).not.toMatch(/modifiés?/);
      expect(message).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-|\bagenda\.|generalNotes|accountId|\broles\./i);
    }
  });
});

// QA-14 : sans « Lister les comptes », les deux comptes d'un rôle se distinguent dans la carte (CORR-QA13-14), sans nom ni identifiant.
test('QA-14 le compte d’un rôle : les deux valeurs se distinguent sans la liste des comptes', async ({}, testInfo) => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({ methode: { key: 'qualite.conflits', version: '1.0.0', definition: methodeARolesS4() } }, async ({ pa, pb, project, camille, lou }) => {
    await api(pa, 'phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Claire' });
    await api(pa, 'sync.syncNow', undefined);
    await api(pb, 'sync.syncNow', undefined);
    await api(pa, 'phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Claire', accountId: camille.id });
    await api(pa, 'sync.syncNow', undefined);
    await api(pb, 'phases.assignRole', { projectId: project.id, roleKey: 'chef', person: 'Claire', accountId: lou.id });
    await api(pb, 'sync.syncNow', undefined);
    expect(await apiRaw(pb, 'access.accounts', undefined)).toMatchObject({ ok: false }); // Lou n'a pas la liste des comptes
    await nav(pb).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
    const carte = pb.getByTestId('sync-conflict');
    await expect(carte).toHaveCount(1);
    const chemin = testInfo.outputPath('qa14-role.png');
    await carte.screenshot({ path: chemin });
    console.log(`Capture : ${chemin}`);
    const ligne = (await carte.getByRole('table', { name: 'Valeurs en conflit' }).locator('tbody tr').first().innerText()).replace(/\s+/g, ' ');
    console.log('QA-14 ligne :', ligne);
    expect(ligne).toContain('un compte de l’espace (le vôtre)');
    expect(ligne).toContain('un autre compte de l’espace');
    expect(ligne).not.toMatch(/Camille|Lou|[0-9a-f]{8}-[0-9a-f]{4}-/);
  });
});
