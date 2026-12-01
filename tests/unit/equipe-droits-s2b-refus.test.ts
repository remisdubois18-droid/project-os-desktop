/**
 * EQUIPE-DROITS, S2b, point 4 — mots des refus (conception § 2.2 ; phrase complétée par la coordination, réversible) :
 * « le compte « Paul » ne peut pas : Supprimer un objet. Il faut la Suppression sur « Tâches ». Demandez ce droit à une
 * personne qui gère les accès du projet. » Fonction pure : `decision.ts` n'est pas changé, le branchement est pour S3a.
 * Jamais un nom d'élément, une clé de type, une clé de rubrique ni un identifiant.
 */
import { describe, expect, it } from 'vitest';
import { PROFILE_RIGHT_LABELS, PROFILE_RUBRIC_LABELS, profileRefusalText } from '../../src/core/access';
import { ACCESS_RIGHTS, ACCESS_RUBRICS } from '../../src/core/contracts/api/access';
import { ALPHA, RULES, SECRET, TYPES } from './equipe-droits-s2b-monde';

const END = 'Demandez ce droit à une personne qui gère les accès du projet.';

describe('S2b, point 4 : phrase du refus', () => {
  it('phrase entière, pour chaque droit, sur une rubrique', () => {
    expect(profileRefusalText({ accountName: 'Paul', label: 'Supprimer un objet', rubric: 'taches', right: 'delete' })).toBe(
      'le compte « Paul » ne peut pas : Supprimer un objet. Il faut la Suppression sur « Tâches ». Demandez ce droit à une personne qui gère les accès du projet.',
    );
    expect(profileRefusalText({ accountName: 'Paul', label: 'Modifier un objet', rubric: 'budget', right: 'edit' })).toBe(
      'le compte « Paul » ne peut pas : Modifier un objet. Il faut la Modification sur « Budget ». Demandez ce droit à une personne qui gère les accès du projet.',
    );
    // La Lecture porte sur le projet entier, jamais sur une rubrique : la rubrique reçue n'est pas dite.
    expect(profileRefusalText({ accountName: 'Tom', label: 'Lire un objet', rubric: 'taches', right: 'read' })).toBe(
      'le compte « Tom » ne peut pas : Lire un objet. Il faut la Lecture du projet. Demandez ce droit à une personne qui gère les accès du projet.',
    );
  });

  it('« toutes » : sur toutes les rubriques ; `null` : la phrase du milieu est omise', () => {
    expect(profileRefusalText({ accountName: 'Paul', label: 'Archiver des cartes', rubric: 'toutes', right: 'delete' })).toBe(
      'le compte « Paul » ne peut pas : Archiver des cartes. Il faut la Suppression sur toutes les rubriques. Demandez ce droit à une personne qui gère les accès du projet.',
    );
    expect(profileRefusalText({ accountName: 'Paul', label: 'Importer un fichier', rubric: 'toutes', right: 'edit' })).toBe(
      'le compte « Paul » ne peut pas : Importer un fichier. Il faut la Modification sur toutes les rubriques. Demandez ce droit à une personne qui gère les accès du projet.',
    );
    for (const right of ACCESS_RIGHTS) {
      expect(profileRefusalText({ accountName: 'Paul', label: 'Supprimer le projet', rubric: null, right }), right).toBe(
        'le compte « Paul » ne peut pas : Supprimer le projet. Demandez ce droit à une personne qui gère les accès du projet.',
      );
    }
  });

  it('chaque rubrique et chaque droit : le libellé montré à l’écran, jamais la clé', () => {
    for (const rubric of ACCESS_RUBRICS) {
      for (const right of ['edit', 'delete'] as const) {
        const text = profileRefusalText({ accountName: 'Paul', label: 'Modifier un objet', rubric, right });
        expect(text, `${rubric} ${right}`).toBe(`le compte « Paul » ne peut pas : Modifier un objet. Il faut la ${PROFILE_RIGHT_LABELS[right]} sur « ${PROFILE_RUBRIC_LABELS[rubric].label} ». ${END}`);
      }
    }
  });

  it('une rubrique ou un droit inconnu (clé de type, identifiant, valeur d’un autre poste) n’est jamais recopié : la phrase du milieu est omise', () => {
    const bare = `le compte « Paul » ne peut pas : Modifier un objet. ${END}`;
    for (const intruder of [...TYPES.map((t) => t.key), ALPHA, SECRET, 'objet-action', '', 'Toutes', 'constructor', '__proto__', 42, undefined, {}]) {
      expect(profileRefusalText({ accountName: 'Paul', label: 'Modifier un objet', rubric: intruder as never, right: 'edit' }), String(intruder)).toBe(bare);
      expect(profileRefusalText({ accountName: 'Paul', label: 'Modifier un objet', rubric: 'taches', right: intruder as never }), String(intruder)).toBe(bare);
    }
  });

  it('sur tout le catalogue : la phrase ne contient que le nom du compte, le libellé du catalogue et des mots fixes', () => {
    const typeKeys = TYPES.map((t) => t.key);
    const rubrics = [...ACCESS_RUBRICS, 'toutes', null] as const;
    let n = 0;
    for (const r of RULES.values()) {
      for (const rubric of rubrics) {
        for (const right of ACCESS_RIGHTS) {
          const text = profileRefusalText({ accountName: 'Paul', label: r.label, rubric, right });
          n += 1;
          // Une fois le nom du compte et le libellé retirés, il ne reste que des mots fixes : ni méthode, ni clé, ni identifiant.
          const rest = text.replace('le compte « Paul » ne peut pas : ', '').replace(`${r.label}. `, '');
          const middle = rest.replace(END, '').trim();
          const allowed = new Set(['', 'Il faut la Lecture du projet.', ...(['edit', 'delete'] as const).flatMap((x) => [`Il faut la ${PROFILE_RIGHT_LABELS[x]} sur toutes les rubriques.`, ...ACCESS_RUBRICS.map((k) => `Il faut la ${PROFILE_RIGHT_LABELS[x]} sur « ${PROFILE_RUBRIC_LABELS[k].label} ».`)])]);
          expect(allowed.has(middle), `${r.method} : « ${middle} »`).toBe(true);
          expect(text.endsWith(END)).toBe(true);
          if (!r.label.includes(r.method)) expect(text.includes(r.method), r.method).toBe(false);
          expect(text.includes(ALPHA) || text.includes(SECRET)).toBe(false);
          for (const k of typeKeys) expect(middle.includes(`« ${k} »`) || middle.includes(`:${k}`), k).toBe(false);
          for (const k of ACCESS_RUBRICS) if (PROFILE_RUBRIC_LABELS[k].label.toLowerCase() !== k) expect(middle.includes(k), k).toBe(false);
        }
      }
    }
    expect(n).toBe(RULES.size * 11 * 3);
  });
});
