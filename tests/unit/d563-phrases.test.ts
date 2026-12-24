/**
 * D-563 — corpus de l'ajout rapide : des phrases de travail courantes, et ce que l'on doit y lire. Une date fausse est pire qu'une date non
 * reconnue : une tournure ambiguë laisse la phrase telle quelle.
 */
import { describe, expect, it } from 'vitest';
import { parseQuickAdd, type QuickAdd } from '../../src/core/domain/quick-add';

const projects = [
  { id: 'p1', name: 'Refonte du site', code: 'SITE' },
  { id: 'p2', name: 'Déménagement', code: 'DEM' },
];
const people = ['Marie Martin', 'Paul Durand'];
const THURSDAY = '2026-12-24';
const analyse = (text: string, today = THURSDAY, refused: string[] = []): QuickAdd => parseQuickAdd(text, { today, projects, people, refused });
const dateOf = (r: QuickAdd) => r.parts.flatMap((p) => (p.kind === 'date' ? [p.date.split('-').reverse().join('/')] : []))[0] ?? '-';
const minutesOf = (r: QuickAdd) => r.parts.flatMap((p) => (p.kind === 'minutes' ? [p.minutes] : []))[0] ?? '-';
const lines = (table: string) => table.split('\n').map((l) => l.trim()).filter(Boolean);
/** Ce qu'une analyse garantit toujours : des morceaux dans l'ordre, sans chevauchement, et aucune lettre perdue. */
const intact = (text: string, r: QuickAdd) => {
  let at = 0;
  for (const p of r.parts) {
    expect(p.start >= at && p.end > p.start && p.end <= text.length, text).toBe(true);
    at = p.end;
  }
  const letters = (s: string) => [...s.replace(/[^\p{L}\p{N}]/gu, '')].sort().join('');
  expect(letters(r.title + r.parts.map((p) => text.slice(p.start, p.end)).join('')), text).toBe(letters(text));
};
/** « phrase → titre | échéance | durée », lu un jeudi 24 décembre 2026. */
const reads = (table: string) =>
  it.each(lines(table))('%s', (line) => {
    const [text, wanted] = line.split(' → ') as [string, string];
    const r = analyse(text);
    intact(text, r);
    const [title, date = '-', minutes = '-'] = wanted.split('|').map((x) => x.trim());
    expect([r.title, dateOf(r), String(minutesOf(r))]).toEqual([title, date, minutes]);
  });
/** Rien n'est reconnu : le titre est la phrase même. */
const stays = (table: string) =>
  it.each(lines(table))('%s', (text) => {
    const r = analyse(text);
    expect([r.title, r.parts]).toEqual([text, []]);
  });

describe('jours proches et moments de la journée', () => {
  reads(`
    Point client demain matin → Point client | 25/12/2026
    Point client demain → Point client | 25/12/2026
    Demain matin, rappeler le garage → rappeler le garage | 25/12/2026
    Demain rappeler le garage → rappeler le garage | 25/12/2026
    Rappeler le garage dès que possible demain → Rappeler le garage dès que possible | 25/12/2026
    Rappeler le garage pour demain soir → Rappeler le garage | 25/12/2026
    Déjeuner avec le fournisseur après-demain midi → Déjeuner avec le fournisseur | 26/12/2026
    Déjeuner avec le fournisseur apres demain → Déjeuner avec le fournisseur | 26/12/2026
    Relire la note demain après-midi → Relire la note | 25/12/2026
    Relire la note demain en fin de journée → Relire la note | 25/12/2026
    Relire la note demain dans la matinée → Relire la note | 25/12/2026
    Relire la note demain en début d’après-midi → Relire la note | 25/12/2026
    Envoyer la facture ce soir → Envoyer la facture | 24/12/2026
    Envoyer la facture cet après-midi → Envoyer la facture | 24/12/2026
    Envoyer la facture ce matin → Envoyer la facture | 24/12/2026
    Envoyer la facture dans la journée → Envoyer la facture | 24/12/2026
    Envoyer la facture en fin de journée → Envoyer la facture | 24/12/2026
    Envoyer la facture avant ce soir → Envoyer la facture | 24/12/2026
    Envoyer la facture aujourd'hui avant 18h → Envoyer la facture avant 18h | 24/12/2026
    Répondre au courrier d'ici demain → Répondre au courrier | 25/12/2026
    Répondre au courrier demain au plus tard → Répondre au courrier | 25/12/2026
    Répondre au courrier au plus tard demain → Répondre au courrier | 25/12/2026
    Réserver la salle demain vendredi → Réserver la salle | 25/12/2026
    Réserver la salle demain, vendredi 25 décembre → Réserver la salle | 25/12/2026
    Point projet demain à 14h → Point projet à 14h | 25/12/2026
    Point projet demain à midi → Point projet à midi | 25/12/2026
    Point projet demain matin à 9h30 → Point projet à 9h30 | 25/12/2026
    Point projet demain 14h-15h → Point projet 14h-15h | 25/12/2026
    Point projet demain de 9h à 10h → Point projet de 9h à 10h | 25/12/2026
  `);
});

describe('jours de la semaine', () => {
  reads(`
    Appeler Paul lundi → Appeler Paul | 28/12/2026
    Lundi, appeler Paul → appeler Paul | 28/12/2026
    Lundi : appeler Paul → appeler Paul | 28/12/2026
    Appeler lundi le service paie → Appeler le service paie | 28/12/2026
    Appeler Paul ce lundi → Appeler Paul | 28/12/2026
    Appeler Paul lundi matin → Appeler Paul | 28/12/2026
    Appeler Paul lundi au matin → Appeler Paul | 28/12/2026
    Appeler Paul lundi prochain → Appeler Paul | 28/12/2026
    Appeler Paul le lundi prochain → Appeler Paul | 28/12/2026
    Appeler Paul jeudi → Appeler Paul | 31/12/2026
    Appeler Paul d'ici vendredi → Appeler Paul | 25/12/2026
    Appeler Paul d’ici à mardi → Appeler Paul | 29/12/2026
    Appeler Paul avant mercredi soir → Appeler Paul | 30/12/2026
    Appeler Paul pour mardi → Appeler Paul | 29/12/2026
    Appeler Paul mardi au plus tard → Appeler Paul | 29/12/2026
    Appeler Paul mardi dernier délai → Appeler Paul | 29/12/2026
    Ne pas oublier de payer avant lundi → Ne pas oublier de payer | 28/12/2026
    Relancer le prestataire lundi en huit → Relancer le prestataire | 04/01/2027
    Relancer le prestataire lundi en quinze → Relancer le prestataire | 11/01/2027
    Relancer le prestataire demain en huit → Relancer le prestataire | 01/01/2027
    Réunion de service le lundi 4 → Réunion de service | 04/01/2027
    Réunion de service lundi 4 janvier → Réunion de service | 04/01/2027
    Réunion de service lundi 04/01 → Réunion de service | 04/01/2027
    Réunion de service vendredi 8 à 14h → Réunion de service à 14h | 08/01/2027
    Réunion de service vendredi 8 avec Paul → Réunion de service avec Paul | 08/01/2027
    Réunion de service vendredi 1er → Réunion de service | 01/01/2027
    Réunion de service lundi de 9h à 10h → Réunion de service de 9h à 10h | 28/12/2026
    Réunion de service lundi à 14h → Réunion de service à 14h | 28/12/2026
    Envoyer le bilan vendredi de la semaine prochaine → Envoyer le bilan | 01/01/2027
    Envoyer le bilan mardi semaine prochaine → Envoyer le bilan | 29/12/2026
    Travailler lundi sur le dossier → Travailler sur le dossier | 28/12/2026
    LIVRER LE RAPPORT LUNDI → LIVRER LE RAPPORT | 28/12/2026
    livrer le rapport Lundi → livrer le rapport | 28/12/2026
  `);
});

describe('dates du calendrier', () => {
  reads(`
    Payer le loyer le 12 janvier → Payer le loyer | 12/01/2027
    Payer le loyer 12 janvier → Payer le loyer | 12/01/2027
    Payer le loyer avant le 12 janvier 2027 → Payer le loyer | 12/01/2027
    Payer le loyer le 12 janv. → Payer le loyer | 12/01/2027
    Payer le loyer 1er février → Payer le loyer | 01/02/2027
    Payer le loyer le 1 er février → Payer le loyer | 01/02/2027
    Payer le loyer le premier février → Payer le loyer | 01/02/2027
    Payer le loyer pour le 15 fevrier → Payer le loyer | 15/02/2027
    Payer le loyer le 15 AOÛT → Payer le loyer | 15/08/2027
    Payer le loyer le 31 décembre → Payer le loyer | 31/12/2026
    Payer le loyer le 24 décembre → Payer le loyer | 24/12/2026
    Payer le loyer le 12/01 → Payer le loyer | 12/01/2027
    Payer le loyer 31/12 → Payer le loyer | 31/12/2026
    Payer le loyer 05/01 → Payer le loyer | 05/01/2027
    Payer le loyer le 5/1 → Payer le loyer | 05/01/2027
    Payer le loyer le 12/01/2027 → Payer le loyer | 12/01/2027
    Payer le loyer 12/01/27 → Payer le loyer | 12/01/2027
    Payer le loyer au plus tard le 12 → Payer le loyer | 12/01/2027
    Payer le loyer le 12 au plus tard → Payer le loyer | 12/01/2027
    Payer le loyer le 12 à 14h → Payer le loyer à 14h | 12/01/2027
    Payer le loyer avant le 12 pour le garage → Payer le loyer pour le garage | 12/01/2027
    Payer le loyer le 1er → Payer le loyer | 01/01/2027
    Le 12 janvier, payer le loyer → payer le loyer | 12/01/2027
    Le 12 janvier payer le loyer → payer le loyer | 12/01/2027
    Payer le loyer le 3 mars → Payer le loyer | 03/03/2027
    Payer le loyer le 3 Mars → Payer le loyer | 03/03/2027
    PAYER LE LOYER 3 MARS → PAYER LE LOYER | 03/03/2027
  `);
});

describe('périodes et délais', () => {
  reads(`
    Livrer le rapport à la fin du mois → Livrer le rapport | 31/12/2026
    Livrer le rapport a la fin du mois → Livrer le rapport | 31/12/2026
    Livrer le rapport en fin de mois → Livrer le rapport | 31/12/2026
    Livrer le rapport avant la fin du mois → Livrer le rapport | 31/12/2026
    Livrer le rapport d'ici à la fin du mois → Livrer le rapport | 31/12/2026
    Livrer le rapport fin du mois prochain → Livrer le rapport | 31/01/2027
    Livrer le rapport à la fin du mois de janvier → Livrer le rapport | 31/01/2027
    Livrer le rapport fin janvier → Livrer le rapport | 31/01/2027
    Livrer le rapport d'ici fin février → Livrer le rapport | 28/02/2027
    Livrer le rapport fin janvier 2028 → Livrer le rapport | 31/01/2028
    Livrer le rapport à la mi-janvier → Livrer le rapport | 15/01/2027
    Livrer le rapport mi-mars → Livrer le rapport | 15/03/2027
    Livrer le rapport en fin de semaine → Livrer le rapport | 25/12/2026
    Livrer le rapport à la fin de la semaine → Livrer le rapport | 25/12/2026
    Livrer le rapport à la fin de la semaine prochaine → Livrer le rapport | 01/01/2027
    Livrer le rapport la semaine prochaine → Livrer le rapport | 28/12/2026
    Livrer le rapport le mois prochain → Livrer le rapport | 01/01/2027
    Livrer le rapport d'ici la fin de l'année → Livrer le rapport | 31/12/2026
    Livrer le rapport en fin d'année → Livrer le rapport | 31/12/2026
    Répondre à la structure sous 8 jours → Répondre à la structure | 01/01/2027
    Répondre à la structure sous trois jours → Répondre à la structure | 27/12/2026
    Répondre à la structure d'ici 3 semaines → Répondre à la structure | 14/01/2027
    Répondre à la structure d’ici deux jours → Répondre à la structure | 26/12/2026
    Répondre à la structure dans une semaine → Répondre à la structure | 31/12/2026
    Répondre à la structure dans quinze jours → Répondre à la structure | 08/01/2027
    Répondre à la structure dans 1 mois → Répondre à la structure | 24/01/2027
    Dans 3 jours, répondre à la structure → répondre à la structure | 27/12/2026
  `);
});

describe('deux dates : celle du document et l’échéance', () => {
  reads(`
    Envoyer le compte rendu de mardi demain → Envoyer le compte rendu de mardi | 25/12/2026
    Envoyer demain le compte rendu de mardi → Envoyer le compte rendu de mardi | 25/12/2026
    Envoyer le compte rendu de mardi pour lundi → Envoyer le compte rendu de mardi | 28/12/2026
    Envoyer le compte rendu du 12 décembre lundi → Envoyer le compte rendu du 12 décembre | 28/12/2026
    Envoyer le compte rendu du lundi 21 décembre d'ici vendredi → Envoyer le compte rendu du lundi 21 décembre | 25/12/2026
    Envoyer le compte rendu de la semaine dernière demain → Envoyer le compte rendu de la semaine dernière | 25/12/2026
    Préparer la réunion du 12 pour lundi → Préparer la réunion du 12 | 28/12/2026
    Préparer la réunion de demain ce soir → Préparer la réunion de demain | 24/12/2026
    Préparer la réunion prévue le 12 janvier avant lundi → Préparer la réunion prévue le 12 janvier | 28/12/2026
    Confirmer le rendez-vous de lundi à 14h demain → Confirmer le rendez-vous de lundi à 14h | 25/12/2026
    Résumer le séminaire du 5 au 7 janvier avant jeudi → Résumer le séminaire du 5 au 7 janvier | 31/12/2026
    Résumer le séminaire de lundi à mercredi demain → Résumer le séminaire de lundi à mercredi | 25/12/2026
    Résumer la réunion de demain vendredi pour lundi → Résumer la réunion de demain vendredi | 28/12/2026
    Lundi, livrer le rapport en fin de journée → livrer le rapport en fin de journée | 28/12/2026
    Payer la facture du 05/12 avant le 31/12 → Payer la facture du 05/12 | 31/12/2026
  `);
});

describe('durées', () => {
  reads(`
    Relire le contrat 2h → Relire le contrat | - | 120
    Relire le contrat 1h30 → Relire le contrat | - | 90
    Relire le contrat 1 h 30 min → Relire le contrat | - | 90
    Relire le contrat 1,5 h → Relire le contrat | - | 90
    Relire le contrat une demi-heure → Relire le contrat | - | 30
    Relire le contrat une heure et demie → Relire le contrat | - | 90
    Relire le contrat deux heures → Relire le contrat | - | 120
    Relire le contrat un quart d’heure → Relire le contrat | - | 15
    Relire le contrat en 45 minutes → Relire le contrat | - | 45
    Relire le contrat pendant 2h → Relire le contrat | - | 120
    Relire le contrat pendant 7h → Relire le contrat | - | 420
    Relire le contrat en 2h → Relire le contrat | - | 120
    Relire le contrat environ 30 min → Relire le contrat | - | 30
    Relire le contrat ~2h demain → Relire le contrat | 25/12/2026 | 120
    Relire le contrat demain environ 2h → Relire le contrat | 25/12/2026 | 120
    Relire le contrat, 30 min → Relire le contrat | - | 30
    Relire le contrat 30 min demain → Relire le contrat | 25/12/2026 | 30
    Relire le contrat 30 min avant demain → Relire le contrat | 25/12/2026 | 30
    Relire le contrat demain, 30 min → Relire le contrat | 25/12/2026 | 30
    Relire le contrat 2H LUNDI → Relire le contrat | 28/12/2026 | 120
    Relire le contrat lundi 30 min → Relire le contrat | 28/12/2026 | 30
    Relire le contrat 2 h demain matin → Relire le contrat | 25/12/2026 | 120
    Appel 15 min avec Paul → Appel avec Paul | - | 15
    30 min pour relire le contrat demain → pour relire le contrat | 25/12/2026 | 30
    Relire le contrat lundi matin 2h → Relire le contrat | 28/12/2026 | 120
    Relire le contrat 2 h 30 pour le comité → Relire le contrat pour le comité | - | 150
    Relire les comptes 30 min → Relire les comptes | - | 30
    Réunion 30 min à 14h → Réunion à 14h | - | 30
    Réunion 1h à 14h → Réunion à 14h | - | 60
    Réunion lundi 4 janvier 10h30 45 min → Réunion 10h30 | 04/01/2027 | 45
    Relire le contrat à 14h, 30 min → Relire le contrat à 14h | - | 30
  `);
});

describe('nombres, ponctuation, guillemets', () => {
  reads(`
    Vérifier (demain) → Vérifier | 25/12/2026
    Vérifier le devis (demain, 30 min) → Vérifier le devis | 25/12/2026 | 30
    Vérifier le devis (avant lundi) puis payer → Vérifier le devis puis payer | 28/12/2026
    Vérifier le devis (version 2, demain) → Vérifier le devis (version 2) | 25/12/2026
    Vérifier le devis (demain, version 2) → Vérifier le devis (version 2) | 25/12/2026
    Vérifier le devis, demain. → Vérifier le devis. | 25/12/2026
    Vérifier le devis / demain → Vérifier le devis | 25/12/2026
    Nettoyer /tmp/ demain → Nettoyer /tmp/ | 25/12/2026
    Vérifier la fonction calculer() demain → Vérifier la fonction calculer() | 25/12/2026
    Vérifier le fichier .env demain → Vérifier le fichier .env | 25/12/2026
    Vérifier le devis demain. → Vérifier le devis. | 25/12/2026
    Vérifier le devis demain ! → Vérifier le devis ! | 25/12/2026
    Vérifier le devis - demain → Vérifier le devis | 25/12/2026
    Vérifier le devis, demain, avec Paul → Vérifier le devis, avec Paul | 25/12/2026
    Réserver la salle 8 lundi → Réserver la salle 8 | 28/12/2026
    Réserver la salle 8 le 12 janvier → Réserver la salle 8 | 12/01/2027
    Installer Office 365 demain → Installer Office 365 | 25/12/2026
    Installer la version 1.2 avant vendredi → Installer la version 1.2 | 25/12/2026
    Relire l'article 12 demain → Relire l'article 12 | 25/12/2026
    Livrer au 12 rue des Lilas lundi → Livrer au 12 rue des Lilas | 28/12/2026
    Livrer 3 cartons lundi → Livrer 3 cartons | 28/12/2026
    Finir les 2/3 du rapport lundi → Finir les 2/3 du rapport | 28/12/2026
    Assurer le support 24/7 dès l'ouverture lundi → Assurer le support 24/7 dès l'ouverture | 28/12/2026
    Lire « Demain » lundi → Lire « Demain » | 28/12/2026
    Payer 1 250,50 € lundi → Payer 1 250,50 € | 28/12/2026
  `);
});

describe('phrases laissées telles quelles', () => {
  describe('la date appartient à autre chose', () => {
    stays(`
      Relire le compte rendu de lundi
      Relire le compte rendu du lundi 4 janvier
      Préparer la réunion du 12
      Préparer la réunion du 12/01
      Préparer la réunion de demain matin
      Préparer le dîner de ce soir
      Préparer le bilan de la fin du mois
      Préparer la réunion prévue lundi
      Préparer la réunion programmée le 12 janvier
      Lire les notes d'aujourd'hui
      Relancer la facture envoyée le 5 janvier
      Relancer le devis signé le 12/01/2027
      Vérifier les comptes au 31/12
      Vérifier l’effectif au 1er janvier
      Reporter la réunion à lundi
      Reporter la réunion au 12 janvier
      Reporter la réunion à la semaine prochaine
      Reporter la réunion à la fin du mois
      Reporter la réunion lundi
      Décaler le comité de lundi à mardi
      Préparer la semaine prochaine
      Organiser la semaine prochaine
      Payer la facture à 30 jours fin de mois
      Résumer la réunion de demain vendredi
      Lire « Demain »
      Lire "Vendredi ou la vie sauvage"
      Suivre la formation “Lundi sans écran”
      Relire la page demain.html
      Relire le dossier plan-demain
    `);
  });
  describe('plages, listes et répétitions', () => {
    stays(`
      Formation lundi et mardi
      Formation lundi, mardi et mercredi
      Formation lundi ou mardi
      Formation lundi/mardi
      Formation lundi-mardi
      Formation lundi puis jeudi
      Séminaire de lundi à mercredi
      Séminaire lundi à mercredi
      Séminaire du lundi au vendredi
      Séminaire du lundi 4 au vendredi 8 janvier
      Séminaire du 4 au 8 janvier
      Séminaire du 4 janvier au 8 janvier
      Séminaire les 4 et 5 janvier
      Séminaire les 4, 5 et 6 janvier
      Séminaire 4-8 janvier
      Séminaire 4 - 8 janvier
      Séminaire le 4/5 janvier
      Séminaire du 04/01 au 08/01
      Congés du 04/01/2027 au 08/01/2027
      Disponible entre lundi et jeudi
      Disponible entre le 4 et le 8 janvier
      Disponible entre Noël et le 31 décembre
      Disponible 24/12 - 04/01
      Disponible mardi et le 12 janvier
      Disponible le 12 et le 19
      Rappeler demain ou après-demain
      Rappeler soit lundi soit mardi
      Rappeler dans 2 ou 3 jours
      Rappeler dans 2-3 jours
      Absent jusqu'à lundi
      Absent jusqu'au 8 janvier
      Absent à partir de lundi
      Absent à partir du 4 janvier
      Absent depuis lundi
      Absent dès lundi
      Livrer lundi au plus tôt
      Livrer au plus tôt lundi
      Livrer n'importe quel lundi
      Absent sauf lundi
      Arroser les plantes le lundi
      Arroser les plantes tous les lundis
      Arroser les plantes chaque lundi matin
      Arroser les plantes un lundi sur deux
      Payer le loyer tous les 5 du mois
      Payer le loyer le premier lundi de janvier
      Payer le loyer le 1er de chaque mois
      Appeler Paul demain, puis Marie lundi
    `);
  });
  describe('passé, impossible ou trop vague', () => {
    stays(`
      Payer le loyer le 31/02
      Payer le loyer le 29 février
      Payer le loyer le 31 avril
      Payer le loyer le 12 décembre
      Payer le loyer le 12/12
      Payer le loyer le 12/12/2026
      Payer le loyer lundi 21 décembre
      Payer le loyer mardi 28 décembre
      Payer le loyer vendredi 13
      Payer le loyer lundi dernier
      Payer le loyer vendredi prochain
      Payer le loyer hier
      Payer le loyer fin novembre
      Payer le loyer début janvier
      Payer le loyer courant janvier
      Payer le loyer en janvier
      Payer le loyer vers le 12 janvier
      Relancer le fournisseur dans 2 semaines environ
      Relancer le fournisseur dans environ 2 semaines
      Payer le loyer après le 12 janvier
      Payer le loyer cette semaine
      Payer le loyer ce week-end
      Payer le loyer dans 3 jours ouvrés
      Payer le loyer dans quelques jours
      Payer le loyer dans un mois et demi
      Payer le loyer dans les 3 jours
      Payer le loyer 3 jours après la livraison
      Ne pas livrer avant lundi
      Ne rien envoyer avant le 12 janvier
      Pas de livraison avant lundi
    `);
  });
  describe('heures et durées d’autre chose', () => {
    stays(`
      Réunion à 14h
      Réunion 14h
      Réunion 14h-15h
      Réunion 14 h - 15 h
      Réunion 9h/10h
      Réunion de 9h30 à 11h
      Réunion entre 2h et 4h
      Réunion 14:30
      Prévenir Paul 5 min avant la réunion
      Prévenir Paul 10 min après
      Préparer 2h de formation
      Préparer une heure d'atelier
      Prévoir 2h
      Bloquer 2 h pour relire
      Compter 5 à 10 min
      Réunion 2h à 4h
      Réunion 5 min à 10 min
      Lire 2 h 30 pages
      Lire 2 fois 30 min
      Lire 1 h 90
      Attendre 5-10 min
      Sauvegarder toutes les 30 min
      Marcher 30 min par jour
      Rappeler sous 48h
      Rappeler d'ici 2h
      Poser une demi-journée
      Trouver une heure
      Télécharger 24h/24
      Livrer en 24h
      Livrer en 48h
      Veiller pendant 30h
      Rouler à 90 km/h
    `);
  });
  describe('nombres qui trompent', () => {
    stays(`
      Support 24/7
      Finir 2/3 du rapport
      Finir le 2/3 du rapport
      Relire le lot 10/12
      Relire l'article 12
      Réserver la salle 8
      Réserver lundi 2 salles
      Passer au 12 rue des Lilas
      Passer le 12 à Paul
      Prendre le 12 cartons
      Installer la version 1.2
      Installer la version 12.01
      Mettre à jour Office 365
      Payer la facture 2026-12-30
      Budget 2026/2027
      Note 12/20
      Acheter 3 Mars
      Parler du mois de mars
      Observer la planète Mars
      Travailler en mars
      Fêter les 12 ans du service
      Lire le chapitre 3
      Imprimer 12 exemplaires
      Préparer le lundi de Pâques
    `);
  });
});

describe('autres jours de départ', () => {
  /** Un tiret : rien de reconnu. Mercredi, samedi, dimanche 31 janvier, dimanche 28 février, jeudi 31 décembre, lundi 28 février 2028 (année bissextile). */
  const TODAYS = ['2026-12-23', '2026-12-26', '2027-01-31', '2027-02-28', '2026-12-31', '2028-02-28'];
  it.each(
    lines(`
      demain               | 24/12/2026 | 27/12/2026 | 01/02/2027 | 01/03/2027 | 01/01/2027 | 29/02/2028
      après-demain         | 25/12/2026 | 28/12/2026 | 02/02/2027 | 02/03/2027 | 02/01/2027 | 01/03/2028
      lundi                | 28/12/2026 | 28/12/2026 | 01/02/2027 | 01/03/2027 | 04/01/2027 | 06/03/2028
      lundi prochain       | 28/12/2026 | 28/12/2026 | 01/02/2027 | 01/03/2027 | 04/01/2027 | 06/03/2028
      vendredi prochain    | -          | 01/01/2027 | 05/02/2027 | 05/03/2027 | -          | -
      lundi en huit        | 04/01/2027 | 04/01/2027 | 08/02/2027 | 08/03/2027 | 11/01/2027 | -
      le lundi 1er         | -          | -          | 01/02/2027 | 01/03/2027 | -          | -
      le 29                | 29/12/2026 | 29/12/2026 | -          | 29/03/2027 | 29/01/2027 | 29/02/2028
      le 31                | 31/12/2026 | 31/12/2026 | 31/01/2027 | 31/03/2027 | 31/12/2026 | 31/03/2028
      le 29 février        | -          | -          | -          | -          | -          | 29/02/2028
      le 1er mars          | 01/03/2027 | 01/03/2027 | 01/03/2027 | 01/03/2027 | 01/03/2027 | 01/03/2028
      le 31 décembre       | 31/12/2026 | 31/12/2026 | -          | -          | 31/12/2026 | -
      le 15 décembre       | -          | -          | -          | -          | -          | -
      fin janvier          | 31/01/2027 | 31/01/2027 | 31/01/2027 | -          | 31/01/2027 | -
      fin février          | 28/02/2027 | 28/02/2027 | 28/02/2027 | 28/02/2027 | 28/02/2027 | 29/02/2028
      à la mi-mars         | 15/03/2027 | 15/03/2027 | 15/03/2027 | 15/03/2027 | 15/03/2027 | 15/03/2028
      à la fin du mois     | 31/12/2026 | 31/12/2026 | 31/01/2027 | 28/02/2027 | 31/12/2026 | 29/02/2028
      fin du mois prochain | 31/01/2027 | 31/01/2027 | 28/02/2027 | 31/03/2027 | 31/01/2027 | 31/03/2028
      le mois prochain     | 01/01/2027 | 01/01/2027 | 01/02/2027 | 01/03/2027 | 01/01/2027 | 01/03/2028
      en fin de semaine    | 25/12/2026 | -          | -          | -          | 01/01/2027 | 03/03/2028
      fin de la semaine prochaine | 01/01/2027 | 01/01/2027 | 05/02/2027 | 05/03/2027 | 08/01/2027 | 10/03/2028
      la semaine prochaine | 28/12/2026 | 28/12/2026 | 01/02/2027 | 01/03/2027 | 04/01/2027 | 06/03/2028
      dimanche de la semaine prochaine | 03/01/2027 | 03/01/2027 | 07/02/2027 | 07/03/2027 | 10/01/2027 | 12/03/2028
      dans 1 mois          | 23/01/2027 | 26/01/2027 | 28/02/2027 | 28/03/2027 | 31/01/2027 | 28/03/2028
      d'ici 3 semaines     | 13/01/2027 | 16/01/2027 | 21/02/2027 | 21/03/2027 | 21/01/2027 | 20/03/2028
      sous 8 jours         | 31/12/2026 | 03/01/2027 | 08/02/2027 | 08/03/2027 | 08/01/2027 | 07/03/2028
      en fin d'année       | 31/12/2026 | 31/12/2026 | 31/12/2027 | 31/12/2027 | 31/12/2026 | 31/12/2028
    `),
  )('%s', (line) => {
    const [words, ...dates] = line.split('|').map((x) => x.trim()) as [string, ...string[]];
    expect(TODAYS.map((today) => dateOf(analyse(`Livrer ${words}`, today)))).toEqual(dates);
    TODAYS.forEach((today, i) => expect(analyse(`Livrer ${words}`, today).title).toBe(dates[i] === '-' ? `Livrer ${words}` : 'Livrer'));
  });
});

describe('la même date, écrite et entourée autrement', () => {
  const WORDS: [string, string][] = [
    ['demain matin', '25/12/2026'], ['après-demain', '26/12/2026'], ["aujourd'hui", '24/12/2026'], ["d'ici vendredi", '25/12/2026'], ['pour lundi', '28/12/2026'], ['lundi en huit', '04/01/2027'],
    ['le lundi 4 janvier', '04/01/2027'], ['avant le 1er février', '01/02/2027'], ['le 12/01/2027', '12/01/2027'], ['à la fin du mois', '31/12/2026'], ['à la mi-janvier', '15/01/2027'], ['dans 3 jours', '27/12/2026'],
  ];
  const AROUND: [string, (w: string) => string, string][] = [
    ['en tête', (w) => `${w}, livrer le rapport`, 'livrer le rapport'],
    ['au milieu', (w) => `Livrer ${w} : le rapport`, 'Livrer : le rapport'],
    ['point final', (w) => `Livrer ${w}.`, 'Livrer.'],
    ['point d’exclamation collé', (w) => `Livrer ${w}!`, 'Livrer !'],
    ['parenthèses', (w) => `Livrer (${w}) le rapport`, 'Livrer le rapport'],
    ['tiret', (w) => `Livrer – ${w}`, 'Livrer'],
    ['majuscules', (w) => `LIVRER ${w.toUpperCase()}`, 'LIVRER'],
    ['sans accents', (w) => `Livrer ${w.normalize('NFD').replace(/[\u0300-\u036f]/g, '')}`, 'Livrer'],
    ['accents décomposés', (w) => `Livrer ${w.normalize('NFD')}`, 'Livrer'],
    ['apostrophe courbe', (w) => `Livrer ${w.replace(/'/g, '’')}`, 'Livrer'],
    ['espaces insécables', (w) => `Livrer\u00a0${w.replace(/ /g, '\u202f')}`, 'Livrer'],
    ['deux espaces', (w) => `Livrer  ${w.replace(/ /g, '  ')} `, 'Livrer'],
    ['projet et durée après', (w) => `Livrer ${w} #site 30 min`, 'Livrer'],
    ['projet collé à une virgule', (w) => `Livrer ${w},#site`, 'Livrer'],
    ['projet et personne avant', (w) => `Livrer #site @marie ${w}`, 'Livrer'],
  ];
  it.each(AROUND)('%s', (_name, around, title) => {
    for (const [words, date] of WORDS) {
      const text = around(words);
      const r = analyse(text);
      intact(text, r);
      expect([r.title, dateOf(r)], text).toEqual([title, date]);
      expect(r.unknown, text).toEqual([]);
    }
  });

  it('refusée, elle reste entière dans le titre et aucun de ses mots n’est relu autrement', () => {
    for (const [words] of WORDS) {
      const text = `Livrer le rapport ${words}`;
      const part = analyse(text).parts[0]!;
      const r = analyse(text, THURSDAY, [text.slice(part.start, part.end)]);
      expect([r.title, r.parts], text).toEqual([text, []]);
    }
  });
});

describe('projet, personne, priorité près d’une ponctuation', () => {
  it.each([
    ['Livrer (#site)', 'Livrer', ['project']],
    ['Livrer #site, demain', 'Livrer', ['project', 'date']],
    ['Livrer #site. Merci', 'Livrer. Merci', ['project']],
    ['Livrer [@Marie, #site]', 'Livrer', ['person', 'project']],
    ['Livrer @Marie: demain', 'Livrer', ['person', 'date']],
    ['Livrer demain !haute, #site', 'Livrer', ['date', 'priority', 'project']],
    ['Livrer #lundi', 'Livrer #lundi', []],
    ['Écrire à marie@demain.fr', 'Écrire à marie@demain.fr', []],
  ])('« %s »', (text, title, kinds) => {
    const r = analyse(text);
    intact(text, r);
    expect([r.title, r.parts.map((p) => p.kind)]).toEqual([title, kinds]);
  });
});

describe('textes extrêmes', () => {
  it('vide, espaces ou seule une date', () => {
    for (const text of ['', '   ', '\u00a0', '#', '@', '!', '()', '- - -']) expect(analyse(text).parts, JSON.stringify(text)).toEqual([]);
    expect(analyse('demain')).toMatchObject({ title: '', parts: [{ kind: 'date', date: '2026-12-25', start: 0, end: 6 }] });
  });

  it('un texte de 2 000 signes se lit sans bloquer la saisie', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ id: `x${i}`, name: `Projet numéro ${i} de la direction`, code: `P${i}` }));
    for (const piece of ['lundi ', 'à la fin du ', '1/', '1h ', 'd’ici ', '#a ', '@p ', '!', '( ', '« ', ' ', '1 ', 'le 12 janvier et ', 'pour avant ', "'", 'Relire le compte rendu de mardi demain, ']) {
      const text = piece.repeat(Math.ceil(2000 / piece.length)).slice(0, 2000);
      const start = performance.now();
      const r = parseQuickAdd(text, { today: THURSDAY, projects: many, people });
      expect(performance.now() - start, piece).toBeLessThan(500);
      intact(text, r);
      expect(new Set(r.unknown).size).toBe(r.unknown.length);
    }
  });
});
