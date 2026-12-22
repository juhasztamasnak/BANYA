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
export function renderTripNav(id,selected){
  return tripTabs.map(t=>`<a href="${tripHref(id,t.id).replace(/"/g,'&quot;')}" data-trip-tab="${t.id}" ${selected===t.id?'class="active" aria-current="page"':''}><span class="nav-icon" aria-hidden="true">${t.icon}</span><span>${t.label}</span></a>`).join('');
}
export function renderTripTab(tab,renderers){
  if(Object.hasOwn(renderers,tab))return renderers[tab]();
  return `<section class="section poll-panel"><h2>${tripTabLabel(tab)}</h2><p class="trip-placeholder muted">Ez a funkció egy későbbi frissítésben érkezik.</p></section>`;
}
