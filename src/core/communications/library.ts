/**
 * Bibliothèque des communications standard (COM-1a) : textes génériques fournis en code, sans règle propre à une
 * organisation. **Brouillon à valider par le propriétaire** (liste D1 du cadrage P2-COMM) : jamais une règle. La
 * personne qui pilote le projet les copie dans son espace « Communications », puis les modifie ou les remplace.
 * COM-1a livre six communications ; le reste de la liste validée viendra avec COM-1b.
 */
import type { StandardCommunication } from './model';

const SIGNATURE = 'Cordialement,\n{{auteur}}';

export const STANDARD_COMMUNICATIONS: readonly StandardCommunication[] = [
  {
    key: 'avancement',
    title: 'Point d’avancement',
    purpose: 'Donner l’état du projet : avancement, retards, décisions attendues, prochaines échéances.',
    subject: '{{projet}} — Point d’avancement du {{date}}',
    body: [
      'Bonjour,',
      '',
      'Voici le point d’avancement du projet {{projet}} au {{date}}.',
      '',
      '## Avancement',
      '{{avancement}}',
      '',
      '## Retards',
      '{{retards}}',
      '',
      '## Décisions attendues',
      '{{decisions_attendues}}',
      '',
      '## Prochaine réunion',
      '{{prochaine_reunion}}',
      '',
      '## Prochaine action',
      '{{prochaine_action}}',
      '',
      SIGNATURE,
    ].join('\n'),
  },
  {
    key: 'compte_rendu',
    title: 'Compte rendu de réunion',
    purpose: 'Diffuser la dernière version publiée du compte rendu d’une réunion, section par section.',
    subject: '{{projet}} — Compte rendu : {{reunion}}',
    body: ['Bonjour,', '', 'Veuillez trouver ci-dessous le compte rendu de la réunion {{reunion}} ({{version_compte_rendu}}).', '', '{{compte_rendu}}', '', SIGNATURE].join('\n'),
  },
  {
    key: 'decision',
    title: 'Demande de décision',
    purpose: 'Demander les décisions en attente qui conditionnent l’avancement du projet.',
    subject: '{{projet}} — Décision attendue',
    body: [
      'Bonjour,',
      '',
      'Pour poursuivre le projet {{projet}}, les décisions suivantes sont attendues :',
      '',
      '{{decisions_attendues}}',
      '',
      'Pouvez-vous me communiquer votre décision ?',
      '',
      SIGNATURE,
    ].join('\n'),
  },
  {
    key: 'relance',
    title: 'Relance d’éléments en retard',
    purpose: 'Relancer un responsable choisi sur ses éléments en retard.',
    subject: '{{projet}} — Relance : éléments en retard',
    body: [
      'Bonjour {{responsable}},',
      '',
      'Au {{date}}, les éléments suivants, dont vous avez la charge, sont en retard sur le projet {{projet}} :',
      '',
      '{{retards_responsable}}',
      '',
      'Pouvez-vous me confirmer où vous en êtes et à quelle date ils seront traités ?',
      '',
      SIGNATURE,
    ].join('\n'),
  },
  {
    key: 'alerte_retard',
    title: 'Alerte de retard',
    purpose: 'Alerter sur l’ensemble des éléments en retard ou bloqués du projet.',
    subject: '{{projet}} — Alerte : retards au {{date}}',
    body: [
      'Bonjour,',
      '',
      'Au {{date}}, le projet {{projet}} présente des retards.',
      '',
      '## Éléments en retard',
      '{{retards}}',
      '',
      '## Éléments bloqués',
      '{{blocages}}',
      '',
      '## Prochaine action',
      '{{prochaine_action}}',
      '',
      SIGNATURE,
    ].join('\n'),
  },
  {
    key: 'alerte_risque',
    title: 'Alerte de risque',
    purpose: 'Alerter sur les risques ouverts du projet, du plus critique au moins critique.',
    subject: '{{projet}} — Alerte : risques à surveiller au {{date}}',
    body: [
      'Bonjour,',
      '',
      'Au {{date}}, voici les risques ouverts du projet {{projet}} :',
      '',
      '{{risques}}',
      '',
      'Merci de me dire si une décision ou une action de traitement est attendue.',
      '',
      SIGNATURE,
    ].join('\n'),
  },
];

export function standardCommunication(key: string): StandardCommunication | undefined {
  return STANDARD_COMMUNICATIONS.find((s) => s.key === key);
}
