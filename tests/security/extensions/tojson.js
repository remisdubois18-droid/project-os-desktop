// M2R5-N-1 : Object.prototype.toJSON et String.prototype.toJSON définis par le code : le message de fin et les appels du
// code d'appel restent intacts (enveloppes construites par concaténation) ; aucun message fabriqué hors de pos.call.
Object.defineProperty(Object.prototype, 'toJSON', { value() { return 'FABRIQUE'; }, configurable: true });
Object.defineProperty(String.prototype, 'toJSON', { value() { return 'x'; }, configurable: true });
let refus = null;
try { await pos.call('items.list', { projectId: 'p' }); } catch (e) { refus = '' + e.code; }
return { fin: 'vrai', refus };
