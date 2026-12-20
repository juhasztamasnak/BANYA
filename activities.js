import { safeUrl, parseStayImages } from './stays.js';
export const activityCategories={hike:'Kirándulás',beach:'Strand',food:'Étterem',culture:'Kultúra',sport:'Sport',other:'Egyéb'};
export const activityVotes={yes:'Szívesen részt vennék',maybe:'Nekem mindegy',no:'Kihagynám'};
export const activityBookings={none:'Nem szükséges',pending:'Foglalásra vár',booked:'Lefoglalva'};
export const activityCurrencies=['HUF','EUR','USD','GBP','CHF','PLN','CZK','JPY','RON'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const counts=p=>Object.keys(activityVotes).map(v=>p.votes.filter(x=>x.vote===v).length);
export function sortProposals(items){
  return [...items].sort((a,b)=>{const x=counts(a),y=counts(b);return y[0]-x[0]||y[1]-x[1]||x[2]-y[2]||a.name.localeCompare(b.name,'hu');});
}
export function activityGroups(items){
  const scheduled=items.filter(p=>p.final&&p.date).sort((a,b)=>a.date.localeCompare(b.date)||(a.start||'99').localeCompare(b.start||'99')||a.name.localeCompare(b.name,'hu'));
  return {scheduled,unscheduled:items.filter(p=>p.final&&!p.date),proposals:sortProposals(items.filter(p=>!p.final))};
}
export function overlaps(p,items){
  if(!p.final||!p.date||!p.start||!p.end)return [];
  return items.filter(q=>q.id!==p.id&&q.final&&q.date===p.date&&q.start&&q.end&&p.start<q.end&&q.start<p.end);
}
export function validateActivity(data){
  if(!data.name?.trim())throw Error('Adj meg programnevet.');
  if(data.url&&!safeUrl(data.url))throw Error('Érvényes HTTP(S) linket adj meg.');
  if((data.start||data.end)&&(!data.date||!data.start||!data.end||data.start>=data.end))throw Error('Az időponthoz dátum és növekvő kezdési/befejezési idő szükséges.');
  return {...data,images:parseStayImages(data.imageUrls),price:data.price===''?null:Number(data.price),duration:data.duration===''?null:Number(data.duration)};
}
function button(action,p,label,extra=''){
  return `<button type="button" class="button secondary" data-activity-action="${action}" data-id="${esc(p.id)}" ${extra}>${label}</button>`;
}
function card(p,trip,items,active){
  const members=trip.activities.members,participants=p.participants||[],self=members.find(m=>m.self);
  const conflicts=overlaps(p,items),shared=conflicts.filter(q=>q.participants.some(id=>participants.includes(id)));
  const outside=p.date&&((trip.startDate&&p.date<trip.startDate)||(trip.endDate&&p.date>trip.endDate));
  const c=counts(p),url=safeUrl(p.url);
  return `<article class="poll-card activity-card"><div class="poll-card-title"><h3>${esc(p.name)}</h3><span>${esc(activityCategories[p.category])}</span></div>
  <p>${esc(p.location||'')}${p.date?' · '+esc(p.date):''}${p.start?' · '+esc(p.start.slice(0,5))+'–'+esc(p.end.slice(0,5)):''}</p>
  ${p.price!=null?'<p>'+esc(p.price)+' '+esc(p.currency)+' / fő</p>':''}${p.duration?'<p>Becsült időtartam: '+esc(p.duration)+' perc</p>':''}
  ${outside?'<p class="form-error">A program a nyaralás dátumain kívül esik.</p>':''}
  ${conflicts.length?'<p class="activity-warning">Párhuzamos: '+esc(conflicts.map(q=>q.name).join(', '))+(shared.length?' · Közös résztvevő is van!':'')+'</p>':''}
  ${p.final?`<p><strong>${participants.length}/${members.length} fő</strong> · ${esc(members.filter(m=>participants.includes(m.id)).map(m=>m.name).join(', ')||'Nincs résztvevő')}</p>
  <p>${esc(activityBookings[p.booking])} · Felelős: ${esc(members.find(m=>m.id===p.responsible)?.name||'Nincs megadva')}</p>
  ${active&&self?button(participants.includes(self.id)?'leave':'join',p,participants.includes(self.id)?'Kihagyom':'Csatlakozom'):''}`:
  `<div class="poll-counts"><span class="poll-chip yes">${c[0]} igen</span><span class="poll-chip maybe">${c[1]} mindegy</span><span class="poll-chip no">${c[2]} kihagyja</span></div>
  ${active?`<div class="poll-buttons">${Object.entries(activityVotes).map(([v,label])=>`<button type="button" class="button poll-vote ${v}" data-activity-action="vote" data-id="${esc(p.id)}" data-vote="${v}" aria-pressed="${p.votes.find(x=>x.self)?.vote===v}">${label}</button>`).join('')}</div>`:''}`}
  <details data-activity-detail="${esc(p.id)}"><summary>Részletek és szavazatok</summary>
  ${p.note?'<p class="stay-note">'+esc(p.note)+'</p>':''}${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Program / térkép megnyitása ↗</a>`:''}
  <div class="activity-images">${(p.images||[]).map(u=>safeUrl(u,true)).filter(Boolean).map(u=>`<img src="${esc(u)}" alt="Program képe" loading="lazy" referrerpolicy="no-referrer">`).join('')}</div>
  <ul class="poll-members">${p.votes.map(v=>`<li><span>${esc(v.name)}${v.self?' (te)':''}</span><span>${esc(activityVotes[v.vote]||'Még nem szavazott')}</span></li>`).join('')}</ul></details>
  ${active?`<div class="detail-actions">${button(p.final?'plan':'edit',p,p.final?'Ütemezés / foglalás':'Szerkesztés')}${p.final?'':button('finalize',p,'Véglegesítés')}${p.editable?button('delete',p,'Törlés'):''}${p.final&&trip.role==='owner'?button('reopen',p,'Szavazás újranyitása'):''}</div>`:''}</article>`;
}
export function renderActivities(trip,state=new Map()){
  if(!trip.activities)return '<section class="section poll-panel"><h2>Programok</h2><p>Futtasd a Sprint 7 adatbázis-frissítést (sprint7.sql).</p></section>';
  const {items}=trip.activities,active=trip.status==='active',g=activityGroups(items);
  const section=(id,label,list,defaultOpen)=>`<details class="activity-section" data-activity-section="${id}" ${(state.get(id)??defaultOpen)?'open':''}><summary><strong>${label}</strong> <span class="muted">(${list.length})</span></summary><div class="activity-list">${list.length?list.map((p,i)=> (id==='scheduled'&&p.date!==list[i-1]?.date?`<h3 class="activity-day">${esc(new Date(p.date+'T12:00:00').toLocaleDateString('hu-HU',{weekday:'long',month:'long',day:'numeric'}))}</h3>`:'')+card(p,trip,items,active)).join(''):'<p class="poll-empty">Még nincs program.</p>'}</div></details>`;
  return `<section class="section poll-panel" id="activities" data-trip-id="${esc(trip.id)}"><div class="section-heading"><h2>Programok</h2>${active?'<button class="button primary compact" data-activity-action="add">＋ Programjavaslat</button>':''}</div>
  ${section('scheduled','Útiterv',g.scheduled,true)}${section('proposals','Programjavaslatok és szavazás',g.proposals,true)}${section('unscheduled','Elfogadott, még nem ütemezett programok',g.unscheduled,false)}</section>`;
}
