// Stateless, explicit choices: no persistence and no cross-account conversation state.
export function alertQueryChoice(text){
 const value=String(text??'').trim().normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ');
 if(/^(?:\/)?ALERTAS?(?:@\w+)?$/.test(value))return 'menu';
 if(/^(?:\/)?ALERTAS?(?:@\w+)? (?:1|TODAS)$/.test(value))return 'all';
 if(/^(?:\/)?ALERTAS?(?:@\w+)? (?:2|HORARIOS|COMPATIBLES)$/.test(value))return 'schedule';
 return 'other';
}
export const ALERT_QUERY_MENU='¿Qué ofertas querés consultar?\n\n1. Todas mis alertas: escribí ALERTAS 1.\n2. Solo las compatibles con mis horarios: escribí ALERTAS 2.\n\nEsta elección no modifica tus notificaciones automáticas.';
