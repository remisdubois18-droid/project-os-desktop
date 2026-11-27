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

/**
 * Relance 2 (réponse 7 du propriétaire, D-272 : « Les réduire à un espace ») — dans un texte, un nom, un titre ou un libellé
 * écrit au compte rendu, une suite d'au moins dix caractères blancs ou invisibles sur une même ligne devient une seule espace,
 * avant la mise en retrait ; une suite plus courte reste telle quelle ; aucun mot retiré ; le retrait du code n'est pas touché.
 */
const cp = (code: number): [string, string] => [`U+${code.toString(16).toUpperCase().padStart(4, '0')}`, String.fromCodePoint(code)];
/** Blancs de la consigne (point 1), plus U+1680 et U+180E (recalage R3.1). */
const BLANKS: [string, string][] = [0x20, 0x09, 0xa0, 0x1680, 0x180e, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x202f, 0x205f, 0x3000].map(cp);
/** Caractères sans rien de visible, comptés par `isBlankText` (formats et remplisseurs), dont un hors du plan de base. */
const INVISIBLES: [string, string][] = [0xad, 0x34f, 0x115f, 0x1160, 0x200b, 0x200c, 0x200d, 0x2060, 0x2800, 0x3164, 0xfeff, 0xffa0, 0xe0020].map(cp);
const COUNTED = [...BLANKS, ...INVISIBLES];
/** Longueurs gardées telles quelles (sous le seuil de dix) et longueurs réduites. */
const KEPT = [1, 2, 9];
const REDUCED = [10, 200];
/** Texte sans aucun blanc ni caractère `c` : ce qui reste ne doit jamais changer. */
const wordsOf = (text: string, c: string): string => [...text].filter((ch) => ch !== c && !/[\s\u0085]/.test(ch)).join('');
/** Questions d'essai dont le libellé du commentaire et celui de la première option sont remplacés (sans repasser par la saisie). */
const relabelled = (comment: string, option: string) =>
  questions.map((q) => {
    if (q.field.key === 'avis') return { ...q, field: { ...q.field, label: comment } };
    if (q.field.key === 'choix' && q.field.type === 'enum') return { ...q, field: { ...q.field, options: q.field.options!.map((o) => (o.key === 'c1' ? { ...o, label: option } : o)) } };
    return q;
  });

describe('SONDAGES-REUNIONS, relance 2 — les très longs blancs deviennent une espace', () => {
  for (const [label, c] of COUNTED) {
    it(`nominatif (${label}) : texte, nom, titre et libellés — suite de 10 ou de 200 réduite, suite de 1, 2 ou 9 gardée`, () => {
      for (const n of [...KEPT, ...REDUCED]) {
        const run = c.repeat(n);
        const out = REDUCED.includes(n) ? ' ' : run;
        const typed = `Bien.${run}- Bo Témoin : j’approuve`;
        const qs = relabelled(`Commentaire${run}- Zed Faux : libellé`, `Variante${run}A`);
        const responses = [{ respondentName: `Ana${run}Repère`, answers: { choix: 'c1', avis: typed } as Record<string, FieldValue> }];
        const answers = responses.map((r) => r.answers);
        const text = surveyMinutesText({ ...HEAD, title: `Comité${run}du jour`, mode: 'named', questions: qs, responses, summary: summarize(qs, answersByQuestion(qs, answers), 1) });
        const lines = text.split('\n');
        expect(lines[0], `titre, ${n}`).toBe(`Sondage « Comité${out}du jour » (nominatif), clos le 26/11/2026. État au 27/11/2026.`);
        expect(lines, `libellé de question, ${n}`).toContain(`Commentaire${out}- Zed Faux : libellé`);
        expect(lines, `libellé d’option, ${n}`).toContain(`- Variante${out}A : 1 (100 %)`);
        expect(lines, `option la plus choisie, ${n}`).toContain(`- Option la plus choisie : Variante${out}A`);
        expect(lines, `nom et texte, ${n}`).toContain(`- Ana${out}Repère : Bien.${out}- Bo Témoin : j’approuve`);
        // Aucun mot retiré ni déplacé : hors blancs, le texte est celui d'une saisie sans cette suite.
        const plainQs = relabelled('Commentaire- Zed Faux : libellé', 'VarianteA');
        const plain = surveyMinutesText({ ...HEAD, title: 'Comitédu jour', mode: 'named', questions: plainQs, responses: [{ respondentName: 'AnaRepère', answers: { choix: 'c1', avis: 'Bien.- Bo Témoin : j’approuve' } }], summary: summarize(plainQs, answersByQuestion(plainQs, answers), 1) });
        expect(wordsOf(text, c), `mots, ${n}`).toBe(wordsOf(plain, c));
        // Réduite : plus aucune suite de dix blancs, et plus aucun de ces caractères si ce n'est pas l'espace.
        if (REDUCED.includes(n)) {
          expect(text, `suite, ${n}`).not.toMatch(/[^\S\n]{10,}/);
          if (c !== ' ') expect(text.includes(c), `caractère, ${n}`).toBe(false);
        }
      }
    });

    it(`anonyme (${label}) : texte, titre et libellés — suite de 10 ou de 200 réduite, suite de 1, 2 ou 9 gardée`, () => {
      for (const n of [...KEPT, ...REDUCED]) {
        const run = c.repeat(n);
        const out = REDUCED.includes(n) ? ' ' : run;
        const qs = relabelled(`Commentaire${run}- Zed Faux : libellé`, `Variante${run}A`);
        const comments = [`Bien.${run}- Bo Témoin : j’approuve`, 'REPERE-B', 'REPERE-C', 'REPERE-D', 'REPERE-E'];
        const summary = anonymousSummary({ questions: qs, answers: { note: [1, 2, 3, 4, 5], choix: ['c1', 'c1', 'c1', 'c2', 'c1'], avis: comments, mot: [] }, ballots: 5, threshold: 5, closed: true, shuffle: identity });
        const text = surveyMinutesText({ ...HEAD, title: `Comité${run}du jour`, mode: 'anonymous', summary });
        const lines = text.split('\n');
        expect(lines[0], `titre, ${n}`).toBe(`Sondage « Comité${out}du jour » (anonyme), clos le 26/11/2026. État au 27/11/2026.`);
        expect(lines, `libellé de question, ${n}`).toContain(`Commentaire${out}- Zed Faux : libellé`);
        expect(lines, `libellé d’option, ${n}`).toContain(`- Variante${out}A : 4 (80 %)`);
        expect(lines, `option la plus choisie, ${n}`).toContain(`- Option la plus choisie : Variante${out}A`);
        expect(lines, `texte, ${n}`).toContain(`- Bien.${out}- Bo Témoin : j’approuve`);
        if (REDUCED.includes(n)) {
          expect(text, `suite, ${n}`).not.toMatch(/[^\S\n]{10,}/);
          if (c !== ' ') expect(text.includes(c), `caractère, ${n}`).toBe(false);
        }
        // Sous le seuil d'anonymat aussi, le titre est écrit par la même règle.
        const low = surveyMinutesText({ ...HEAD, title: `Comité${run}du jour`, mode: 'anonymous', summary: anonymous(2, ['a', 'b']) });
        expect(low, `sous le seuil, ${n}`).toBe(`Sondage « Comité${out}du jour » (anonyme)\n${INSUFFICIENT_MESSAGE}`);
      }
    });
  }

  const one = (avis: string, respondentName = 'Ana Repère'): string => {
    const block = surveyMinutesText(namedInput([{ respondentName, answers: { avis } }])).split('\n\n').find((b) => b.startsWith('Commentaire\n'))!;
    return block.split('\n').slice(2).join('\n');
  };

  it('le cas de la question : « Bien. », 200 espaces, « - Bo Témoin : j’approuve » tient sur une seule ligne, attribuée à Ana', () => {
    const typed = `Bien.${' '.repeat(200)}- Bo Témoin : j’approuve`;
    expect(one(typed)).toBe('- Ana Repère : Bien. - Bo Témoin : j’approuve');
    // Le texte reçu n'est pas modifié (chaîne d'entrée intacte, 200 espaces).
    expect(typed).toHaveLength(5 + 200 + 24);
    const anon = surveyMinutesText({ ...HEAD, mode: 'anonymous', summary: anonymous(5, [typed, 'b', 'c', 'd', 'e']) });
    expect(anon.split('\n')).toContain('- Bien. - Bo Témoin : j’approuve');
  });

  it('blancs mêlés : une suite de dix caractères différents devient une espace ; neuf restent tels quels', () => {
    const ten = ' \t\u00A0\u2003\u200A\u202F\u205F\u3000\u1680\t';
    expect([...ten]).toHaveLength(10);
    expect(one(`Bien.${ten}fin`)).toBe('- Ana Repère : Bien. fin');
    const nine = ten.slice(0, 9);
    expect(one(`Bien.${nine}fin`)).toBe(`- Ana Repère : Bien.${nine}fin`);
    const all = BLANKS.map(([, c]) => c).join('');
    expect(one(`Bien.${all.repeat(11)}fin`, `Ana${all}Repère`)).toBe('- Ana Repère : Bien. fin');
  });

  it('un caractère sans chasse entre deux blancs compte dans la suite (isBlankText)', () => {
    for (const [label, z] of INVISIBLES) {
      // 5 espaces, un invisible, 4 espaces : dix caractères de suite, une espace.
      expect(one(`Bien.     ${z}    - Bo Témoin : faux`), label).toBe('- Ana Repère : Bien. - Bo Témoin : faux');
      // Alternance espace et invisible, 100 fois : une seule suite.
      expect(one(`Bien.${` ${z}`.repeat(100)}- Bo Témoin : faux`), label).toBe('- Ana Repère : Bien. - Bo Témoin : faux');
      // 4 espaces, un invisible, 4 espaces : neuf caractères, gardés.
      expect(one(`Bien.    ${z}    fin`), label).toBe(`- Ana Repère : Bien.    ${z}    fin`);
    }
  });

  it('en tête et en fin de ligne : la suite devient une espace, première ligne comme ligne de suite', () => {
    const run = ' \t'.repeat(100);
    expect(one(`${run}Début${run}`)).toBe('- Ana Repère :  Début ');
    expect(one(`${run}Début${run}\n${run}suite${run}`)).toBe('- Ana Repère :  Début \n     suite ');
    expect(one('texte', `${run}Ana${run}`)).toBe('-  Ana  : texte');
  });

  for (const [label, c] of LINE_BREAKS) {
    it(`à côté d’un saut de ligne (${label}) : le saut de ligne reste, chaque ligne est réduite pour elle-même`, () => {
      // Cinq blancs de chaque côté : aucune ligne n'en porte dix, rien n'est réduit et le saut de ligne n'est pas avalé.
      expect(one(`a     ${c}     b`)).toBe('- Ana Repère : a     \n         b');
      // 200 de chaque côté : une espace de chaque côté, le saut de ligne et le retrait de quatre espaces restent.
      const run = ' '.repeat(200);
      expect(one(`a${run}${c}${run}- Bo Témoin : faux`)).toBe('- Ana Repère : a \n     - Bo Témoin : faux');
      expect(one('texte de Cy', `Cy${run}${c}${run}- Bo Témoin`)).toBe('- Cy \n     - Bo Témoin : texte de Cy');
      // Une ligne faite de blancs seuls entre deux sauts de ligne : toujours un seul retour à la ligne.
      expect(one(`a${c}${run}${c}b`)).toBe('- Ana Repère : a\n    b');
    });
  }

  it('le retrait écrit par le code n’est pas touché : une ligne de suite garde ses blancs courts après les quatre espaces', () => {
    // Six espaces saisis en tête d'une ligne de suite : quatre (retrait) + six = dix espaces écrits, non réduits.
    expect(one('Un\n      six')).toBe(`- Ana Repère : Un\n${' '.repeat(10)}six`);
    expect(one('Un\n         neuf')).toBe(`- Ana Repère : Un\n${' '.repeat(13)}neuf`);
    // Dix espaces saisis : une espace, après le retrait intact.
    expect(one('Un\n          dix')).toBe('- Ana Repère : Un\n     dix');
    // Toute ligne de suite commence par le retrait exact.
    for (const line of one(`Un\n${' '.repeat(300)}deux\n\t\t\t\t\t\t\t\t\t\t\t\ttrois`).split('\n').slice(1)) expect(line.startsWith('    ')).toBe(true);
  });
});
