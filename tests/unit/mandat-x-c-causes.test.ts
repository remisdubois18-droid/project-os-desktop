/**
 * Mandat D-288, tranche x-c-connecteurs (CH-388), S35-c : classement pur de la cause d'un échec de synchronisation.
 * Chaque erreur connue des connecteurs (textes écrits par `remote.ts`, `files.ts`, `sources/rest.ts`, `rate-limit.ts`,
 * `connectors/service.ts`) est essayée ; une erreur inconnue reste « cause non reconnue », jamais devinée.
 */
import { describe, expect, it } from 'vitest';
import { failureCause, failureCauseText, FAILURE_KIND_LABELS } from '../../src/core/connectors/failure-cause';
import { SYNC_FAILURE_KINDS } from '../../src/core/contracts/api/connectors';
import { truncatedSheetProblem } from '../../src/backend/modules/connectors/files';
import { rateDecision } from '../../src/core/connectors/rate-limit';

type Known = [texte: string, kind: (typeof SYNC_FAILURE_KINDS)[number], transient: boolean | null];

const host = 'dav.exemple.test';
const KNOWN: Known[] = [
  // Transport (remote.ts) : connexion.
  [`Le serveur « ${host} » n’a pas répondu entièrement dans le délai de 30 s : rien n’a été modifié. Relancez l’analyse.`, 'connection', true],
  [`Serveur « ${host} » injoignable (ECONNREFUSED) : vérifiez l’adresse et le réseau. Rien n’a été modifié.`, 'connection', true],
  [`Serveur « ${host} » injoignable (ENOTFOUND) : vérifiez l’adresse et le réseau. Rien n’a été modifié.`, 'connection', false],
  [`Serveur « ${host} » injoignable (ECONNRESET) : vérifiez l’adresse et le réseau. Rien n’a été modifié.`, 'connection', true],
  [`Serveur « ${host} » injoignable : vérifiez l’adresse et le réseau. Rien n’a été modifié.`, 'connection', null],
  // Certificat refusé (D-617) : réessayer n'y change rien.
  [`Serveur « ${host} » : certificat du serveur non reconnu (UNABLE_TO_VERIFY_LEAF_SIGNATURE). Voyez avec votre service informatique. Rien n’a été envoyé ni modifié.`, 'connection', false],
  ['Écriture du fichier distant : erreur du serveur (503). Réessayez plus tard ; rien n’a été modifié.', 'connection', true],
  ['Lecture du fichier distant : erreur du serveur (500). Réessayez plus tard ; rien n’a été modifié.', 'connection', true],
  [`Lecture de la source « ${host} » : erreur de l’outil (502). Réessayez plus tard ; rien n’est conclu ni écrit.`, 'connection', true],
  [`Lecture de la source « ${host} » : temps de lecture épuisé ; rien n’est conclu ni écrit.`, 'connection', true],
  ['Lecture du fichier distant : le serveur répond par une redirection (302), jamais suivie automatiquement. Vérifiez l’adresse. Rien n’a été modifié.', 'connection', false],
  [`Lecture de la source « ${host} » : l’outil répond par une redirection (301), jamais suivie automatiquement. Vérifiez l’adresse ; rien n’est conclu ni écrit.`, 'connection', false],
  ['Le serveur désigne une adresse refusée (https://autre.test) : aucune requête n’y est envoyée, le secret non plus. Rien n’a été modifié.', 'connection', false],
  ['Écriture du fichier distant : le dossier du fichier n’existe pas sur le serveur (409). Rien n’a été modifié.', 'connection', false],
  [`Lecture de la source « ${host} » : ressource introuvable (404). Vérifiez l’adresse de base et les paramètres ; rien n’est conclu ni écrit.`, 'connection', false],
  ['Le dossier du fichier n’existe plus : /partage/suivi. Rien n’a été modifié.', 'connection', false],
  // Droits.
  ['Lecture du fichier distant : accès refusé par le serveur (401). Vérifiez l’identifiant et le secret enregistrés. Rien n’a été modifié.', 'rights', false],
  ['Écriture du fichier distant : accès refusé par le serveur (403). Vérifiez l’identifiant et le secret enregistrés. Rien n’a été modifié.', 'rights', false],
  [`Lecture de la source « ${host} » : accès refusé par l’outil (401). Vérifiez le jeton ou le mot de passe enregistré. Le refus peut aussi venir d’un accès par API non activé côté outil : demandez à l’administrateur de l’outil ; rien n’est conclu ni écrit.`, 'rights', false],
  ['Aucun jeton enregistré dans le coffre du poste pour cette connexion.', 'rights', false],
  ['Aucun mot de passe d’application enregistré dans le coffre du poste pour cette connexion.', 'rights', false],
  ['Aucun jeton d’accès ni clé d’API enregistré dans le coffre du poste pour cette connexion.', 'rights', false],
  ['Le jeton enregistré dans le coffre du poste contient un retour à la ligne : il n’est pas envoyé. Ressaisissez-le. Rien n’est lu ni écrit.', 'rights', false],
  ['Le fichier « suivi.csv » ne peut pas être écrit : il est verrouillé ou protégé en écriture (ouvert dans un tableur ?). Fermez-le, puis relancez l’analyse. Rien n’a été modifié.', 'rights', false],
  // Format.
  [`Lecture de la source « ${host} » : réponse illisible (JSON attendu) ; rien n’est conclu ni écrit.`, 'format', false],
  ['Ce fichier ne peut pas être lu : son contenu ne ressemble pas à du texte ordinaire. Ouvrez-le dans votre tableur, puis enregistrez-le en « CSV UTF-8 ».', 'format', false],
  ['Ce fichier est enregistré dans une autre façon d’écrire le texte, que Project OS ne lit pas ici. Ouvrez-le dans votre tableur, puis enregistrez-le en « CSV UTF-8 ».', 'format', false],
  ['Ce fichier n’est pas un classeur XLSX lisible (archive endommagée, protégée par mot de passe ou d’un autre format).', 'format', false],
  ['La feuille « Suivi » n’existe pas dans ce classeur (feuilles : Feuille1).', 'format', false],
  ['« /partage/suivi » n’est pas un fichier.', 'format', false],
  ['L’encodage du fichier réécrit diffère de celui annoncé par l’analyse : rien n’a été modifié. Relancez l’analyse.', 'format', false],
  ['La référence A-3 figurerait sur plusieurs lignes du fichier après l’application : rien n’a été modifié. Relancez l’analyse.', 'format', false],
  ['Feuille « Suivi » : la cellule C4 contient une formule (ou un résultat de formule matricielle), que Project OS ne remplace jamais. Rien ne sera écrit.', 'format', false],
  ['Ligne 3 (A-2) : Certaines valeurs sont invalides. Rien n’a été modifié ; relancez l’analyse.', 'format', false],
  // Limite.
  ['Le fichier dépasse la taille maximale de 20 Mo pour un connecteur.', 'limit', false],
  ['Le classeur est trop volumineux une fois décompressé (plus de 200 Mo) pour un connecteur.', 'limit', false],
  ['La feuille est trop volumineuse pour un connecteur (Suivi).', 'limit', false],
  ['La source compte plus de 10 000 enregistrements : lecture arrêtée, rien n’est conclu ni écrit.', 'limit', false],
  [`Synchronisation refusée : ${truncatedSheetProblem({ sheet: 'Suivi', cellLimitAt: 'XFD12' })}`, 'limit', false],
  ['Écriture du fichier distant : espace insuffisant sur le serveur (507). Rien n’a été modifié.', 'limit', false],
  [(rateDecision({ limited: true, retryAfterMs: null, remaining: 0, resetMs: null }, 1000) as { reason: string }).reason, 'limit', true],
  [(rateDecision({ limited: true, retryAfterMs: 120_000, remaining: 0, resetMs: null }, 1000) as { reason: string }).reason, 'limit', true],
  // Modification concurrente.
  ['Écriture du fichier distant : le fichier a été modifié sur le serveur depuis sa lecture (412). Rien n’a été modifié ; relancez l’analyse.', 'concurrent', true],
  ['Le fichier distant a été modifié depuis sa lecture : rien n’a été modifié. Relancez l’analyse.', 'concurrent', true],
  ['Le fichier « suivi.csv » a été modifié pendant l’opération : rien n’a été modifié. Relancez l’analyse.', 'concurrent', true],
  ['Le projet a changé pendant l’écriture du fichier distant : rien n’a été modifié dans le projet. Relancez l’analyse.', 'concurrent', true],
  ['L’agenda a changé pendant la synchronisation : rien n’a été modifié dans le projet.', 'concurrent', true],
  ['Le fichier, les objets du projet ou la connexion ont changé depuis l’analyse : rien n’a été modifié. Vérifiez la nouvelle analyse puis confirmez à nouveau.', 'concurrent', true],
  ['Ligne 2 (A-1) : A-1 a été modifié depuis l’aperçu confirmé (révision 3 au lieu de 2). Rien n’a été modifié ; relancez l’analyse.', 'concurrent', true],
  ['Une synchronisation de cette connexion est déjà en cours : attendez sa fin, puis relancez l’analyse.', 'concurrent', true],
];

describe('S35-c — classement des causes d’échec (fonction pure)', () => {
  for (const [text, kind, transient] of KNOWN) {
    it(`${kind} : ${text.slice(0, 70)}…`, () => {
      expect(failureCause(text)).toEqual({ kind, transient });
    });
  }

  it('une erreur inconnue reste « cause non reconnue », jamais devinée (ni temporaire ni durable)', () => {
    for (const text of [
      'Écriture du fichier distant : réponse inattendue du serveur (418). Rien n’a été modifié.',
      `Lecture de la source « ${host} » : réponse inattendue de l’outil (400) ; rien n’est conclu ni écrit.`,
      'Quelque chose d’imprévu est arrivé.',
      '',
    ]) {
      expect(failureCause(text)).toEqual({ kind: 'unknown', transient: null });
    }
    expect(failureCause(null)).toEqual({ kind: 'unknown', transient: null });
  });

  it('un refus de la décision d’accès (code FORBIDDEN) est un refus de droits, quel que soit son texte', () => {
    expect(failureCause('Ligne 4 (A-3) : écriture non accordée. Rien n’a été modifié ; relancez l’analyse.', 'FORBIDDEN')).toEqual({ kind: 'rights', transient: false });
  });

  it('un mot clé dans un texte saisi (titre, nom de fichier) ne fait pas deviner la cause', () => {
    expect(failureCause('« Imprimante injoignable » : quelque chose d’imprévu. Rien n’a été modifié ; relancez l’analyse.')).toEqual({ kind: 'unknown', transient: null });
    expect(failureCause('Ligne 4 (« Dossier trop volumineux à classer ») : erreur imprévue.')).toEqual({ kind: 'unknown', transient: null });
  });

  it('une cause composée (échec après l’écriture du fichier) est classée par sa cause d’origine', () => {
    const inner = 'Écriture du fichier distant : erreur du serveur (503). Réessayez plus tard ; rien n’a été modifié.';
    expect(failureCause(`La synchronisation a échoué après l’écriture du fichier distant : ${inner}. Project OS n’a pas été modifié, mais le fichier « suivi.csv » a été réécrit sur le serveur.`)).toEqual({ kind: 'connection', transient: true });
  });

  it('chaque genre a ses mots ; le caractère temporaire est dit (« réessayez plus tard ») ou non', () => {
    expect(SYNC_FAILURE_KINDS.every((k) => FAILURE_KIND_LABELS[k].length > 0)).toBe(true);
    expect(failureCauseText({ kind: 'connection', transient: true })).toBe('Connexion à l’outil impossible — temporaire : réessayez plus tard');
    expect(failureCauseText({ kind: 'rights', transient: false })).toBe('Accès refusé (droits, identifiants ou fichier protégé) — durable : une action est nécessaire avant de réessayer');
    expect(failureCauseText({ kind: 'unknown', transient: null })).toBe('Cause non reconnue');
    expect(failureCauseText({ kind: 'connection', transient: null })).toBe('Connexion à l’outil impossible');
    for (const k of SYNC_FAILURE_KINDS) expect(failureCauseText({ kind: k, transient: null })).not.toMatch(/\(s\)|undefined/);
  });
});
