/**
 * Effectifs d'une journée de chantier (D-1341) : une ligne par entreprise, en toutes lettres, « Maçonnerie : 4 ». Le champ se lit ainsi dans la
 * fiche, un export ou un document. Une ligne écrite autrement par une personne n'est ni comptée ni perdue.
 */
export interface CrewLine {
  company: string;
  people: number;
}
export const CREW_LINES_MAX = 100;
export const CREW_PEOPLE_MAX = 9999;
export const CREW_COMPANY_CHARS = 200;

/** Une heure (« 17:30 », « 8 h : 30 ») ou un total n'est pas une entreprise. */
const NOT_CREW = /\d:\d|\d\s*h\s*:|^\s*(?:sous-)?total(?:\s+général)?\s*:/iu;
const LINE = /^\s*(?:[-*•]\s+)?(\S.*?)\s*:\s*(\d{1,4})(?:\s+personnes?)?\s*$/iu;

/** Texte d'une ou plusieurs lignes, sans ligne vide ni puce : une livraison, un incident ou une ligne non lue par ligne. */
export const textLines = (value: unknown): string[] =>
  (typeof value === 'string' ? value : '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim().replace(/^[-*•]\s+/, ''))
    .filter(Boolean);

export const companyKey = (name: string): string => name.toLocaleLowerCase('fr').replace(/\s+/g, ' ').trim();

/** `other` : ce qui ne se lit pas comme « entreprise : nombre », gardé tel quel. */
export function readCrew(value: unknown): { lines: CrewLine[]; other: string[] } {
  const lines: CrewLine[] = [];
  const other: string[] = [];
  for (const text of textLines(value)) {
    const m = NOT_CREW.test(text) ? null : LINE.exec(text);
    if (m) lines.push({ company: m[1]!.trim(), people: Number(m[2]) });
    else other.push(text);
  }
  return { lines, other };
}

export const writeCrew = (lines: readonly CrewLine[], other: readonly string[] = []): string => [...lines.map((l) => `${l.company.replace(/\s+/g, ' ').trim()} : ${l.people}`), ...other].join('\n');

/** Une ligne de la fenêtre, telle que saisie. */
export interface CrewDraft {
  company: string;
  people: string;
}

/** Lignes saisies : une ligne vide est ignorée ; une ligne incomplète ou en double est dite, jamais écartée en silence. */
export function crewFrom(drafts: readonly CrewDraft[]): { lines: CrewLine[]; problem: string | null } {
  const lines: CrewLine[] = [];
  const seen = new Set<string>();
  for (const d of drafts) {
    const company = d.company.replace(/\s+/g, ' ').trim();
    const people = d.people.trim();
    if (!company && !people) continue;
    if (!company) return { lines, problem: `Indiquez l’entreprise des ${people} personnes, ou retirez la ligne.` };
    if (!people) return { lines, problem: `Indiquez le nombre de personnes de « ${company} » (0 si personne n’est venu), ou retirez la ligne.` };
    if (!/^\d{1,4}$/.test(people)) return { lines, problem: `Le nombre de personnes de « ${company} » est un nombre entier, de 0 à ${CREW_PEOPLE_MAX}.` };
    if (seen.has(companyKey(company))) return { lines, problem: `« ${company} » est notée deux fois : gardez une seule ligne.` };
    seen.add(companyKey(company));
    // Un nom qui ne se relirait pas (« Total », une heure) sortirait du compte sans qu'on le voie.
    if (readCrew(writeCrew([{ company, people: Number(people) }])).lines.length === 0) return { lines, problem: `« ${company} » ne peut pas servir de nom d’entreprise : écrivez-le autrement.` };
    lines.push({ company, people: Number(people) });
  }
  return { lines, problem: null };
}
