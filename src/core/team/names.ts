/** Noms de l'équipe : comment deux noms se comparent (D-535), et qui porte lequel (D-549). */

/** Caractères sans dessin : commandes, mise en forme, à l'usage de chacun, et signes vides. */
const BLANK = /\p{Cc}|\p{Cf}|\p{Co}|\p{Default_Ignorable_Code_Point}|\p{Noncharacter_Code_Point}|\u{13441}|\u{13442}|\u{16FE4}|\u{1D159}/gu;
const visible = (text: string): string => text.replace(/[\s\u2800]+/gu, ' ').replace(BLANK, '');
/** Nom d'un membre, sans ce qui ne se voit pas : casse, espaces, composition des accents, caractères sans dessin (avant et après la composition). */
export const memberNameKey = (name: string): string => visible(visible(name).normalize('NFKC')).replace(/ +/g, ' ').trim().toLocaleLowerCase('fr');
