/** Apparence de la page à remplir (D-703), et socle des autres pages faites pour un téléphone (D-1130, D-1131). Les couleurs sont celles de `jetons.css`, recopiées : la page voyage seule. */
import type { FormPageLook } from '../../../core/contracts/api/forms';

export const PAGE_COLORS = `:root{color-scheme:light dark;--bg:#f3f2f0;--surface:#fff;--soft:#f4f3f1;--border:#e6e3df;--strong:#7f7b74;--text:#1b1a18;--text-2:#4d4a45;--muted:#625f5a;--primary:#3a4bd8;--primary-2:#2c3bbd;--primary-soft:#eef0fe;--on-primary:#fff;--danger:#bf3217;--danger-soft:#fdf0ec}
@media (prefers-color-scheme:dark){:root{--bg:#16161a;--surface:#1f1f25;--soft:#292930;--border:#3a3a43;--strong:#8f8e99;--text:#f1f0ee;--text-2:#cfcdc9;--muted:#b0aea9;--primary:#a9b3ff;--primary-2:#c3caff;--primary-soft:#2a2d4d;--on-primary:#14152b;--danger:#ff9d86;--danger-soft:#3b211b}}`;

export const BASE = `*{box-sizing:border-box}
[hidden]{display:none!important}
.ready .blocked{display:none}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%}
h1,h2,p,fieldset{margin:0;padding:0;border:0;min-width:0}
h1{font-size:1.75rem;line-height:1.2;font-weight:650;letter-spacing:-.01em;text-wrap:balance;overflow-wrap:anywhere}
h2{font-size:1.25rem;line-height:1.3;font-weight:650}
h2:focus{outline:none}
.intro,.info,.help,.label,.file{overflow-wrap:anywhere;white-space:pre-line}
.intro{margin-top:.75rem;color:var(--text-2)}
.info{margin-top:.75rem;color:var(--muted);font-size:.9rem}
.label{display:block;padding:0;font-weight:600}
legend.label{float:left;width:100%}
legend.label~*{clear:both}
.must{color:var(--muted);font-weight:400;font-size:.875rem}
.help{color:var(--muted);font-size:.9rem}
.answer{margin-top:.5rem}
input[type=text],input[type=number],input[type=date],select,textarea{width:100%;min-height:2.75rem;padding:.55rem .75rem;border:1px solid var(--strong);border-radius:8px;background:var(--surface);color:inherit;font:inherit}
input[type=number],input[type=date]{max-width:14rem}
textarea{display:block;resize:vertical}
.choices{display:grid;gap:.25rem}
.choice{display:flex;gap:.625rem;align-items:flex-start;padding:.45rem .5rem;border-radius:8px;cursor:pointer;overflow-wrap:anywhere}
.choice:hover{background:var(--soft)}
.choice input{flex:none;width:1.15rem;height:1.15rem;margin:.18rem 0 0;accent-color:var(--primary)}
.line{display:flex;flex-wrap:wrap;gap:.25rem 1rem}
.scale{display:flex;flex-wrap:wrap;gap:.375rem}
.scale .choice{position:relative;justify-content:center;min-width:2.75rem;min-height:2.75rem;padding:0;align-items:stretch}
.scale input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer}
.scale span{display:grid;place-content:center;width:100%;padding:.45rem .5rem;border:1px solid var(--strong);border-radius:8px}
.scale input:checked+span{background:var(--primary);border-color:var(--primary);color:var(--on-primary);font-weight:650}
.scale input:focus-visible+span,input:focus-visible,select:focus-visible,textarea:focus-visible,button:focus-visible{outline:3px solid var(--primary);outline-offset:2px}
.preview{position:sticky;top:0;z-index:1;margin:0;padding:.6rem 1rem;border-bottom:1px solid var(--border);background:var(--primary-soft);text-align:center;font-weight:600}
.kept{display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;justify-content:space-between;margin-bottom:1rem;padding:.5rem 1rem;border-radius:8px;background:var(--primary-soft)}
.error,.summary{color:var(--danger);font-weight:600}
.error{margin-top:.375rem;font-size:.9rem}
.wrong input,.wrong textarea,.wrong select{border-color:var(--danger)}
.summary,.blocked{padding:.75rem 1rem;border-radius:8px;background:var(--danger-soft)}
button{min-height:2.75rem;padding:.6rem 1.1rem;border:1px solid var(--strong);border-radius:8px;background:var(--surface);color:inherit;font:inherit;font-weight:600;cursor:pointer}
button:hover{background:var(--soft)}
.primary{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.primary:hover{background:var(--primary-2);border-color:var(--primary-2)}
.clear{min-height:2rem;margin-top:.25rem;padding:.2rem .5rem;border-color:transparent;color:var(--primary);font-size:.9rem}
.file{padding:.75rem 1rem;border-radius:8px;background:var(--primary-soft);font-weight:600}
.done{display:grid;gap:1rem}
.done .actions{display:flex;flex-wrap:wrap;gap:.75rem}
@media print{.actions,.clear,.blocked{display:none!important}body{background:#fff}}`;

/** Une feuille : toutes les questions à la suite, sur une page blanche. */
const SHEET = `main{max-width:42rem;margin:0 auto;padding:2.5rem 1rem 4rem}
form,.done{margin-top:1.5rem;padding:2rem;border:1px solid var(--border);border-radius:12px;background:var(--surface)}
.question{margin-bottom:1.75rem}
section>h2{margin:2.25rem 0 1rem;padding-top:1.5rem;border-top:1px solid var(--border)}
form .actions{display:grid;gap:.5rem;justify-items:start;margin-top:.5rem}
.summary,.blocked{margin-bottom:1rem}
.blocked{margin-top:1.5rem}
@media (max-width:40rem){main{padding:1.5rem .75rem 3rem}form,.done{padding:1.25rem 1rem}form .primary,.done button{width:100%}}`;

/** Des cartes : une carte par question, l'intitulé en tête sur un bandeau de couleur. */
const CARDS = `main{max-width:44rem;margin:0 auto;padding:1.5rem 1rem 4rem}
header{padding:2rem;border-radius:14px;background:var(--primary);color:var(--on-primary)}
header .intro,header .info{color:inherit}
form{margin-top:.75rem}
.question,.done{margin-bottom:.75rem;padding:1.35rem 2rem;border:1px solid var(--border);border-radius:14px;background:var(--surface)}
.question:focus-within{border-color:var(--primary);box-shadow:inset 4px 0 0 var(--primary)}
.wrong{border-color:var(--danger)}
section>h2{margin:1.75rem 0 .75rem}
.done{margin-top:.75rem;padding:2rem}
form .actions{display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;margin-top:1.25rem}
.summary,.blocked{margin:.75rem 0}
@media (max-width:40rem){main{padding:.75rem .5rem 3rem}header{padding:1.25rem}.question,.done{padding:1.1rem 1rem}form .primary,.done button{width:100%}}`;

/** Un formulaire administratif : l'intitulé à gauche, la réponse à droite, des traits fins. */
const COLUMNS = `body{background:var(--surface)}
main{max-width:60rem;margin:0 auto;padding:3rem 1.5rem 4rem}
header{padding-bottom:1.5rem;border-bottom:2px solid var(--text)}
header .intro,header .info{max-width:44rem}
.question{display:grid;grid-template-columns:minmax(0,17rem) minmax(0,1fr);column-gap:2.5rem;padding:1.35rem 0;border-bottom:1px solid var(--border)}
.question .label,.question .help{grid-column:1;clear:none}
.question .answer{grid-column:2;grid-row:1/span 3;margin-top:0}
section>h2{margin:2.25rem 0 .25rem}
.done{margin-top:2rem}
form .actions{display:flex;flex-wrap:wrap;gap:.5rem 1.25rem;align-items:center;margin-top:1.75rem}
.summary,.blocked{margin-top:1.25rem}
@media (max-width:44rem){main{padding:1.5rem 1rem 3rem}.question{display:block}.question .answer{margin-top:.5rem}form .primary,.done button{width:100%}}`;

const styled = (look: string): string => `\n${PAGE_COLORS}\n${BASE}\n${look}\n`;
/** Au choix de la personne qui envoie (D-757). */
export const PAGE_STYLES: Record<FormPageLook, string> = { sheet: styled(SHEET), cards: styled(CARDS), columns: styled(COLUMNS) };
