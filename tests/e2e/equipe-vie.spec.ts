/**
 * D-540 : la vie d'équipe dans l'application assemblée, avec une partie locale de l'équipe simulée (`helpers/equipe.ts`). Les signes entre de vrais
 * ordinateurs sont prouvés par `tests/integration/equipe-presence.test.ts`.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import type { TeamPresenceView } from '../../src/core/contracts/api/team-life';
import { launch, sandbox, shot } from './app';
import { dernierAppel, echange, equipe, ID, installerEquipe, partage, repondre } from './helpers/equipe';
import { rubrique } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';
import { appelPont } from './helpers/pont';
import { phrasesARevoir } from './helpers/phrases';

test('un collègue confie, modifie la même fiche, est mentionné ; la présence se masque', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Bureau');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
    await rubrique(page, 'Équipe');

    const moi = (await appelPont<{ people: { name: string; me: boolean }[] }>(page, 'people.list')).people.find((p) => p.me)?.name ?? (await appelPont<{ name: string }>(page, 'profile.get')).name;
    await appelPont(page, 'people.add', { name: 'Hugo Bernard' });
    const projet = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple', fields: {} })).id;
    const { method } = await appelPont<{ method: { definition: { objectTypes: { key: string; roles?: { assignee?: string } }[] } } }>(page, 'projects.get', { id: projet });
    const responsable = method.definition.objectTypes.find((t) => t.key === 'action')!.roles!.assignee!;
    const tache = await appelPont<{ id: string; ref: string }>(page, 'items.create', { projectId: projet, typeKey: 'action', title: 'Rédiger la page d’accueil', fields: { [responsable]: moi } });
    // La liste des personnes, changée par le pont, se relit avec l'écran.
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
    const presence = (plus: Partial<TeamPresenceView> = {}): TeamPresenceView => ({
      team: true, shown: true, ownMarks: [],
      present: [{ memberId: ID.nadia, name: 'Nadia Leroy', me: false, deviceLabel: 'Ordinateur de Nadia', opened: [{ projectId: projet, itemId: tache.id, kind: 'item', editing: true, since: new Date().toISOString() }] }],
      ...plus,
    });
    const acces = { projectId: projet, shared: true, mine: null, canManage: true, canNameOwners: true, access: [{ memberId: ID.camille, access: { kind: 'owner' } }, { memberId: ID.nadia, access: { kind: 'owner' } }, { memberId: ID.hugo, access: { kind: 'none' } }] };
    await installerEquipe(app, {
      'team.overview': { data: equipe({ projects: [partage(projet, 'Refonte du portail', { kind: 'owner' })] }) },
      'team.exchange': { data: echange() },
      'team.project': { data: acces },
      'team.here': { data: presence() },
      'team.presence': { data: presence() },
      'team.handedOver': { data: [{ itemId: tache.id, by: 'Nadia Leroy', at: '2026-12-22T09:00:00.000Z' }] },
    });

    // La page « Équipe » : qui est là, et où.
    await rubrique(page, 'Mon travail');
    await rubrique(page, 'Équipe');
    await expect(page.locator('[data-member="Nadia Leroy"]')).toContainText('là maintenant, dans « Refonte du portail »');
    await expect(page.locator('[data-member="Hugo Bernard"]')).not.toContainText('là maintenant');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'd540-equipe-presence');

    // « Mon travail » : ce qui a été confié, par qui et quand.
    await rubrique(page, 'Mon travail');
    const confie = page.locator('[data-cockpit="my-work-handed"]');
    await expect(confie).toContainText('Confié par vos collègues');
    await expect(confie).toContainText('par Nadia Leroy, le 22/12/2026');
    expect(await dernierAppel(app, 'team.handedOver')).toEqual({ name: moi, itemIds: [tache.id] });
    await shot(page, 'd540-mon-travail');

    // La fiche dit que Nadia la modifie, et la partie locale apprend qu'elle est ouverte ici.
    await confie.getByRole('button', { name: /Rédiger la page d’accueil/ }).click();
    const fiche = page.getByRole('dialog');
    await expect(fiche.getByTestId('item-presence')).toHaveText('Nadia Leroy modifie cette fiche en ce moment.');
    await expect.poll(() => dernierAppel(app, 'team.here')).toEqual({ active: true, opened: { projectId: projet, itemId: tache.id, editing: false } });

    // Un texte commencé, pas encore enregistré : la fiche est dite « en modification ».
    // Champ prêt d'abord : pendant le chargement de son éditeur, rien n'y prend le clavier (les lettres allaient avant au titre, D-886).
    const description = fiche.getByRole('textbox', { name: 'Description', exact: true });
    await description.pressSequentially('Un accueil');
    await expect(description).toContainText('Un accueil');
    await expect.poll(() => dernierAppel(app, 'team.here')).toMatchObject({ opened: { itemId: tache.id, editing: true } });

    // Mention d'une personne qui n'a pas le projet : dit avant de publier.
    await fiche.getByLabel('Votre commentaire').fill('@Hugo Bernard peux-tu relire ?');
    await expect(fiche.getByTestId('mention-reach')).toHaveText('Hugo Bernard ne recevra pas d’avis : ce projet ne lui est pas ouvert dans l’équipe.');
    await fiche.getByTestId('mention-reach').scrollIntoViewIfNeeded();
    await shot(page, 'd540-mention');
    await fiche.getByLabel('Votre commentaire').fill('');
    await fiche.getByTestId('item-presence').scrollIntoViewIfNeeded();
    await shot(page, 'd540-fiche');
    await fermerFiche(fiche);
    await expect.poll(() => dernierAppel(app, 'team.here')).toMatchObject({ opened: null });

    // Masquer sa présence.
    await repondre(app, { 'team.setPresence': { data: presence({ shown: false, present: [] }) } });
    await rubrique(page, 'Équipe');
    await expect(page.locator('[data-member="Nadia Leroy"]')).toContainText('là maintenant');
    await page.getByLabel(/Montrer à l’équipe quand je suis là/).click();
    await expect.poll(() => dernierAppel(app, 'team.setPresence')).toEqual({ shown: false });
    await expect(page.locator('[data-member="Nadia Leroy"]')).not.toContainText('là maintenant');
  } finally {
    await app.close();
  }
});
