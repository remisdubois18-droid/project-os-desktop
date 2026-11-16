/**
 * Chantier Q — variante L7/N3 : perte puis retour des droits **en cours de session**, propagés par la
 * synchronisation. Lou (poste B) a le rôle « Responsable » sur Alpha : A retire toutes ses attributions
 * (`access.unassign`) puis synchronise ; B synchronise : l'écriture devient `FORBIDDEN` sur B (garde locale comme
 * garde du point — vérifiée ici par l'appel de B après réception du retrait). A rend le rôle à Lou puis
 * synchronise ; B synchronise : l'écriture est de nouveau acceptée et rejoint A. La sélection du compte reste
 * locale au poste (B n'a rien à rechoisir) ; ce sont les attributions répliquées qui font foi.
 * Prérequis : coffre du poste (Windows : DPAPI natif ; Linux : trousseau — `sh tests/qualite/avec-trousseau.sh droits-propagations`).
 */
import { expect, test, type Page } from '@playwright/test';
import { api, apiRaw, equipeDeuxPostes } from './aides';

type Run = { ok: boolean; message: string; sent: number; received: number };
type Attribution = { id: string; accountId: string; roleId: string; scope: unknown };
type Effectif = { counts: { granted: number; denied: number }; capabilities: { method: string; decision: string }[] };

const sync = (p: Page) => api<Run>(p, 'sync.syncNow', undefined);

test('N3 droits retirés puis rendus pendant la session : FORBIDDEN sur B après propagation, écriture retrouvée après réattribution', async () => {
  test.setTimeout(300_000);
  await equipeDeuxPostes({}, async ({ pa, pb, project, lou }) => {
    // 0. Lou sur B écrit : le rôle « Responsable » propagé à la jonction est en place.
    await api(pb, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Écrit par Lou (droit en place)' });
    expect(await sync(pb)).toMatchObject({ ok: true, sent: 1 });
    expect(await sync(pa)).toMatchObject({ ok: true, received: 1 });

    // 1. A retire TOUTES les attributions de Lou (aucun rôle restant) et synchronise.
    const attributions = (await api<Attribution[]>(pa, 'access.assignments', undefined)).filter((a) => a.accountId === lou.id);
    expect(attributions.length).toBeGreaterThan(0);
    for (const a of attributions) await api(pa, 'access.unassign', { id: a.id });
    expect((await api<Attribution[]>(pa, 'access.assignments', undefined)).filter((a) => a.accountId === lou.id)).toHaveLength(0);
    expect(await sync(pa)).toMatchObject({ ok: true, sent: attributions.length });
    // B reçoit le retrait ; son compte choisi est inchangé (sélection locale au poste). Vue de SES propres
    // permissions sur B (`access.myPermissions`, toujours permise) : « Créer un élément » est refusée, plus aucune
    // capacité accordée par un rôle ne reste — la perte est répliquée, pas seulement décidée au point.
    const retire = await sync(pb);
    console.log('Réception du retrait sur B :', JSON.stringify(retire));
    expect(retire.ok).toBe(true);
    // Réalignement de la copie (R-48 §B.1, MC102/L2-c) : Lou n'a plus aucune portée — le projet est **retiré de la
    // copie de B** (« 1 projet(s) retiré(s) » dans le bilan). `access.myPermissions` avec `projectId` répond donc
    // NOT_FOUND (le projet n'existe plus localement) : l'aperçu se lit à la portée espace ; `projects.list` est
    // `anyAccount` (RC-16) : permise à tout compte actif mais filtrée — Lou n'a plus aucune portée, la liste est vide.
    const listeProjets = await apiRaw(pb, 'projects.list', undefined);
    console.log('Liste des projets sur B après retrait :', JSON.stringify(listeProjets));
    expect(listeProjets).toEqual({ ok: true, data: [] });
    const effB = await api<Effectif>(pb, 'access.myPermissions', undefined);
    console.log('Droits effectifs de Lou sur B après retrait :', JSON.stringify(effB.counts));
    expect(effB.capabilities.find((c) => c.method === 'items.create')?.decision).toBe('denied');
    // Seules restent accordées les méthodes `anyAccount` (accordées à tout compte actif sans attribution) : les cinq de RC-16 et T10, les
    // quatre modèles de tableau de T9b (l'attente de cinq n'avait pas suivi T9b), et, depuis D-234 (point 17 (a) du propriétaire, « tout
    // compte du poste » ; lecture d'ORCH, à confirmer), les trois réglages du poste des disques montés sans lettre. Douze, pas une de plus.
    const accordees = effB.capabilities.filter((c) => c.decision === 'granted').map((c) => c.method).sort();
    console.log('Capacités encore accordées à Lou sur B :', JSON.stringify(accordees));
    expect(accordees).toEqual([
      'boardmodel.archive',
      'boardmodel.list',
      'boardmodel.restore',
      'boardmodel.save',
      'methods.get',
      'methods.list',
      'projects.create',
      'projects.list',
      'search.run',
      'workspace.allowMount',
      'workspace.forgetMount',
      'workspace.mounts',
    ]);
    expect(effB.counts.granted).toBe(12);

    // 2. B ne peut plus écrire : refus FORBIDDEN à l'appel (rien de créé ni d'envoyé — la file reste vide) ; la
    //    lecture elle-même est refusée (lister les attributions est une capacité d'administration ; Lou n'en a plus).
    const refuse = await apiRaw(pb, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Écrit sans droit' });
    const lecture = await apiRaw(pb, 'access.assignments', undefined);
    const liste = await apiRaw(pb, 'items.list', { projectId: project.id });
    console.log('Refus sur B après retrait :', JSON.stringify({ refuse, lecture, liste }));
    expect(refuse).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(lecture).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(liste).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect((await api<{ counts: { pending: number } }>(pb, 'sync.journal', {})).counts.pending).toBe(0);

    // 3. A rend le rôle « Responsable » à Lou et synchronise ; B reçoit la réattribution.
    const responsable = (await api<{ id: string; name: string }[]>(pa, 'access.roles', undefined)).find((r) => r.name === 'Responsable')!;
    await api(pa, 'access.assign', { accountId: lou.id, roleId: responsable.id, scope: { kind: 'project', projectId: project.id } });
    expect(await sync(pa)).toMatchObject({ ok: true, sent: 1 });
    const rendu = await sync(pb);
    console.log('Réception de la réattribution sur B :', JSON.stringify(rendu));
    expect(rendu.ok).toBe(true);
    const effApres = await api<Effectif>(pb, 'access.myPermissions', { projectId: project.id });
    expect(effApres.capabilities.find((c) => c.method === 'items.create')?.decision).toBe('granted');

    // 4. B écrit de nouveau : accepté, envoyé, reçu par A — le droit est rétabli de bout en bout.
    await api(pb, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Écrit par Lou (droit rendu)' });
    expect(await sync(pb)).toMatchObject({ ok: true, sent: 1 });
    expect(await sync(pa)).toMatchObject({ ok: true, received: 1 });
    expect((await api<{ title: string }[]>(pa, 'items.list', { projectId: project.id })).map((i) => i.title)).toContain('Écrit par Lou (droit rendu)');
  });
});
