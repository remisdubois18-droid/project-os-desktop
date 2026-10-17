# Outils d'automatisation pour la recette Windows par un agent

Annexe de `docs/RECETTE_WINDOWS_AGENT.md`. Extrait de l'audit préparatoire de la coordination (2026-10-02, lecture
seule du dépôt à `107c7ce`, sans build ni lancement) : **aucune ligne n'est un résultat vérifié** ; les repères
[Constaté], [Hypothèse], [Proposition] gardent leur sens. Les numéros N1 à N16 et 25, 62… renvoient à l'audit (option A
de `VERIFICATION_WINDOWS.md` et parcours nouveaux) ; dans le prompt, ces parcours sont repris sous les lettres A à N.
Les numéros d'étapes de ce document (9, 14, 21, 50…) sont ceux de l'ancienne option A, retirée le 2026-10-16 et
lisible par `git show b50cb240:docs/VERIFICATION_WINDOWS.md` ; le protocole humain actuel numérote ses étapes `H…`.

Restauration d'une sauvegarde contenant un nom réservé (prompt, W4) : fabriquer l'archive comme dans
`tests/integration/backup.test.ts` (sauvegarde faite sous Linux contenant `files/pieces/nul.txt`) ; la restauration
n'a jamais été exercée sous Windows (le test la saute sous `win32`).

## 4. Moyens d'automatisation pour un agent sur le PC Windows

### 4.1 `scripts/run-e2e.mjs` et `PROJECT_OS_E2E_EXECUTABLE`

[Constaté]
- `scripts/run-e2e.mjs:9-13` crée un dossier temporaire propre au passage et y redirige `TMPDIR`, `TMP`, `TEMP` ;
  `:15-19` lance `npx playwright test <arguments>` (avec `shell: true` sous Windows) ; `:21-28` retire le dossier sauf
  si `POS_E2E_KEEP_TMP=1`. Les arguments sont transmis à Playwright : `node scripts/run-e2e.mjs team-setup` ne lance que
  les fichiers dont le chemin contient `team-setup`.
- `tests/e2e/app.ts:13-18` (`sandbox()`) crée `root`, `userData`, `workspaces` dans ce dossier temporaire ;
  `app.ts:29-47` (`launch()`) : si `PROJECT_OS_E2E_EXECUTABLE` est défini, Playwright lance cet exécutable sans
  `dist/main/main.js` ; il passe `PROJECT_OS_USER_DATA` et `PROJECT_OS_WORKSPACES_DIR` du bac à sable. `shot()` écrit
  `test-results/screens/<nom>.png` (`app.ts:49-51`).
- `recordings-micro.spec.ts:57-73` lance aussi l'exécutable désigné ; `extensions-applied.spec.ts:113-166` utilise
  l'Electron du dépôt (harnais d'interface).
- `scripts/windows/verifier-windows.ps1:84-101` : construit (`npm run dist:win`), installe en silence (`/S`, `:91`),
  cherche `Project OS.exe` sous `%LOCALAPPDATA%\Programs` (`:93`), puis lance `node scripts/run-e2e.mjs` avec
  `PROJECT_OS_E2E_EXECUTABLE` (`:98-101`).
- `scripts/windows/nuit.ps1` et `installer-nuit.ps1` : tâche planifiée qui pousse le rapport sur la branche
  `claude/recette-windows` (avec `-PublierRapport` seulement) — un agent ne doit l'installer qu'avec l'accord du
  propriétaire. Depuis le 2026-10-14 (revue zone 4) : **révision épinglée par défaut** — `-RevisionAttendue <SHA
  complet>` est exigé (la tâche revérifie ce SHA chaque nuit ; nouvelle révision = nouvelle installation) ; suivre la
  pointe mouvante de la branche demande `-SuivreLaPointe`, choix explicite (quiconque peut pousser sur la branche
  exécute alors du code sur le poste) ; refus sous un jeton administrateur. Une tâche créée avant cette date (sans
  l'un ni l'autre) s'arrête avec ce message : la réinstaller. Analyse et refus vérifiés avec PowerShell 7.4.6 hors
  Windows ; refus « administrateur » non exécuté (Windows seulement). **Décision 5C du propriétaire (2026-10-15,
  R-53)** : la tâche de nuit n'est pas réinstallée ; la recette se lance à la demande seulement
  (`nuit.ps1 -RevisionAttendue <SHA complet>`), par le propriétaire ou avec son accord.

Commandes (depuis un clone du dépôt à `107c7ce`, Node 24, `npm ci` fait) :

```powershell
$env:PROJECT_OS_E2E_EXECUTABLE = (Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter 'Project OS.exe' |
                                   Select-Object -First 1).FullName
node scripts/run-e2e.mjs                         # toute la suite sur l'application installée
node scripts/run-e2e.mjs hosting team-setup      # quelques fichiers
$env:POS_E2E_KEEP_TMP = '1'; node scripts/run-e2e.mjs recette-windows   # garder profils et espaces pour examen
Remove-Item Env:PROJECT_OS_E2E_EXECUTABLE, Env:POS_E2E_KEEP_TMP -ErrorAction SilentlyContinue
```

Parcours Q à deux instances (sources, hors `verify`) : `node scripts/build.mjs` puis
`node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts equipe-deux-instances` (idem
`point-sur-ce-poste`, `propositions-deux-postes`, `roles-projet-equipe`). [Hypothèse] sous Windows, ils ne sont pas
ignorés : `launchAvecCoffre` (`tests/qualite/aides.ts:77-111`) n'impose pas `--password-store=basic` et le coffre DPAPI
répond ; le point est construit et lancé par le Node du poste (`aides.ts:117-152`).

### 4.2 e2e probablement en échec sous Windows (hypothèses à confirmer en les lançant)

17 fichiers e2e ont été ajoutés après `09cba6d` (dernier passage Windows) : `barre-laterale-compte`, `baselines-cost`,
`connectors-mail`, `documents-pdf`, `documents-pieces`, `history-amont`, `hosting`, `imports-formats-extra`,
`imports-refus`, `phase-roles`, `portfolio-export-vsdx`, `providers-meeting-source`, `recordings-micro`, `save-dialog`,
`sync-conflicts`, `sync-move-leave`, `team-setup`.

| Fichier:ligne | Attente écrite pour Linux | Pourquoi Windows peut différer | [Proposition] |
|---|---|---|---|
| `connectors-mail.spec.ts:40-45` | refus « chiffrement des secrets n’est pas disponible », « Aucun mot de passe enregistré », aucune commande IMAP | coffre DPAPI disponible : mot de passe enregistré, puis « Tester » contacte le serveur simulé | brancher l'attente sur `safeStorage` disponible ou non |
| `recordings-micro.spec.ts:154` | `providers.setKey` rejeté | idem | idem |
| `team-setup.spec.ts:285` | notification « … mais ce poste n’est pas inscrit … » après « Rejoindre » | inscription probablement réussie (bonne nouvelle fonctionnelle) | accepter les deux issues et vérifier l'état du nœud |
| `documents-pdf.spec.ts:52` | convertisseur simulé « disponible » | le faux convertisseur est un script `#!/bin/sh` sans extension (`tests/fixtures/formats/fake-converter.ts:72-74`), non exécutable sous Windows | lanceur `.cmd` sous `win32` |
| `hosting.spec.ts:77-81` | verrou `point-admin.lock` retiré en 10 s après la fermeture | arrêt propre du point sous Windows non vérifié (`POINT_SYNCHRONISATION.md` §9) | à observer |
| `sync-move-leave.spec.ts:8-10` | écrit pour un poste sans coffre (« aucun nœud à détacher ») | assertions :122-124 probablement tolérantes ; à observer | — |

### 4.3 Squelette Playwright compatible avec `tests/e2e/app.ts`

À créer **dans le clone de recette** sous `tests/e2e/recette-windows.spec.ts` (jamais livré sans décision), puis
`node scripts/run-e2e.mjs recette-windows` avec `PROJECT_OS_E2E_EXECUTABLE`. Les libellés sont ceux du code cité au §2.
Les fenêtres natives de Windows ne sont pas pilotables : elles sont remplacées dans le processus principal comme dans
les e2e (`tests/e2e/connectors.spec.ts:22`, `:28`), ce qui **saute** la question « remplacer ? » de Windows.

```ts
/**
 * Recette Windows pilotée (hors `npm run verify`). Lancement :
 *   $env:PROJECT_OS_E2E_EXECUTABLE = '<chemin de Project OS.exe>' ; node scripts/run-e2e.mjs recette-windows
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot, type Sandbox } from './app';

const windows = process.platform === 'win32';
const nav = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function stubSave(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}
async function stubOpen(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

/** Profil persistant (examinable après le test), au lieu du dossier temporaire de `sandbox()`. */
function profil(racine: string): Sandbox {
  rmSync(racine, { recursive: true, force: true });
  const s = { root: racine, userData: join(racine, 'userData'), workspaces: join(racine, 'espaces') };
  mkdirSync(s.workspaces, { recursive: true });
  return s;
}

async function creerEspace(page: Page, s: Sandbox, nom: string, auteur: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill(auteur);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test.describe.configure({ mode: 'serial' });

test('W1 — coffre DPAPI : clé enregistrée, absente du fichier, relue après relance (étapes 26 à 28)', async () => {
  test.skip(!windows, 'recette Windows');
  const s = sandbox();
  let { app, page } = await launch(s);
  await creerEspace(page, s, 'Recette coffre', 'Recette Windows');
  await nav(page, 'Fournisseurs');
  await page.locator('[data-provider="openai"]').getByRole('button', { name: 'Configurer…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer le réglage' }).click();
  const dlg = page.getByRole('dialog', { name: 'Réglage : OpenAI' });
  await dlg.getByLabel('Nouvelle clé').fill('cle-essai-recette-0123456789');
  await dlg.getByRole('button', { name: 'Enregistrer la clé' }).click();
  await expect(dlg).toContainText('Clé enregistrée');
  await dlg.getByRole('button', { name: 'Fermer' }).last().click(); // la croix porte aussi « Fermer »
  await expect(page.locator('[data-provider-config="OpenAI"]')).toContainText('dans le coffre du poste');
  await shot(page, 'w1-coffre');
  await app.close();
  expect(readFileSync(join(s.userData, 'secrets.json'), 'utf8')).not.toContain('cle-essai');
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette coffre');
  await nav(page, 'Fournisseurs');
  await expect(page.locator('[data-provider-config="OpenAI"]')).toContainText('dans le coffre du poste');
  await app.close();
});

test('W2 — deux profils : point sur A (127.0.0.1), B rejoint depuis l’accueil, synchronisation (N3 à N5)', async () => {
  test.skip(!windows, 'recette Windows');
  test.setTimeout(300_000);
  const sA = profil('C:\\Recette\\A');
  const sB = profil('C:\\Recette\\B');
  const A = await launch(sA);
  const B = await launch(sB); // hypothèse : verrou d'instance unique propre au profil
  try {
    const pa = A.page;
    const pb = B.page;
    await creerEspace(pa, sA, 'Équipe recette', 'Camille');
    const alpha = await api<{ id: string }>(pa, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await nav(pa, 'Membres et rôles');
    await pa.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
    await pa.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
    await expect(pa.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
    const lou = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Lou' });
    const role = await api<{ id: string }>(pa, 'access.createRole', { name: 'Responsable Alpha', fromPreset: 'responsable-projet' });
    await api(pa, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });

    await nav(pa, 'Point sur ce poste');
    await pa.getByLabel('Dossier du point').fill(join(sA.root, 'Point d’essai'));
    await pa.getByRole('button', { name: 'Créer et démarrer le point' }).click();
    const carte = pa.getByRole('region', { name: 'Jeton d’amorçage du point' });
    const boot = await carte.getByLabel('Jeton d’amorçage').inputValue();
    await carte.getByRole('button', { name: 'J’ai noté le jeton' }).click();
    const point = pa.getByRole('region', { name: 'Point de ce poste' });
    await expect(point).toContainText(/http:\/\/127\.0\.0\.1:\d+/);
    await expect(point).toContainText('dans le coffre de ce poste');
    const url = /http:\/\/127\.0\.0\.1:\d+/.exec((await point.textContent()) ?? '')![0];

    await nav(pa, 'Mise en place de l’équipe');
    const etape = (n: number) => pa.getByRole('region', { name: new RegExp(`^Étape ${n} :`) });
    await etape(3).getByLabel('Adresse du point').fill(url);
    await etape(3).getByLabel('Profil d’hébergement du point').selectOption('poste');
    await etape(3).getByRole('button', { name: 'Enregistrer l’adresse du point' }).click();
    await etape(4).getByLabel('Jeton d’amorçage du point').fill(boot);
    const emettre = async (nom: string): Promise<string> => {
      await etape(4).getByRole('button', { name: `Émettre le jeton de ${nom}` }).click();
      const d = pa.getByRole('dialog', { name: `Jeton du compte ${nom}` });
      const t = ((await d.getByTestId('issued-token').textContent()) ?? '').trim();
      await d.getByRole('button', { name: 'J’ai remis le jeton' }).click();
      return t;
    };
    const tokA = await emettre('Camille');
    const tokLou = await emettre('Lou');
    await etape(5).getByLabel('Jeton du compte de ce poste').fill(tokA);
    await etape(5).getByRole('button', { name: 'Enregistrer le jeton sur ce poste' }).click();
    await etape(5).getByRole('button', { name: 'Inscrire ce poste au point' }).click();
    await expect(pa.getByTestId('team-station-state')).toContainText('Inscription : poste inscrit');

    const rej = pb.getByRole('region', { name: 'Rejoindre une équipe' });
    // Formulaire replié à l'accueil (mode compact, demande U-5 du chantier U, intégré au moment C MC72).
    await rej.getByRole('button', { name: 'Rejoindre une équipe…' }).click();
    await rej.getByLabel('Adresse du point à rejoindre').fill(url);
    await rej.getByLabel('Profil d’hébergement du point à rejoindre').selectOption('poste');
    await rej.getByLabel('Jeton de votre compte').fill(tokLou);
    await rej.getByLabel('Dossier où placer l’espace rejoint').fill(join(sB.workspaces, 'Équipe recette'));
    await rej.getByRole('button', { name: 'Rejoindre l’équipe' }).click();
    await expect(pb.locator('.sidebar-ws-name')).toHaveText('Équipe recette', { timeout: 60_000 });
    await expect(pb.getByTestId('current-account')).toContainText('Aucun compte choisi sur ce poste');
    await nav(pb, 'Membres et rôles');
    await pb.getByLabel('Choisir mon compte').selectOption({ label: 'Lou' });
    await pb.getByRole('button', { name: 'Utiliser ce compte' }).click();
    await nav(pb, 'Point de synchronisation');
    await expect(pb.getByTestId('sync-node-state')).toContainText('poste inscrit');

    await api(pa, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Créée sur A' });
    await nav(pa, 'Point de synchronisation');
    await pa.getByRole('button', { name: 'Synchroniser maintenant' }).click();
    await expect(pa.locator('p.banner[role="status"]').last()).toContainText('envoyée(s)');
    await pb.getByRole('button', { name: 'Synchroniser maintenant' }).click();
    await expect(pb.locator('p.banner[role="status"]').last()).toContainText('reçue(s) et appliquée(s)');
    await shot(pb, 'w2-b-synchronise');
  } finally {
    await B.app.close();
    await A.app.close();
  }
});

test('W3 — extension à code : refus explicite sous Windows (N9)', async () => {
  test.skip(!windows, 'recette Windows');
  const s = sandbox();
  const code = 'return (await pos.call("items.list", { projectId: input.projectId })).map((i) => i.title);';
  const signee = buildCodeExtension(join(s.root, 'lecture.posext'), code, { sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' } });
  const { app, page } = await launch(s);
  await creerEspace(page, s, 'Recette extensions', 'Recette Windows');
  await api(page, 'projects.create', { name: 'Projet de démonstration', methodKey: 'builtin.simple' });
  await nav(page, 'Extensions');
  await stubOpen(app, signee);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const accord = dialog.getByLabel('Accord des permissions');
  await accord.getByLabel(/Accorder « Lire des données »/).check();
  await accord.getByLabel('Portée').selectOption({ label: 'Un type d’objet' });
  await accord.getByLabel('Projet').selectOption({ label: 'Projet de démonstration' });
  await accord.getByLabel('Type d’objet').fill('action');
  await dialog.getByRole('button', { name: 'Installer l’extension' }).click();
  const exec = page.getByRole('region', { name: 'Exécution isolée' });
  await expect(exec.getByLabel('Environnement isolé')).toContainText('Windows : l’isolation des extensions à code n’est pas encore vérifiée');
  await exec.getByRole('button', { name: 'Exécuter' }).click();
  await expect(exec.getByRole('alert', { name: 'Échec de l’exécution' })).toContainText('Exécution impossible : Windows');
  await shot(page, 'w3-refus-windows');
  await app.close();
});

test('W4 — export d’une vue sur un fichier existant : remplacement confirmé (N13 a)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await creerEspace(page, s, 'Recette export', 'Recette Windows');
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Essai', methodKey: 'builtin.simple' });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Première action' });
  const cible = join(s.root, 'Actions.xlsx');
  writeFileSync(cible, 'ancien contenu');
  await stubSave(app, cible); // la fenêtre de Windows est remplacée : sa question n'est pas testée ici
  await nav(page, 'Projets');
  await page.getByRole('button', { name: 'Essai' }).first().click();
  await page.getByRole('tab', { name: 'Actions', exact: true }).click();
  await page.getByRole('button', { name: 'Exporter…' }).click();
  const d = page.getByRole('dialog', { name: 'Exporter la vue « Actions »' });
  await d.getByLabel('Format').selectOption('xlsx');
  await d.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(page.getByText(/Vue exportée : .* ; fichier existant remplacé — /)).toBeVisible();
  expect(readFileSync(cible).subarray(0, 2).toString()).toBe('PK'); // archive OOXML
  await app.close();
});
```

Points d'attention : W2 utilise `C:\Recette\A` et `C:\Recette\B` (vidés au départ par `profil()`), pour que l'humain
puisse ensuite rouvrir les deux profils (§2.0). Les tests sautent hors Windows. [Hypothèse] W2 exige que deux instances
de l'application installée cohabitent.

Piloter une instance lancée à la main (facultatif) : lancer `Project OS.exe --remote-debugging-port=9222` puis
`chromium.connectOverCDP('http://127.0.0.1:9222')` (méthode de `tests/qualite/aides.ts:81-100`). [Hypothèse] le
commutateur est accepté par l'exécutable empaqueté. Le port de débogage donne le contrôle de l'application à tout
processus local : ne l'ouvrir que le temps de la recette.

### 4.4 Word, Excel et PowerPoint par PowerShell (COM)

Conditions : **Windows PowerShell 5.1** (`powershell.exe` ; `GetActiveObject` n'existe pas dans PowerShell 7) ; une
**session interactive ouverte** (l'automatisation d'Office depuis une tâche planifiée sans session n'est pas prise en
charge par Microsoft) ; script enregistré en UTF-8 avec BOM (W-g). Les constantes d'Office sont citées par leur valeur ;
textes d'Office : non trouvés dans le dépôt.

Création des fichiers des étapes 9, 21, 50, 54, 58, 59 :

```powershell
$docs = [Environment]::GetFolderPath('MyDocuments')     # suit une éventuelle redirection OneDrive

function New-ModeleWord([string]$nom, [int]$format) {     # 16 = .docx, 14 = .dotx, 23 = .odt
  $w = New-Object -ComObject Word.Application
  $w.Visible = $false
  try {
    $d = $w.Documents.Add()
    $d.Content.Text = "Projet : {{projet}}`rRédacteur : {{redacteur}}"
    $d.SaveAs2((Join-Path $docs $nom), $format)
    $d.Close(0)
  } finally { $w.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($w) }
}
New-ModeleWord 'Modèle recette.docx' 16          # étape 9
New-ModeleWord 'Modèle recette dotx.dotx' 14     # étape 50
New-ModeleWord 'Modèle recette odt.odt' 23       # étape 58

function New-ClasseurExcel([string]$nom, [scriptblock]$remplir) {
  $x = New-Object -ComObject Excel.Application
  $x.Visible = $false; $x.DisplayAlerts = $false
  try {
    $wb = $x.Workbooks.Add(); $ws = $wb.Worksheets.Item(1)
    & $remplir $ws
    $wb.SaveAs((Join-Path $docs $nom), 51)       # 51 = classeur .xlsx
    $wb.Close($false)
  } finally { $x.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($x) }
}
New-ClasseurExcel 'suivi-essai.xlsx' {             # étape 21
  param($ws) $ws.Name = 'Suivi'
  $ws.Range('A1').Value2 = 'Référence'; $ws.Range('B1').Value2 = 'Titre'; $ws.Range('C1').Value2 = 'Statut'; $ws.Range('D1').Value2 = 'Calcul'
  $ws.Range('B2').Value2 = 'Première action'; $ws.Range('C2').Value2 = 'À faire'; $ws.Range('D2').Formula = '=1+1'
  $ws.Rows.Item(1).Font.Bold = $true
}
New-ClasseurExcel 'Classeur recette.xlsx' {        # étape 54
  param($ws)
  $ws.Range('A1').Value2 = 'Projet';    $ws.Range('B1').Value2 = '{{projet}}'
  $ws.Range('A2').Value2 = 'Rédacteur'; $ws.Range('B2').Value2 = '{{redacteur}}'
  $ws.Range('A3').Value2 = 'Calcul';    $ws.Range('B3').Formula = '=1+1'
  $ws.Columns.Item(1).Font.Bold = $true
}

$pp = New-Object -ComObject PowerPoint.Application   # étape 59 ; PowerPoint refuse Visible = $false
try {
  $p = $pp.Presentations.Add(0)                      # 0 = sans fenêtre
  $s = $p.Slides.Add(1, 12)                          # 12 = diapositive vide
  $s.Shapes.AddTextbox(1, 50, 50, 600, 80).TextFrame.TextRange.Text = '{{projet}}'
  $p.SaveAs((Join-Path $docs 'Présentation recette.pptx'), 24)   # 24 = .pptx
  $p.Close()
} finally { $pp.Quit() }
```

[Hypothèse] Remplir `Content.Text` d'un seul coup donne un seul segment de texte par emplacement ; la vérification
orthographique de Word peut néanmoins découper `{{projet}}` (cas noté aux étapes 51, 58) : comparer le nombre affiché
« N emplacement(s) détecté(s). » (`TemplatesPage.tsx:161`) à celui d'un fichier saisi à la main.

Modification hors application (étapes 14 et 57), après « Ouvrir pour modifier » :

```powershell
$w = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
$d = $w.ActiveDocument
[void]$d.Content.Find.Execute('Recette Word', $true, $false, $false, $false, $false, $true, 0, $false, 'Recette Word modifiée', 1)
$d.Save(); $d.Close(); $w.Quit()

$x = [Runtime.InteropServices.Marshal]::GetActiveObject('Excel.Application')
$x.ActiveWorkbook.Worksheets.Item(1).Range('B1').Value2 = 'Recette Word modifiée'
$x.ActiveWorkbook.Save(); $x.ActiveWorkbook.Close(); $x.Quit()
```

Copie de travail ouverte : `<espace>\files\documents\<id>\<réf> <titre>.<ext>`, versions dans
`…\<id>\versions\v<n>-…` (`src/backend/modules/documents/service.ts:1101`, `:1123`).

Indice d'ouverture « sans réparation » (jamais une preuve) :

```powershell
function Test-OuvertureOffice([string]$chemin, [int]$delai = 60) {
  $job = Start-Job -ArgumentList $chemin -ScriptBlock {
    param($p)
    switch -Regex ([IO.Path]::GetExtension($p).ToLower()) {
      '^\.(docx|dotx|docm|odt|rtf)$' { $a = New-Object -ComObject Word.Application
        $d = $a.Documents.Open($p, $false, $true); $t = $d.Content.Text; $d.Close(0); $a.Quit(); $t }
      '^\.(xlsx|xltx|xlsm|ods)$'     { $a = New-Object -ComObject Excel.Application
        $wb = $a.Workbooks.Open($p, 0, $true); $t = ($wb.Worksheets.Item(1).UsedRange.Value2 | Out-String); $wb.Close($false); $a.Quit(); $t }
      default                        { $a = New-Object -ComObject PowerPoint.Application
        $pr = $a.Presentations.Open($p, -1, 0, 0)
        $t = ($pr.Slides | ForEach-Object { $_.Shapes | Where-Object { $_.HasTextFrame } | ForEach-Object { $_.TextFrame.TextRange.Text } }) -join "`n"
        $pr.Close(); $a.Quit(); $t }
    }
  }
  if (Wait-Job $job -Timeout $delai) { Receive-Job $job }
  else { Stop-Job $job; 'BLOQUÉ : une fenêtre d’Office attend une réponse (réparation ou conversion ?) : capture et examen humain' }
  Remove-Job $job -Force
}

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
function Find-MessageOffice([string]$motif = 'répar|récupér|illisible|endommag|problème') {
  $pids = (Get-Process WINWORD, EXCEL, POWERPNT -ErrorAction SilentlyContinue).Id
  $racine = [System.Windows.Automation.AutomationElement]::RootElement
  $texte = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Text)
  foreach ($f in $racine.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)) {
    if ($pids -notcontains $f.Current.ProcessId) { continue }
    foreach ($t in $f.FindAll([System.Windows.Automation.TreeScope]::Descendants, $texte)) {
      if ($t.Current.Name -match $motif) { [pscustomobject]@{ Fenetre = $f.Current.Name; Texte = $t.Current.Name } }
    }
  }
}

function Save-Ecran([string]$fichier) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $img = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($img).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $img.Save($fichier, [System.Drawing.Imaging.ImageFormat]::Png)
}
```

Usage : après « Ouvrir pour modifier » (cliqué par l'humain ou par Playwright), attendre 10 s, lancer
`Find-MessageOffice`, `Save-Ecran`, et `Get-Process WINWORD | Select-Object MainWindowTitle` (étape 53 : le titre ne doit
pas être « Document1 »). Les mots-clés du motif sont indicatifs : les messages d'Office ne sont pas dans le dépôt (non
trouvés). Après un « BLOQUÉ », l'instance cachée d'Office reste ouverte : la fermer par le Gestionnaire des tâches (ne pas
tuer l'Office de l'utilisateur en cours de travail). Une ouverture sans exception ni blocage reste un **indice** : Excel
peut réparer selon ses réglages ; la preuve demandée par l'option A reste l'œil humain (ou la capture).

### 4.5 Indices automatisables pour le micro et l'audio

- [Hypothèse] Windows note l'usage du micro par application dans
  `HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone\NonPackaged\<chemin de l'exe avec # à la place de \>`
  (valeurs `LastUsedTimeStart`, `LastUsedTimeStop` ; `LastUsedTimeStop` à 0 pendant l'usage). Relever ces valeurs avant
  l'étape 38, pendant 43, pendant la pause 44, après 45 et après 47 : indice que le micro n'est ouvert qu'après
  l'accord et fermé à l'arrêt. À confirmer sur le poste (comportement de Windows, non trouvé dans le dépôt). Le
  processus qui capte est le processus de rendu de Chromium : vérifier quel chemin est inscrit.
- Fichier capté : présent dans `<espace>\files\recordings\<id de la réunion>\` (`recordings/service.ts:680`), taille
  croissante pendant la capture (« … Ko écrits », `MeetingRecordingPanel.tsx:196`), en-tête WebM `1A 45 DF A3`
  (`Format-Hex -Path <fichier> -Count 4`).
- Côté produit : journal « Capture démarrée », « Capture en pause », « Capture reprise », « Audio capté »
  (`action-labels.ts:69-75`).

### 4.6 Ce qui ne peut pas être automatisé honnêtement

| Sujet | Pourquoi |
|---|---|
| Écouter l'enregistrement (étapes 46, 48) | Seule une oreille dit « on entend votre voix d'avant et d'après la pause ; rien de la pause » ; une mesure d'énergie du signal serait un indice, pas la preuve |
| Icône du micro dans la zone de notification (38, 43–45, 47) | Élément de l'interface de Windows : capture d'écran possible, interprétation humaine ; le registre (§4.5) n'est qu'un indice |
| Absence de message de réparation (13, 18, 23, 53, 56, 58, 59, N12, N14) | Voir §4.4 : indice seulement |
| SmartScreen, page de l'installateur, invite du pare-feu (2, N8) | Fenêtres du système ; les contourner (par exemple retirer la marque de provenance des morceaux) changerait ce qu'on vérifie |
| Fenêtre native « remplacer ? » (62, N13) | Remplacée par les e2e ; la vraie fenêtre ne se pilote pas par Playwright |
| Historique du presse-papiers Win+V (N4) | Interface du système |
| Deuxième PC, pare-feu, réseau (25, N8) | Exige deux machines |
| Ouverture dans Visio, Project, Outlook, Calendrier, Edge | Jugement humain (COM possible pour Visio et Project s'ils sont installés, non préparé ici) |
| Lisibilité des messages et du guide | Jugement |

---

