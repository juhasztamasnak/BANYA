export const tripTabs = [
  {id:'overview',label:'Áttekintés',icon:'⌂'},
  {id:'schedule',label:'Időpont',icon:'▦'},
  {id:'stays',label:'Szállás',icon:'⌂'},
  {id:'expenses',label:'Költségek',icon:'Ft'},
  {id:'activities',label:'Programok',icon:'✦'},
  {id:'meals',label:'Étkezések',icon:'♨'},
  {id:'shopping',label:'Bevásárlás',icon:'✓'},
  {id:'photos',label:'Fényképek',icon:'▧'}
];
export function tripHref(id,tab='overview'){
  return '#trip/'+encodeURIComponent(id)+(tab==='overview'?'':'/'+tab);
}
export function parseTripRoute(hash){
  const match=String(hash).match(/^#?trip\/([^/]+)(?:\/([^/]+))?$/);
  if(!match)return null;
  try{
    const id=decodeURIComponent(match[1]);
    return {id,tab:tripTabs.some(t=>t.id===match[2])?match[2]:'overview'};
  }catch{return null;}
}
export function tripTabLabel(tab){return tripTabs.find(t=>t.id===tab)?.label||tripTabs[0].label;}
const phases={
  plan:['Tervezés','Egyeztessétek a dátumot, a szállást és a közös programokat.',['schedule','stays','activities']],
  travel:['Utazás','Mi a következő program, mit főztök és mi hiányzik még?',['activities','meals','shopping']],
  closed:['Lezárt út','Nézzétek át az elszámolást és a közös fényképeket.',['expenses','photos','activities']]
};
export function phaseOf(trip,today,choice='auto'){
  if(Object.hasOwn(phases,choice))return choice;
  if(trip.status==='past'||(trip.endDate&&trip.endDate<today))return 'closed';
  return trip.startDate&&trip.startDate<=today?'travel':'plan';
}
const volatileModes=new Map();
function preferenceKey(id,account){
  // Keep the address itself out of storage keys. This is only a display preference.
  let code=0;
  for(const c of String(account||'').toLowerCase())code=(Math.imul(31,code)+c.codePointAt(0))>>>0;
  return 'banya.mode.v1.'+code+'.'+id;
}
export function tripMode(id,account,choice){
  const key=preferenceKey(id,account);
  if(choice===undefined){
    if(volatileModes.has(key))return volatileModes.get(key);
    try {const value=localStorage.getItem(key);return Object.hasOwn(phases,value)?value:'auto';}
    catch{return 'auto';}
  }
  const value=Object.hasOwn(phases,choice)?choice:'auto';
  try{
    if(value==='auto')localStorage.removeItem(key);else localStorage.setItem(key,value);
    volatileModes.delete(key);
    return true;
  }catch{volatileModes.set(key,value);return false;}
}
export function phasePanel(trip,today,choice='auto'){
  const phase=phaseOf(trip,today,choice);
  const [name,hint,links]=phases[phase];
  const labels=[['auto','Automatikus'],...Object.entries(phases).map(([id,[label]])=>[id,label])];
  return `<section class="phase-panel" data-phase="${phase}">
    <div class="phase-heading"><h2>${name}</h2><label>Saját nézet
    <select id="trip-mode">${labels.map(([id,label])=>`<option value="${id}" ${choice===id?'selected':''}>${label}</option>`).join('')}</select></label></div>
    <p>${hint}</p>
    <div class="phase-links">${links.map(tab=>`<a href="${tripHref(trip.id,tab)}">${tripTabLabel(tab)} <span aria-hidden="true">→</span></a>`).join('')}</div>
    <small>${choice==='auto'?'A dátum és az út állapota alapján.':'Kézi nézet ezen a készüléken.'} A nézetváltás nem módosítja az út állapotát.</small>
  </section>`;
}
export function renderTripNav(id,selected){
  return tripTabs.map(t=>`<a href="${tripHref(id,t.id).replace(/"/g,'&quot;')}" data-trip-tab="${t.id}" ${selected===t.id?'class="active" aria-current="page"':''}><span class="nav-icon" aria-hidden="true">${t.icon}</span><span>${t.label}</span></a>`).join('');
}
export function renderTripTab(tab,renderers){
  if(Object.hasOwn(renderers,tab))return renderers[tab]();
  return `<section class="section poll-panel"><h2>${tripTabLabel(tab)}</h2><p class="trip-placeholder muted">Ez a funkció egy későbbi frissítésben érkezik.</p></section>`;
}
