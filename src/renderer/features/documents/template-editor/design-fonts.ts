/** Polices d'une composition à la charte (D-691), montrées dans la feuille et la diapositive. */
import type { TemplateDesign } from '../../../../core/contracts/api/documents';

export const designFonts = (fonts: TemplateDesign['fonts']): Record<string, string> => (fonts ? { '--template-title-font': `"${fonts.title}", sans-serif`, '--template-text-font': `"${fonts.text}", sans-serif` } : {});
