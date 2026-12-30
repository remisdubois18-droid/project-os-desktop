/** Apparence de la page « Noter en visite » (D-1131) : gros boutons, une colonne, l'enregistrement toujours sous le pouce. */
import { BASE, PAGE_COLORS } from '../form-files/style';

export const VISIT_STYLE = `
${PAGE_COLORS}
${BASE}
main{max-width:42rem;margin:0 auto;padding:1.25rem .75rem 7rem}
h1{font-size:1.4rem}
h2{margin-bottom:.75rem}
section,.box{margin-top:1rem;padding:1rem;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.meta{margin-top:.25rem;color:var(--muted);overflow-wrap:anywhere}
.field{margin-top:.75rem}
.field .label{margin-bottom:.25rem}
.reserve{margin:0 0 1rem;padding:0 0 1rem;border-bottom:1px solid var(--border)}
.reserve-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem}
.row{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.75rem}
.pick{position:relative;display:inline-flex;align-items:center;min-height:2.75rem;padding:.6rem 1rem;border:1px solid var(--strong);border-radius:8px;font-weight:600;cursor:pointer}
.pick input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.pick:focus-within{outline:3px solid var(--primary);outline-offset:2px}
.photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(7rem,1fr));gap:.5rem;margin-top:.75rem;padding:0;list-style:none}
.photos:empty{display:none}
.photos img{display:block;width:100%;height:6.5rem;object-fit:cover;border-radius:8px}
.photos button{width:100%;margin-top:.25rem;padding:.3rem}
.quiet{min-height:2.75rem;padding:.4rem .6rem;border-color:transparent;color:var(--primary)}
.point{margin-top:1rem;padding-top:1rem;border-top:1px solid var(--border)}
.point .label{overflow-wrap:anywhere}
.states{display:grid;grid-template-columns:1fr 1fr;gap:.375rem;padding-top:.5rem}
.states label{position:relative;display:block}
.states input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.states span{display:grid;place-content:center;min-height:2.75rem;padding:.35rem;border:1px solid var(--strong);border-radius:8px;text-align:center}
.states input:checked+span{border-color:var(--primary);background:var(--primary);color:var(--on-primary);font-weight:650}
.states input:focus-visible+span{outline:3px solid var(--primary);outline-offset:2px}
.open li{margin-top:.5rem;overflow-wrap:anywhere}
summary{min-height:2.75rem;padding:.6rem 0;font-weight:600;cursor:pointer}
.warn{margin-top:1rem;padding:.75rem 1rem;border-radius:8px;background:var(--danger-soft)}
.bar{position:sticky;bottom:0;z-index:1;margin:1rem -.75rem 0;padding:.75rem;border-top:1px solid var(--border);background:var(--surface)}
.bar .primary{width:100%}
.bar .help{margin-top:.25rem;text-align:center}
.bar .warn{margin:0 0 .5rem;font-size:.9rem}
.bar .summary{margin-bottom:.5rem}
.elsewhere{margin-bottom:.75rem}
.done .file{margin:0}
`;
