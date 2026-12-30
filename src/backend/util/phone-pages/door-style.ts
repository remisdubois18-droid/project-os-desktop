/** Apparence de la page « Accueil au téléphone » (D-1406) : une grande case par personne, la recherche et l'enregistrement toujours sous le pouce. */
import { BASE, PAGE_COLORS } from '../form-files/style';

export const DOOR_STYLE = `
${PAGE_COLORS}
${BASE}
main{max-width:42rem;margin:0 auto;padding:1.25rem .75rem 7rem}
h1{font-size:1.4rem}
h2{font-size:1.05rem}
.meta{margin-top:.25rem;color:var(--muted);overflow-wrap:anywhere}
.box{margin-top:1rem;padding:1rem;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.find{position:sticky;top:0;z-index:1;margin:1rem -.75rem 0;padding:.75rem;border-bottom:1px solid var(--border);background:var(--surface)}
.find .label{margin-bottom:.25rem}
input[type=search]{width:100%;min-height:2.75rem;padding:.55rem .75rem;border:1px solid var(--strong);border-radius:8px;background:var(--surface);color:inherit;font:inherit}
input[type=search]:focus-visible{outline:3px solid var(--primary);outline-offset:2px}
.count-line{display:flex;flex-wrap:wrap;gap:.25rem 1rem;align-items:center;justify-content:space-between;margin-top:.5rem}
.only{display:inline-flex;gap:.5rem;align-items:center;min-height:2.75rem;cursor:pointer}
.only input{width:1.25rem;height:1.25rem;accent-color:var(--primary)}
.group{margin-top:1.25rem}
.guests{margin:.5rem 0 0;padding:0;border:1px solid var(--border);border-radius:12px;background:var(--surface);list-style:none;overflow:hidden}
.guest{display:flex;gap:.5rem;align-items:center;padding:.25rem .75rem;border-top:1px solid var(--border)}
.guest:first-child{border-top:0}
.guest.here{background:var(--primary-soft)}
.who{display:flex;flex:1;gap:.75rem;align-items:center;min-width:0;min-height:3.25rem;cursor:pointer}
.who input{flex:none;width:1.75rem;height:1.75rem;margin:0;accent-color:var(--primary)}
.text{min-width:0;overflow-wrap:anywhere}
.small{display:block;color:var(--muted);font-size:.9rem}
.with{display:flex;flex:none;gap:.375rem;align-items:center;color:var(--muted);font-size:.9rem}
.with .count{width:4rem;min-width:0;padding:.4rem;color:var(--text);text-align:center}
.field{margin-top:.75rem}
.field .label{margin-bottom:.25rem}
.row{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.75rem}
.pick{position:relative;display:inline-flex;align-items:center;min-height:2.75rem;padding:.6rem 1rem;border:1px solid var(--strong);border-radius:8px;font-weight:600;cursor:pointer}
.pick input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.pick:focus-within{outline:3px solid var(--primary);outline-offset:2px}
.quiet{min-height:2.75rem;padding:.4rem .6rem;border-color:transparent;color:var(--primary)}
summary{min-height:2.75rem;padding:.6rem 0;font-weight:600;cursor:pointer}
.warn{margin-top:1rem;padding:.75rem 1rem;border-radius:8px;background:var(--danger-soft)}
.bar{position:sticky;bottom:0;z-index:1;margin:1rem -.75rem 0;padding:.75rem;border-top:1px solid var(--border);background:var(--surface)}
.bar .primary{width:100%}
.bar .help{margin-top:.25rem;text-align:center}
.bar .warn{margin:0 0 .5rem;font-size:.9rem}
.bar .summary{margin-bottom:.5rem}
.done .file{margin:0}
`;
