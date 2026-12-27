/** Projet imaginaire pour l'aperçu d'un modèle de message (D-624) : des valeurs neutres, jamais celles d'un vrai projet. */
import type { CommunicationContext } from './model';

const text = (value: string) => ({ kind: 'text' as const, value });
const list = (...items: string[]) => ({ kind: 'list' as const, items, empty: '' });

export const EXAMPLE_CONTEXT: CommunicationContext = {
  projet: text('Projet d’exemple (EX-01)'),
  phase: text('Réalisation'),
  date: text('15 mars 2027'),
  auteur: text('Camille Exemple'),
  avancement: text('62 %'),
  retards: list('ACT-004 Valider la maquette, prévue le 8 mars 2027', 'ACT-009 Commander le matériel, prévu le 10 mars 2027'),
  blocages: list('ACT-012 Ouvrir les accès : en attente du prestataire'),
  decisions_attendues: list('DEC-003 Choisir la date de mise en service'),
  prochaine_reunion: text('Comité de suivi, le 22 mars 2027 à 10 h'),
  prochaine_action: text('ACT-015 Préparer la formation'),
  responsable: text('Dominique Exemple'),
  retards_responsable: list('ACT-004 Valider la maquette, prévue le 8 mars 2027'),
  risques: list('RSQ-002 Retard de livraison du matériel (élevé)'),
  reunion: text('Comité de suivi du 1er mars 2027'),
  version_compte_rendu: text('version 1, publiée le 2 mars 2027'),
  compte_rendu: { kind: 'sections', sections: [{ title: 'Décisions', body: 'La formation est avancée d’une semaine.' }, { title: 'Actions', body: '- Envoyer les invitations' }] },
  meteo: text('Nuageux au 12 mars 2027'),
  meteo_commentaire: text('Le calendrier reste tenable.'),
  fait_depuis: list('Terminé : ACT-002 Rédiger le cahier de recette'),
  ecarts: list('Mise en service : 5 jours de retard'),
};
