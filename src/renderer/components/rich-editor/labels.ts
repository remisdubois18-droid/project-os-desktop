/** Libellés de l'éditeur riche (EDITEUR) : français clair, écrits ici pour que `components/` n'importe jamais `features/`. */
export const RICH_EDITOR_BOLD = 'Gras';
export const RICH_EDITOR_ITALIC = 'Italique';
export const RICH_EDITOR_HEADING = 'Titre';
export const RICH_EDITOR_BULLETS = 'Liste à puces';
export const RICH_EDITOR_NUMBERS = 'Liste numérotée';
export const RICH_EDITOR_MARKS_MODE = 'Modifier avec les signes de mise en forme';
export const RICH_EDITOR_LOADING = 'Ouverture de l’éditeur…';
export const RICH_EDITOR_FAILED = 'L’éditeur n’a pas pu s’ouvrir. Le texte reste modifiable avec ses signes de mise en forme.';
export const RICH_EDITOR_UNDERLINE = 'Souligné';
export const RICH_EDITOR_LINK = 'Lien';
/** Bouton qui déplie les raccourcis (reste de UX-N08 : aides de la fiche repliées). */
export const RICH_EDITOR_HINT_TOGGLE = 'Raccourcis et collage';
export const RICH_EDITOR_HINT = 'Raccourcis : Ctrl+B gras, Ctrl+I italique, Ctrl+U souligné, Ctrl+K lien. Un texte collé perd sa mise en forme d’origine : seules les marques simples sont gardées.';
export const RICH_LINK_DIALOG_TITLE = 'Lien vers une adresse';
export const RICH_LINK_TEXT_LABEL = 'Texte du lien';
export const RICH_LINK_ADDRESS_LABEL = 'Adresse';
export const RICH_LINK_ADDRESS_HINT = 'Une adresse complète : https://…, http://… ou mailto:nom@domaine.fr. Rien ne s’ouvre sans votre accord.';
export const RICH_LINK_APPLY = 'Poser le lien';
export const RICH_LINK_REMOVE = 'Retirer le lien';
export const RICH_LINK_CANCEL = 'Annuler';
export const RICH_LINK_OPEN_CURRENT = 'Ouvrir le lien actuel (une confirmation montrera l’adresse) :';
export const RICH_LINK_TEXT_REFUSAL = 'Le texte d’un lien tient sur une ligne, n’est pas vide et ne contient pas de crochet fermant « ] ».';
export const RICH_LINK_OPEN_FAILED = 'Ce lien n’a pas pu être ouvert.';
export const RICH_LINK_NOT_ALLOWED = 'Votre compte ne peut pas ouvrir de lien depuis cet écran.';
/** Nom accessible d'un lien affiché : son texte, puis où il mène. */
export const richLinkTitle = (address: string): string => `Ouvrir le lien : ${address}`;
