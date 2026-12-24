/** D-603 dans un projet partagé : l'écran dit quel ordinateur vérifie les échéances, et la personne peut prendre le relais. Équipe simulée. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import type { FlowDuty, FlowsState } from '../../src/core/contracts/api/flows';
import { launch, sandbox } from './app';
import { dernierAppel, installerEquipe, repondre } from './helpers/equipe';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { phrasesARevoir } from './helpers/phrases';
import { appelPont } from './helpers/pont';

test('l’ordinateur qui vérifie les échéances se lit et se change', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    page.setDefaultTimeout(8_000);
    await page.getByLabel('Nom de l’Espace de travail').fill('Bureau');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple', fields: {} });
    const spec = { typeKey: 'action', when: { kind: 'due', days: -3 }, only: [], then: [{ kind: 'remind', text: '{titre}' }] };
    const etat = await appelPont<FlowsState>(page, 'flow.save', { projectId, name: 'Prévenir avant l’échéance', spec });
    const avec = (duty: FlowDuty): FlowsState => ({ ...etat, flows: etat.flows.map((f) => ({ ...f, duty })) });
    await installerEquipe(app, { 'flow.list': { data: avec({ by: 'other', owner: 'Hugo Bernard', label: 'Portable du bureau' }) } });

    await page.reload();
    await ouvrirProjet(page, 'Refonte du portail');
    await ongletProjet(page, 'Automatismes');
    const ligne = page.locator('[data-flow]');
    await expect(ligne).toContainText('Échéances vérifiées par l’ordinateur de Hugo Bernard (Portable du bureau).');
    expect(await phrasesARevoir(page)).toEqual([]);
    if (process.env.D600_CAPTURES) await page.screenshot({ path: `${process.env.D600_CAPTURES}/automatismes-equipe.png` });

    await repondre(app, { 'flow.takeOver': { data: avec({ by: 'here', waiting: false }) }, 'flow.list': { data: avec({ by: 'here', waiting: false }) } });
    await ligne.getByRole('button', { name: /^Vérifier depuis cet ordinateur/ }).click();
    await expect(ligne).toContainText('Échéances vérifiées par cet ordinateur.');
    expect(await dernierAppel(app, 'flow.takeOver')).toEqual({ projectId, id: etat.flows[0]!.id, rev: etat.flows[0]!.rev });
    await expect(ligne.getByRole('button', { name: /^Vérifier depuis/ })).toHaveCount(0);
  } finally {
    await app.close();
  }
});
