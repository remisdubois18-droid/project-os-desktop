// SM-02 — régénère la référence de non-régression des 19 méthodes fournies (`tests/fixtures/studio-reference/*.json`) et
// ÉCHOUE si elle change sans ligne dans `tests/fixtures/studio-reference/ECARTS.md`.
//
//   node scripts/fixtures/regenerer-reference-studio.mjs
//
// Principe : l'essai `tests/integration/sm02-reference.test.ts` calcule la référence avec le moteur actuel et, avec
// `SM02_ECRIRE_DANS`, l'écrit dans un dossier temporaire. Le script compare ce dossier au dépôt :
//  - rien n'a changé : « inchangée », code 0, rien d'écrit ;
//  - un fichier change, est ajouté ou retiré : il faut une ligne d'ECARTS.md qui nomme le fichier ET porte l'empreinte
//    (12 premiers caractères du SHA-256) du nouveau contenu (« supprime » pour un retrait) ; sinon code 1, rien d'écrit,
//    et le script affiche les lignes à écrire ;
//  - première génération (aucun fichier de référence encore) : écriture permise, sans ligne.
// Aucune date n'est lue ; aucun fichier hors de `tests/fixtures/studio-reference/` n'est écrit.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const reference = join(racine, 'tests', 'fixtures', 'studio-reference');
const ecarts = join(reference, 'ECARTS.md');
const empreinte = (octets) => createHash('sha256').update(octets).digest('hex').slice(0, 12);
const json = (dossier) => (existsSync(dossier) ? readdirSync(dossier).filter((f) => f.endsWith('.json')).sort() : []);

const temporaire = mkdtempSync(join(tmpdir(), 'pos-sm02-ref-'));
let code = 0;
try {
  const r = spawnSync('npx', ['vitest', 'run', 'tests/integration/sm02-reference.test.ts'], {
    cwd: racine,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, SM02_ECRIRE_DANS: temporaire },
  });
  if (r.status !== 0) throw new Error('Le calcul de la référence a échoué (voir la sortie de vitest ci-dessus).');

  const nouveaux = json(temporaire);
  const anciens = json(reference);
  if (nouveaux.length === 0) throw new Error('Aucune référence calculée.');
  const premiere = anciens.length === 0;
  const lignesEcarts = existsSync(ecarts) ? readFileSync(ecarts, 'utf8').split('\n').filter((l) => l.startsWith('|')) : [];
  const couvert = (fichier, hash) => lignesEcarts.some((l) => l.includes(fichier) && l.includes(`sha256:${hash}`));

  const changes = [];
  for (const f of nouveaux) {
    const nouveau = readFileSync(join(temporaire, f));
    if (!anciens.includes(f)) changes.push({ f, genre: 'ajouté', hash: empreinte(nouveau) });
    else if (!readFileSync(join(reference, f)).equals(nouveau)) changes.push({ f, genre: 'modifié', hash: empreinte(nouveau) });
  }
  for (const f of anciens) if (!nouveaux.includes(f)) changes.push({ f, genre: 'retiré', hash: 'supprime' });

  if (changes.length === 0) {
    console.log('Référence inchangée : rien à écrire.');
  } else {
    const sansLigne = premiere ? [] : changes.filter((c) => !couvert(c.f, c.hash));
    if (sansLigne.length > 0) {
      console.error('\nÉCHEC : la référence change sans ligne dans tests/fixtures/studio-reference/ECARTS.md. Rien n’a été écrit.');
      console.error('Ajoutez, pour chaque fichier, une ligne (la raison et le lot sont à vous) :\n');
      for (const c of sansLigne) console.error(`  | AAAA-MM-JJ | ${c.f} | sha256:${c.hash} | SM-xx | raison |   (${c.genre})`);
      code = 1;
    } else {
      mkdirSync(reference, { recursive: true });
      for (const c of changes) {
        if (c.genre === 'retiré') unlinkSync(join(reference, c.f));
        else copyFileSync(join(temporaire, c.f), join(reference, c.f));
      }
      console.log(`Référence ${premiere ? 'créée' : 'mise à jour'} : ${changes.length} fichier(s) (${changes.map((c) => `${c.f} ${c.genre}`).join(', ')}).`);
    }
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  code = 1;
} finally {
  rmSync(temporaire, { recursive: true, force: true });
}
process.exit(code);
