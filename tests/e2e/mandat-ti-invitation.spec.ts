/**
 * Mandat D-288, tranche ti-invitation — parcours de la situation S18 sur l'application construite (données fictives) :
 * - panne : Claire choisit un fichier qui n'est pas une invitation ; le refus est dit, rien n'est repris ni créé ;
 * - TI-0 (partie .ics) : elle importe l'invitation Teams fictive d'un partenaire dans « Planifier une réunion » : titre, date,
 *   les deux heures (au fuseau du poste), modalité « À distance », lien et plateforme reconnue repris ; rien au Journal du lien ;
 * - TI-Autre, TI-5 : « Avant la séance » dit la plateforme, les capacités « à qualifier » et propose le message pour l'hôte,
 *   copié par le processus principal ; le compte rendu publié et exporté porte « séance sans source orale », jamais le lien. Une seconde invitation sans lien
 *   permis ne laisse ni le lien ni la modalité de la première.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { readInvitation } from '../../src/core/meetings/invitation';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

const FIX = join(__dirname, '..', 'fixtures', 'mandat-ti-invitation');
const CODE = 'COPILFICTIF';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function createSpace(page: Page, name: string, dir: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
}

test('S18 : invitation Teams d’un partenaire importée, plateforme et message pour l’hôte ; fichier illisible refusé ; compte rendu « sans source orale » exporté sans le lien', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createSpace(page, 'Espace de Claire', join(s.workspaces, 'Espace de Claire'));
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Partenariat');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Importer une invitation (.ics)…' })).toBeVisible();

    // Panne : fichier qui n'est pas une invitation ; refus dit, rien n'est repris.
    await dialog.locator('[data-invitation-file]').setInputFiles(join(FIX, 'illisible.ics'));
    await expect(dialog.locator('[data-invitation-refusal]')).toHaveText('Ce fichier n’est pas une invitation iCalendar lisible (.ics) : rien n’est repris.');
    await expect(dialog.getByLabel('Objet')).toHaveValue('');
    await expect(dialog.getByRole('button', { name: 'Planifier' })).toBeDisabled();
    // Deux réunions dans un même fichier : refus nommé.
    await dialog.locator('[data-invitation-file]').setInputFiles(join(FIX, 'deux-reunions.ics'));
    await expect(dialog.locator('[data-invitation-refusal]')).toContainText('contient 2 réunions');

    // Invitation Teams fictive.
    await dialog.locator('[data-invitation-file]').setInputFiles(join(FIX, 'teams.ics'));
    await expect(dialog.locator('[data-invitation-refusal]')).toHaveCount(0);
    await expect(dialog.locator('[data-invitation-summary]')).toContainText('Invitation lue : « COPIL du partenaire, lot 2 », le 12/01/2027 à 14:00 (fuseau Romance Standard Time) ; plateforme : Microsoft Teams.');
    await expect(dialog.getByLabel('Objet')).toHaveValue('COPIL du partenaire, lot 2');
    await expect(dialog.getByLabel('Date de la réunion')).toHaveValue('2027-01-12');
    // Les deux heures, ramenées au fuseau de ce poste.
    const timeZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    const read = readInvitation(readFileSync(join(FIX, 'teams.ics'), 'utf8'), undefined, { timeZone });
    const hours = { start: read.ok ? read.invitation.hours!.start : '', end: read.ok ? read.invitation.hours!.end! : '', timeZone };
    await expect(dialog.getByLabel('Heure de début')).toHaveValue(hours.start);
    await expect(dialog.getByLabel('Heure de fin')).toHaveValue(hours.end);
    await expect(dialog.locator('[data-invitation-hours]')).toContainText(`de ${hours.start} à ${hours.end}.`);
    await expect(dialog.getByLabel('Modalité')).toHaveValue('remote');
    await expect(dialog.getByLabel('Lien d’accès')).toHaveValue(/^https:\/\/teams\.microsoft\.com\/l\/meetup-join\//);
    await expect(dialog.locator('[data-platform="teams"]')).toHaveText('Plateforme reconnue d’après le lien : Microsoft Teams.');
    await shot(page, 'ti-invitation-01-invitation-lue');
    // Seconde invitation sans lien permis (liens hostiles) ni heure de fin : ni le lien, ni la modalité, ni la fin de la première ne restent.
    await dialog.locator('[data-invitation-file]').setInputFiles(join(FIX, 'lien-hostile.ics'));
    await expect(dialog.getByLabel('Objet')).toHaveValue('Réunion piégée');
    await expect(dialog.getByLabel('Lien d’accès')).toHaveValue('');
    await expect(dialog.getByLabel('Modalité')).toHaveValue('');
    await expect(dialog.locator('[data-invitation-summary]')).toContainText('Un lien de l’invitation a été écarté');
    await expect(dialog.getByLabel('Heure de fin')).toHaveValue('');
    await expect(dialog.locator('[data-invitation-hours]')).toContainText('ne donne pas d’heure de fin');
    await expect(dialog.locator('[data-platform]')).toHaveCount(0);
    // Un lieu et un lien : le lieu entre dans le champ « Lieu » de la réunion (D-1502). Un lien écrit sans « https:// » est accepté.
    await dialog.locator('[data-invitation-file]').setInputFiles({
      name: 'lieu.ics',
      mimeType: 'text/calendar',
      buffer: Buffer.from(readFileSync(join(FIX, 'teams.ics'), 'utf8').replace('COPIL du partenaire\\, lot 2', 'Visite du lot 2').replace(/^LOCATION.*$/m, 'LOCATION:Salle B\\, 2e étage\\; Réunion Microsoft Teams')),
    });
    await expect(dialog.getByLabel('Lieu', { exact: true })).toHaveValue('Salle B, 2e étage');
    await expect(dialog.getByLabel('Modalité')).toHaveValue('hybrid');
    await dialog.getByLabel('Lien d’accès').fill('visio.exemple.test/salle-b');
    await shot(page, 'ti-invitation-03-lieu');
    await dialog.getByRole('button', { name: 'Planifier' }).click();
    await expect(dialog).toBeHidden();
    const visite = (await api<{ item: { id: string; title: string; fields: Record<string, unknown> } }[]>(page, 'meetings.list', { projectId: project.id })).find((x) => x.item.title === 'Visite du lot 2')!.item;
    expect(await api(page, 'meetings.get', { meetingId: visite.id })).toMatchObject({ modality: 'hybrid', accessLink: 'https://visio.exemple.test/salle-b', meeting: { fields: { lieu: 'Salle B, 2e étage' } } });
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    // Retour à l'invitation Teams, puis Planifier.
    await dialog.locator('[data-invitation-file]').setInputFiles(join(FIX, 'teams.ics'));
    await expect(dialog.getByLabel('Modalité')).toHaveValue('remote');
    await dialog.getByRole('button', { name: 'Planifier' }).click();
    await expect(dialog).toBeHidden();

    const meetings = await api<{ item: { id: string; ref: string; title: string } }[]>(page, 'meetings.list', { projectId: project.id });
    const copil = meetings.find((m) => m.item.title === 'COPIL du partenaire, lot 2')!.item;
    const detail = await api<{ modality: string; accessLink: string; date: string; hours: unknown; meeting: { fields: Record<string, unknown> } }>(page, 'meetings.get', { meetingId: copil.id });
    expect(detail).toMatchObject({ modality: 'remote', date: '2027-01-12', hours });
    expect(detail.accessLink).toContain(CODE);
    // L'heure est dans l'horaire de la réunion : elle n'est plus répétée dans la description.
    expect(detail.meeting.fields.description ?? '').toBe('');
    const journal = JSON.stringify(await api<unknown[]>(page, 'history.list', {}));
    expect(journal).toContain('COPIL du partenaire, lot 2');
    expect(journal).not.toContain(CODE);

    // « Avant la séance » : plateforme, capacités, message pour l'hôte copié par le processus principal.
    const m = page.locator(`.meetings-meeting[data-meeting-ref="${copil.ref}"]`);
    await expect(m).toBeVisible();
    const host = m.locator('[data-host-platform="teams"]');
    await expect(host).toContainText('Plateforme reconnue d’après le lien : Microsoft Teams.');
    await expect(host.locator('[data-capability-state="to_qualify"]')).toHaveCount(3);
    const message = await host.locator('[data-host-message]').inputValue();
    expect(message).toContain('« COPIL du partenaire, lot 2 » du 12/01/2027 que vous organisez sur Microsoft Teams');
    expect(message).not.toContain('http');
    await app.evaluate(({ clipboard }) => clipboard.writeText('rien'));
    await host.getByRole('button', { name: 'Copier le message' }).click();
    await expect(host.locator('[data-host-copied]')).toContainText(/Message copié\. Le presse-papiers sera vidé dans \d+ secondes?\./);
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(message);
    await host.scrollIntoViewIfNeeded();
    await shot(page, 'ti-invitation-02-avant-la-seance-hote');

    // Compte rendu d'une séance sans source orale : la mention est dite ; le lien (et son code) n'est pas exporté.
    await api(page, 'meetings.updateNotes', { meetingId: copil.id, generalNotes: 'Lot 2 validé par Marie Martin.' });
    await api(page, 'meetings.generateMinutes', { meetingId: copil.id });
    const v = await api<{ version: number }>(page, 'meetings.publishMinutes', { meetingId: copil.id });
    const html = await api<{ attachment: { absolutePath: string } }>(page, 'meetings.exportMinutes', { meetingId: copil.id, version: v.version, format: 'html' });
    const exported = readFileSync(html.attachment.absolutePath, 'utf8');
    expect(exported).toContain('Séance sans source orale');
    expect(exported).toContain('Lot 2 validé par Marie Martin.');
    expect(exported).not.toContain(CODE);
  } finally {
    await app.close();
  }
});
