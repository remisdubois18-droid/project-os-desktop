/**
 * CAL-l, étape 1, partie 3 (D-183 (4), D-184 QL-6) — les mots du calendrier de départ : « lundi à vendredi hors fériés, jours de départ », écrits UNE fois
 * (`src/core/domain/workday-words.ts`, constante `DEPARTURE_DAYS`) et dits par chaque endroit qui nomme le départ. Aucun calcul ne change.
 * Les modules d'écran ne sont jamais importés ici : leurs mots sont vérifiés par lecture du texte source (balayage), la valeur rendue l'étant par
 * `tests/unit-web`. Apostrophe typographique ’ (U+2019) dans toute phrase attendue.
 * Chaque essai neuf est marqué [rouge attendu] ou [témoin : vert avant et après].
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
/** Import différé : module neuf, absent avant le code ; les témoins du fichier restent exécutables. */
const mots = () => import('../../src/core/domain/workday-words');
import { dueText } from '../../src/core/domain/relay-text';
import { dueCountedNote } from '../../src/core/domain/automation-steps';
import { WORKLOAD_DAYS_TEXT, distributeLoad, workloadDaysLabel } from '../../src/core/finance/workload';
import { createWorkCalendar, addWorkdays, countWorkdays, isWorkday } from '../../src/core/domain/workdays';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeWorkloadDetailed, resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

const RACINE = new URL('../../', import.meta.url);
const lire = (chemin: string) => readFileSync(new URL(chemin, RACINE), 'utf8').replace(/\r\n/g, '\n');
const guide = (nom: string) => lire(`docs/guide/${nom}`);

const FORMULE = 'lundi à vendredi hors fériés, jours de départ';

/** Tous les fichiers sous `dossier` (relatif à la racine), avec leur contenu. */
function fichiers(dossier: string, extensions: readonly string[]): { chemin: string; texte: string }[] {
  const sortie: { chemin: string; texte: string }[] = [];
  const parcourir = (rel: string) => {
    for (const nom of readdirSync(new URL(rel, RACINE))) {
      const sous = `${rel}${nom}`;
      if (statSync(new URL(sous, RACINE)).isDirectory()) parcourir(`${sous}/`);
      else if (extensions.some((e) => nom.endsWith(e))) sortie.push({ chemin: sous, texte: lire(sous) });
    }
  };
  parcourir(`${dossier}/`);
  return sortie;
}

describe('CAL-l 6 — mots du calendrier de départ', () => {
  it('6.1 la formule est unique et mot pour mot [rouge attendu : module absent]', async () => {
    const { DEPARTURE_DAYS } = await mots();
    expect(DEPARTURE_DAYS).toBe(FORMULE);
    expect(DEPARTURE_DAYS).not.toContain("'");
    // Le module ne contient que la constante (il n'importe rien).
    const source = lire('src/core/domain/workday-words.ts');
    expect(source).not.toMatch(/^import /m);
    expect(source.match(/export const /g)).toEqual(['export const ']);
    // La formule n'est écrite en toutes lettres qu'à cet endroit du code.
    const ailleurs = fichiers('src', ['.ts', '.tsx']).filter((f) => f.chemin !== 'src/core/domain/workday-words.ts' && f.texte.includes('hors fériés, jours de départ'));
    expect(ailleurs.map((f) => f.chemin)).toEqual([]);
  });

  it('6.2 chaque endroit la dit pour le départ [rouge attendu]', async () => {
    const { DEPARTURE_DAYS } = await mots();
    // Noyau : importable.
    const retard = { state: 'overdue', days: 2, counted: 'workdays', origin: 'default' } as const;
    expect(dueText(retard, null)).toBe(`En retard de 2 jours de travail (${FORMULE})`);
    expect(dueText({ state: 'later', days: 1, counted: 'workdays', origin: 'default', off: true }, '2026-08-08')).toBe(`À rendre le 08/08/2026 : tombe un jour non travaillé (${FORMULE})`);
    expect(workloadDaysLabel({ origin: 'default', person: null })).toBe(FORMULE);
    expect(WORKLOAD_DAYS_TEXT).toContain(`sinon ${FORMULE} ;`);
    expect(dueCountedNote(DEPARTURE_DAYS)).toBe(`Échéance comptée en jours de travail (${FORMULE}).`);
    // Les autres origines gardent leur phrase mot pour mot.
    expect(dueCountedNote('jours de l’équipe')).toBe('Échéance comptée avec les jours de l’équipe.');
    expect(dueCountedNote('jours de Claire')).toBe('Échéance comptée avec les jours de Claire.');
    // Modules d'écran, par lecture du texte source : ils importent la constante et n'écrivent plus le nom court.
    for (const chemin of ['src/renderer/features/projects/views/timeline-messages.ts', 'src/renderer/features/projects/views/automation-run.ts']) {
      const texte = lire(chemin);
      expect(texte, chemin).toContain('DEPARTURE_DAYS');
      expect(texte, chemin).toMatch(/from '[^']*workday-words'/);
    }
    // Les valeurs rendues de `daysSentence` et `barOrigin` sont vérifiées mot pour mot par `tests/unit-web/cal-planning-ecrans.test.ts` (:107 et :114) :
    // on ne lit pas ici de littéral du code source, qui imposerait une forme d'écriture (relance 1, R12, mots-guides-2).
    // `originOf` (boutons, cartes et échéance qui se répètent) ne dit plus « jours de l’équipe » pour le départ.
    const run = lire('src/renderer/features/projects/views/automation-run.ts');
    expect(run).toMatch(/default[^\n]*DEPARTURE_DAYS|DEPARTURE_DAYS[^\n]*default/);
  });

  it('6.3 aucune ancienne forme dans `src` ni dans `docs/guide` [rouge attendu]', () => {
    const anciennes: { motif: RegExp; nom: string }[] = [
      { motif: /lundi à vendredi \(jours de départ\)/, nom: 'lundi à vendredi (jours de départ)' },
      { motif: /lundi à vendredi, jours de départ/, nom: 'lundi à vendredi, jours de départ' },
      { motif: /Sans réglage, l’application compte du lundi au vendredi/, nom: 'Sans réglage, l’application compte du lundi au vendredi' },
      { motif: /sans réglage, l'équipe travaille du lundi au vendredi/, nom: "sans réglage, l'équipe travaille du lundi au vendredi" },
    ];
    const cibles = [...fichiers('src', ['.ts', '.tsx']), ...fichiers('docs/guide', ['.md'])];
    const trouvees: string[] = [];
    for (const f of cibles) for (const a of anciennes) if (a.motif.test(f.texte)) trouvees.push(`${f.chemin} : ${a.nom}`);
    expect(trouvees).toEqual([]);
  });

  it('6.4 aucun calcul ne change : états, nombres, charges et plages des mêmes cas [témoin : vert avant et après]', () => {
    const cal = createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] });
    // Lundi 2026-08-03 + 5 jours de travail = lundi 10 ; samedi 08 non travaillé ; du 03 au 14 : 10 jours travaillés.
    expect(addWorkdays(cal, '2026-08-03', 5)).toBe('2026-08-10');
    expect(isWorkday(cal, '2026-08-08')).toBe(false);
    expect(countWorkdays(cal, '2026-08-03', '2026-08-14')).toBe(10);
    // Charge : 10 j du lundi 03 au dimanche 16 août, par semaine → 5 et 5 (jours du calendrier hors départ : plage entière).
    const parSemaine = distributeLoad('week', 10, '2026-08-03', '2026-08-16', cal);
    expect([...parSemaine.values()]).toEqual([5, 5]);
    // État d'une échéance de prêt : mêmes nombres, quelle que soit l'étiquette.
    const retard = dueText({ state: 'overdue', days: 2, counted: 'workdays' }, null);
    expect(retard).toBe('En retard de 2 jours de travail');
    expect(dueText({ state: 'overdue', days: 0, counted: 'workdays', origin: 'default' }, null)).toBe('En retard');
    expect(dueText({ state: 'today', days: 0, counted: 'workdays' }, '2026-08-07')).toBe('À rendre aujourd’hui');
  });

  it('6.4 bis aucun calcul ne change par le calendrier de départ, qui traverse le férié du mercredi 11 novembre 2026 [témoin : vert avant et après]', () => {
    // Sans calendrier passé : jours de départ (lundi à vendredi hors fériés). Du lundi 9 au dimanche 22 : 4 jours la première semaine (9, 10, 12, 13), 5 la seconde.
    expect([...distributeLoad('week', 9, '2026-11-09', '2026-11-22').values()]).toEqual([4, 5]);
    // Charge sans `days` : la ligne dit « départ », les cellules suivent le même calendrier (4 et 5).
    const def: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.mots-depart', version: '1.0.0' });
    const item = {
      id: 'id-1', projectId: 'p', typeKey: 'action', ref: 'A-1', title: 'Élément', state: 'a_faire',
      fields: { responsable: 'Claire', charge: 9, debut: '2026-11-09', echeance: '2026-11-22' } as FieldValues,
      provenance: { kind: 'manual' }, rev: 1, createdAt: '2026-01-01T00:00:00Z', createdBy: 't', updatedAt: '2026-01-01T00:00:00Z', updatedBy: 't', deletedAt: null,
    } as unknown as Item;
    const { summary } = computeWorkloadDetailed(def, resolveFinanceConfig(def), [item], {});
    const ligne = summary.resources.find((r) => r.resource === 'Claire')!;
    expect(ligne.days).toEqual({ origin: 'default', person: null });
    expect(ligne.cells.map((c) => [c.period, c.load])).toEqual([['2026-11-09', 4], ['2026-11-16', 5]]);
    // Le mot du départ ne change aucun nombre : un retard de 2 jours reste « 2 jours de travail ».
    expect(dueText({ state: 'overdue', days: 2, counted: 'workdays', origin: 'default' }, null)).toBe(`En retard de 2 jours de travail (${FORMULE})`);
  });

  it('6.5 les phrases gardées le sont mot pour mot [témoin : vert avant et après]', () => {
    // Réglage de départ dit en toutes lettres (fériés de métropole compris).
    expect(lire('src/renderer/features/workdays/workdays-messages.ts')).toContain(
      "export const TEAM_DEFAULT_NOTE = 'Personne n’a encore réglé ces jours : l’application compte du lundi au vendredi, avec les jours fériés de métropole.';",
    );
    const relais = lire('src/renderer/features/sharing/relay-messages.ts');
    expect(relais).toContain("' (rien n’est réglé : fériés de métropole)'");
    expect(relais).toContain("'les jours de travail de votre équipe (lundi à vendredi, fériés de métropole)'");
    // Textes d'un rythme (jamais les fériés) : deux fichiers, deux formes.
    expect(lire('src/renderer/features/workdays/team-rhythm-messages.ts')).toContain("if (rhythm === null) return 'lundi au vendredi';");
    expect(relais).toContain("if (r === null) return 'lundi à vendredi';");
    // Journal des jours de travail : jamais recalculé (Q3) ; le rythme y est écrit en jours, plus en code.
    const journal = lire('src/backend/modules/workcal/service.ts');
    expect(journal).toContain("(t === null ? 'lundi à vendredi' : rhythmSummary(JSON.parse(t) as WorkcalRhythm))");
    expect(journal).toContain('`rythme : ${rhythm === null ? \'lundi à vendredi\' : rhythmSummary(rhythm)}`');
    expect(journal).toContain('${text === null ? \'lundi à vendredi\' : rhythmSummary(JSON.parse(text) as WorkcalRhythm)}');
    // Guide 05 : exemple de rythme.
    expect(guide('05-phases-jalons.md')).toContain('(« +10 jours de travail » pour deux semaines lundi à vendredi ;');
    // Les anciennes lignes gardent leur forme : la formule neuve n'entre ni dans ces fichiers ni dans le Journal.
    for (const chemin of ['src/backend/modules/workcal/service.ts', 'src/renderer/features/sharing/relay-messages.ts', 'src/renderer/features/workdays/team-rhythm-messages.ts']) {
      expect(lire(chemin), chemin).not.toContain('hors fériés');
    }
  });

  it('6.6 guides des mots : 04 (deux passages de la ligne du planning), 06, 07 et 13 disent la formule [rouge attendu]', () => {
    const g04 = guide('04-projets-vues.md');
    expect(g04).toContain("sans réglage, l'équipe compte lundi à vendredi hors fériés, jours de départ : le samedi et le dimanche sont donc grisés");
    expect(g04).toContain('« lundi à vendredi hors fériés, jours de départ »');
    expect(guide('06-risques-budget.md')).toContain('sinon lundi à vendredi hors fériés, jours de départ.');
    expect(guide('07-portefeuille.md')).toContain('« lundi à vendredi hors fériés, jours de départ »');
    const g13 = guide('13-jours-de-travail.md');
    expect(g13).toContain('Sans réglage, l’application compte lundi à vendredi hors fériés, jours de départ.');
    // La puce des fériés de métropole reste telle quelle, en entier (QL-6 : la formule n'y entre pas).
    expect(g13.replace(/\s+/g, ' ')).toContain(
      '- **Jours fériés** : les fériés légaux de métropole sont proposés d’office et comptés comme non travaillés ; décochez un férié pour le travailler une année donnée. La case **Alsace-Moselle** ajoute le Vendredi saint et le 26 décembre. Les fériés d’outre-mer et les jours propres à votre structure se notent comme des fermetures.',
    );
  });
});
