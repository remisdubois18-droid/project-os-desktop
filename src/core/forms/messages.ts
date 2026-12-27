/** Message prêt à copier, à joindre au formulaire (D-703). Il ne parle pas de Project OS : la personne qui le reçoit ne l'a pas. */
export type SentKind = 'page' | 'workbook';

const STEPS: Record<SentKind, readonly string[]> = {
  page: [
    'Enregistrez le fichier joint sur votre appareil, puis ouvrez-le : il s’affiche dans votre navigateur.',
    'Répondez aux questions, puis cliquez sur « Enregistrer ma réponse ».',
    'Renvoyez-moi le fichier obtenu, qui se trouve dans vos téléchargements.',
  ],
  workbook: ['Ouvrez le classeur joint dans Excel, et cliquez sur « Activer la modification » si Excel le propose.', 'Remplissez les cases bleues, puis enregistrez.', 'Renvoyez-moi le classeur.'],
};

export const sendingMessage = (title: string, kind: SentKind): string => ['Bonjour,', '', `Pouvez-vous remplir ce formulaire : « ${title} » ?`, '', ...STEPS[kind].map((s, i) => `${i + 1}. ${s}`), '', 'Merci.'].join('\n');
