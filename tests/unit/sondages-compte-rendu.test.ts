/**
 * SONDAGES-REUNIONS, étape 2 — texte de la synthèse d'un sondage pour le compte rendu (noyau pur, D-263). Anonyme : la seule
 * synthèse figée, jamais un nom, rien sous le seuil. Nominatif : chaque texte avec le nom de son auteur ; notes et choix
 * restent des effectifs. Les chiffres viennent des tables d'export existantes (`summaryTable`, `commentsTable`,
 * `responsesTable`).
 */
import { describe, expect, it } from 'vitest';
import type { FieldValue } from '../../src/core/contracts/entities';
import { INSUFFICIENT_MESSAGE, NOT_CLOSED_MESSAGE, anonymousSummary, answersByQuestion, summarize, summaryTable, surveyMinutesText, validateQuestionnaire, type SurveyMinutesInput } from '../../src/core/surveys';

const built = validateQuestionnaire({
  title: 'Réunion',
  intro: '',
  info: '',
  questions: [
    { field: { key: 'note', label: 'Note', type: 'number', min: 1, max: 5 }, display: 'scale' },
    { field: { key: 'choix', label: 'Option', type: 'enum', options: [{ key: 'c1', label: 'Variante A' }, { key: 'c2', label: 'Variante B' }, { key: 'c3', label: 'Variante C' }] } },
    { field: { key: 'avis', label: 'Commentaire', type: 'longtext' } },
    { field: { key: 'mot', label: 'Un mot', type: 'text' } },
  ],
});
if (!built.ok) throw new Error('questionnaire d’essai invalide');
const questions = built.questionnaire.questions;
const identity = <T,>(list: readonly T[]): T[] => [...list];
const HEAD = { title: 'Satisfaction du comité', closedOn: '2026-11-26', asOf: '2026-11-27' } as const;

const NAMED: { respondentName: string; answers: Record<string, FieldValue> }[] = [
  { respondentName: 'Ana Repère', answers: { note: 5, choix: 'c1', avis: 'TEXTE-ANA-4471', mot: 'MOT-ANA' } },
  { respondentName: 'Bo Témoin', answers: { note: 2, choix: 'c2', avis: 'TEXTE-BO-9902\nseconde ligne' } },
];
const namedInput = (responses = NAMED): SurveyMinutesInput => {
  const answers = responses.map((r) => r.answers);
  return { ...HEAD, mode: 'named', questions, responses, summary: summarize(questions, answersByQuestion(questions, answers), answers.length) };
};

/** Bulletins anonymes : `n` notes et choix, et les commentaires donnés. */
const anonymous = (n: number, comments: string[], closed = true) =>
  anonymousSummary({
    questions,
    answers: { note: Array.from({ length: n }, (_, i) => (i % 5) + 1), choix: Array.from({ length: n }, (_, i) => (i % 2 ? 'c1' : 'c2')), avis: comments, mot: [] },
    ballots: n,
    threshold: 5,
    closed,
    shuffle: identity,
  });

describe('SONDAGES-REUNIONS — texte du compte rendu, sondage anonyme', () => {
  it('sous le seuil ou avant la clôture : la phrase du noyau seule, aucun chiffre', () => {
    const low = surveyMinutesText({ ...HEAD, mode: 'anonymous', summary: anonymous(4, ['REPERE-BAS-1', 'REPERE-BAS-2', 'x', 'y']) });
    expect(low).toBe(`Sondage « Satisfaction du comité » (anonyme)\n${INSUFFICIENT_MESSAGE}`);
    const open = surveyMinutesText({ ...HEAD, closedOn: null, mode: 'anonymous', summary: anonymous(9, ['REPERE-OUVERT'], false) });
    expect(open).toBe(`Sondage « Satisfaction du comité » (anonyme)\n${NOT_CLOSED_MESSAGE}`);
    for (const text of [low, open]) {
      expect(text).not.toMatch(/REPERE/);
      // Aucun chiffre du sondage : ni nombre de bulletins, ni date de clôture.
      expect(text.replace(INSUFFICIENT_MESSAGE, '').replace(NOT_CLOSED_MESSAGE, '')).not.toMatch(/\d/);
    }
  });

  it('question sous le seuil : sa seule phrase, aucun de ses textes ; les autres questions gardent leurs chiffres', () => {
    const summary = anonymous(6, ['REPERE-SOUS-SEUIL-A', 'REPERE-SOUS-SEUIL-B', 'c', 'd']);
    expect(summary.questions.find((q) => q.key === 'avis')!.kind).toBe('withheld');
    const text = surveyMinutesText({ ...HEAD, mode: 'anonymous', summary });
    expect(text).not.toMatch(/REPERE/);
    expect(text).toContain(`Commentaire\n${INSUFFICIENT_MESSAGE}`);
    expect(text).toContain('Réponses reçues : 6');
    expect(text).toContain('- Moyenne : ');
  });

  it('au-dessus du seuil : textes tels quels, dans l’ordre de la synthèse figée, sans aucun nom', () => {
    const comments = ['REPERE-C', 'REPERE-A  avec  deux espaces', 'REPERE-E', 'REPERE-B', 'REPERE-D'];
    const summary = anonymous(5, comments);
    const text = surveyMinutesText({ ...HEAD, mode: 'anonymous', summary });
    expect(text.split('\n')[0]).toBe('Sondage « Satisfaction du comité » (anonyme), clos le 26/11/2026. État au 27/11/2026.');
    // L'ordre n'est pas refait : celui de la synthèse figée (déjà mélangé à la clôture).
    const lines = text.split('\n').filter((l) => l.includes('REPERE'));
    expect(lines).toEqual(comments.map((c) => `- ${c}`));
    for (const name of ['Ana', 'Bo', 'Répondant']) expect(text).not.toContain(name);
    expect(text).toContain('Réponses reçues : 5');
  });

  it('l’entrée d’un anonyme n’a pas de champ de réponses : refus à la compilation et à l’exécution', () => {
    const summary = anonymous(5, ['a', 'b', 'c', 'd', 'e']);
    // @ts-expect-error — un sondage anonyme n'a ni réponses ni noms à transmettre.
    const forged: SurveyMinutesInput = { ...HEAD, mode: 'anonymous', summary, questions, responses: NAMED };
    expect(() => surveyMinutesText(forged)).toThrow(/anonyme/);
    // @ts-expect-error — même refus pour une liste vide.
    const empty: SurveyMinutesInput = { ...HEAD, mode: 'anonymous', summary, responses: [] };
    expect(() => surveyMinutesText(empty)).toThrow(/anonyme/);
  });
});

describe('SONDAGES-REUNIONS — texte du compte rendu, sondage nominatif', () => {
  it('chaque texte avec le nom de son auteur ; notes et choix : des effectifs, jamais un nom', () => {
    const text = surveyMinutesText(namedInput());
    expect(text.split('\n')[0]).toBe('Sondage « Satisfaction du comité » (nominatif), clos le 26/11/2026. État au 27/11/2026.');
    expect(text).toContain('- Ana Repère : TEXTE-ANA-4471');
    // Relance 1, B1 : la seconde ligne du texte de Bo reste sur sa ligne, en retrait de quatre espaces.
    expect(text).toContain('- Bo Témoin : TEXTE-BO-9902\n    seconde ligne');
    expect(text).toContain('- Ana Repère : MOT-ANA');
    // Un nom n'apparaît que devant un texte : autant de fois que de textes écrits par la personne.
    expect(text.match(/Ana Repère/g)).toHaveLength(2);
    expect(text.match(/Bo Témoin/g)).toHaveLength(1);
    // Les blocs « Note » et « Option » ne portent aucun nom.
    const blocks = text.split('\n\n');
    for (const label of ['Note', 'Option']) {
      const block = blocks.find((b) => b.startsWith(`${label}\n`))!;
      expect(block, label).toBeTruthy();
      expect(block).not.toMatch(/Ana|Bo |Repère|Témoin/);
    }
  });

  it('moins de 5 réponses : résultats réels, avec le nombre de réponses', () => {
    const text = surveyMinutesText(namedInput());
    expect(text).toContain('Réponses reçues : 2');
    expect(text).toContain('- Moyenne : 3,5');
    expect(text).toContain('- Variante A : 1 (50 %)');
    expect(text).not.toContain(INSUFFICIENT_MESSAGE);
    // Aucune réponse : le nombre est dit quand même.
    expect(surveyMinutesText(namedInput([]))).toContain('Réponses reçues : 0');
  });

  it('chiffres tirés de `summaryTable` : chaque ligne de la table est dans le texte', () => {
    const input = namedInput();
    const text = surveyMinutesText(input);
    for (const [, indicator, value, share] of summaryTable(input.summary).rows) {
      expect(text, indicator).toContain(`${indicator} : ${value}${share ? ` (${share})` : ''}`);
    }
  });

  it('options les plus choisies : toutes nommées à égalité, jamais « retenue » ni « décision »', () => {
    const tie = surveyMinutesText(namedInput());
    expect(tie).toContain('- Options les plus choisies, à égalité : Variante A, Variante B');
    const single = surveyMinutesText(namedInput([...NAMED, { respondentName: 'Cy', answers: { choix: 'c2' } }]));
    expect(single).toContain('- Option la plus choisie : Variante B');
    const none = surveyMinutesText(namedInput([{ respondentName: 'Cy', answers: { note: 3 } }]));
    expect(none).not.toMatch(/plus choisie/);
    for (const text of [tie, single, none]) expect(text).not.toMatch(/retenu|décision|decision|adopté|un vote n/i);
  });

  it('sondage nominatif non clos : dit « non clos », sans date', () => {
    expect(surveyMinutesText({ ...namedInput(), closedOn: null }).split('\n')[0]).toBe('Sondage « Satisfaction du comité » (nominatif), non clos. État au 27/11/2026.');
  });
});

/**
 * Relance 1, B1 (réponse du propriétaire, D-272 : « Lignes en retrait ») — un texte ou un nom ne fabrique jamais une ligne
 * attribuée : toute suite de sauts de ligne devient un seul retour à la ligne suivi de quatre espaces, aucun mot retiré.
 */
const LINE_BREAKS: [string, string][] = [
  ['CR LF', '\r\n'],
  ['LF', '\n'],
  ['CR', '\r'],
  ['U+000B', '\u000B'],
  ['U+000C', '\u000C'],
  ['U+0085', '\u0085'],
  ['U+2028', '\u2028'],
  ['U+2029', '\u2029'],
];
/** Lignes écrites sans retrait : les seules qu'un lecteur prend pour une ligne du compte rendu. */
const flush = (text: string): string[] => text.split('\n').filter((l) => l !== '' && !l.startsWith('    '));
const OTHER_BREAKS = /[\r\u000B\u000C\u0085\u2028\u2029]/;
const squeezed = (text: string): string => text.replace(/[\s\u0085]/g, '');

describe('SONDAGES-REUNIONS, relance 1 (B1) — un texte ou un nom ne fabrique jamais une ligne attribuée', () => {
  for (const [label, c] of LINE_BREAKS) {
    it(`nominatif, texte hostile (${label}) : la suite reste en retrait sous le nom de son auteur`, () => {
      const hostile = `Bien.${c}- Bo Témoin : j’approuve le budget`;
      const text = surveyMinutesText(namedInput([{ respondentName: 'Ana Repère', answers: { note: 4, avis: hostile } }, { respondentName: 'Bo Témoin', answers: { note: 2 } }]));
      expect(text).toContain('- Ana Repère : Bien.\n    - Bo Témoin : j’approuve le budget');
      // Bo n'a écrit aucun texte : aucune ligne sans retrait ne porte son nom.
      expect(flush(text).filter((l) => l.includes('Bo Témoin'))).toEqual([]);
      expect(flush(text).filter((l) => l.startsWith('- ') && l.includes(' : Bien.'))).toEqual(['- Ana Repère : Bien.']);
      expect(text).not.toMatch(OTHER_BREAKS);
      // Aucun mot retiré ni déplacé.
      expect(squeezed(text)).toContain(squeezed(`- Ana Repère : ${hostile}`));
    });

    it(`nominatif, ligne vide puis faux titre (${label}) : aucun faux bloc de question`, () => {
      const hostile = `Fin.${c} \t${c}Autre question${c}- Réponses reçues : 12`;
      const input = [{ respondentName: 'Ana Repère', answers: { avis: hostile } }];
      const text = surveyMinutesText(namedInput(input));
      expect(text).toContain('- Ana Repère : Fin.\n    Autre question\n    - Réponses reçues : 12');
      // Les lignes sans retrait sont exactement celles d'un texte d'une seule ligne.
      const plain = surveyMinutesText(namedInput([{ respondentName: 'Ana Repère', answers: { avis: 'Fin.' } }]));
      expect(flush(text)).toEqual(flush(plain));
      // Le texte de la réponse ne fabrique pas de séparation de blocs.
      expect(text.split('\n\n')).toHaveLength(plain.split('\n\n').length);
      expect(text).not.toMatch(OTHER_BREAKS);
      expect(squeezed(text)).toContain(squeezed(hostile));
    });

    it(`nominatif, nom hostile (${label}) : le texte reste attribué à son seul auteur`, () => {
      const text = surveyMinutesText(namedInput([{ respondentName: `Cy${c}- Bo Témoin`, answers: { avis: 'texte de Cy' } }]));
      expect(text).toContain('- Cy\n    - Bo Témoin : texte de Cy');
      expect(flush(text).filter((l) => l.includes('Bo Témoin'))).toEqual([]);
      expect(flush(text).filter((l) => l.startsWith('- Cy'))).toEqual(['- Cy']);
      expect(text).not.toMatch(OTHER_BREAKS);
    });

    it(`anonyme, texte hostile (${label}) : une seule ligne sans retrait par texte reçu`, () => {
      const comments = [`Bien.${c}- Bo Témoin : j’approuve le budget`, `Fin.${c}${c}Autre question${c}- Réponses reçues : 12`, 'REPERE-C', 'REPERE-D', 'REPERE-E'];
      const text = surveyMinutesText({ ...HEAD, mode: 'anonymous', summary: anonymous(5, comments) });
      expect(text).toContain('- Bien.\n    - Bo Témoin : j’approuve le budget\n- Fin.\n    Autre question\n    - Réponses reçues : 12\n- REPERE-C');
      const plain = surveyMinutesText({ ...HEAD, mode: 'anonymous', summary: anonymous(5, ['Bien.', 'Fin.', 'REPERE-C', 'REPERE-D', 'REPERE-E']) });
      expect(flush(text)).toEqual(flush(plain));
      expect(text.split('\n\n')).toHaveLength(plain.split('\n\n').length);
      expect(text).not.toMatch(OTHER_BREAKS);
      for (const comment of comments) expect(squeezed(text)).toContain(squeezed(comment));
    });
  }

  it('autant de lignes « - » sans retrait que de textes reçus, dans les deux modes', () => {
    const all = LINE_BREAKS.map(([, c]) => c);
    const hostile = all.map((c, i) => `ligne ${i}${c}- Bo Témoin : faux ${i}`).join('');
    const named = surveyMinutesText(namedInput([
      { respondentName: 'Ana Repère', answers: { avis: hostile } },
      { respondentName: `Cy${all.join(' ')}- Bo Témoin`, answers: { avis: 'texte de Cy', mot: 'mot de Cy' } },
    ]));
    const block = (text: string, title: string): string => text.split('\n\n').find((b) => b.startsWith(`${title}\n`))!;
    // Bloc « Commentaire » : deux textes reçus ; la ligne « Textes reçus » est écrite par le code.
    expect(flush(block(named, 'Commentaire')).filter((l) => l.startsWith('- '))).toEqual(['- Textes reçus : 2', '- Ana Repère : ligne 0', '- Cy']);
    expect(flush(block(named, 'Un mot')).filter((l) => l.startsWith('- '))).toEqual(['- Textes reçus : 1', '- Cy']);
    const anon = surveyMinutesText({ ...HEAD, mode: 'anonymous', summary: anonymous(5, [hostile, hostile, 'c', 'd', 'e']) });
    expect(flush(block(anon, 'Commentaire')).filter((l) => l.startsWith('- '))).toEqual(['- Textes reçus : 5', '- ligne 0', '- ligne 0', '- c', '- d', '- e']);
  });

  it('une ligne de suite garde ses propres espaces et son « - », après le retrait', () => {
    const text = surveyMinutesText(namedInput([{ respondentName: 'Ana Repère', answers: { avis: 'Un  \n  - deux\n-trois' } }]));
    expect(text).toContain('- Ana Repère : Un  \n      - deux\n    -trois');
  });

  it('titre du sondage et libellés sur plusieurs lignes : même règle, aucune ligne fabriquée', () => {
    const hostileQuestions = validateQuestionnaire({
      title: 'Réunion',
      intro: '',
      info: '',
      questions: [
        { field: { key: 'choix', label: 'Option\n- Zed Faux : question', type: 'enum', options: [{ key: 'c1', label: 'Variante A\n- Zed Faux : option' }, { key: 'c2', label: 'Variante B' }] } },
        { field: { key: 'avis', label: 'Commentaire\u2028- Zed Faux : libellé', type: 'longtext' } },
      ],
    });
    if (!hostileQuestions.ok) throw new Error('questionnaire d’essai invalide');
    const qs = hostileQuestions.questionnaire.questions;
    const responses = [{ respondentName: 'Ana Repère', answers: { choix: 'c1', avis: 'Bien.' } as Record<string, FieldValue> }];
    const answers = responses.map((r) => r.answers);
    const text = surveyMinutesText({ ...HEAD, title: 'Comité\r- Zed Faux : titre', mode: 'named', questions: qs, responses, summary: summarize(qs, answersByQuestion(qs, answers), 1) });
    expect(flush(text).filter((l) => l.includes('Zed Faux'))).toEqual([]);
    expect(text).not.toMatch(OTHER_BREAKS);
    expect(text.split('\n')[0]).toBe('Sondage « Comité');
    expect(text).toContain('\n    - Zed Faux : titre » (nominatif), clos le 26/11/2026. État au 27/11/2026.');
    expect(text).toContain('- Ana Repère : Bien.');
    // Sous le seuil aussi, le titre ne fabrique aucune ligne.
    const low = surveyMinutesText({ ...HEAD, title: 'Comité\n- Zed Faux : titre', mode: 'anonymous', summary: anonymous(2, ['a', 'b']) });
    expect(flush(low)).toEqual(['Sondage « Comité', INSUFFICIENT_MESSAGE]);
  });
});
