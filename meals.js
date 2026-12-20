import {safeUrl} from './stays.js';
import {activityCurrencies,sortProposals} from './activities.js';
export const mealSlots={breakfast:'Reggeli',lunch:'Ebéd',dinner:'Vacsora',other:'Egyéb'};
export const mealKinds={cooking:'Közös főzés',restaurant:'Étterem',grill:'Grillezés',individual:'Egyéni étkezés',delivery:'Ételrendelés'};
export const mealVotes={yes:'Szívesen ennék belőle',maybe:'Nekem mindegy',no:'Kihagynám'};
export const mealTasks={shopping:'Bevásárlás',cooking:'Főzés',prep:'Előkészületek',washing:'Mosogatás',booking:'Asztalfoglalás'};
export const diets={vegetarian:'Vegetáriánus',vegan:'Vegán',gluten:'Gluténmentes',lactose:'Laktózmentes',allergy:'Ételallergia',other:'Egyéb preferencia'};
export const ingredientUnits=['g','kg','ml','dl','l','db','csomag','adag','evőkanál','teáskanál'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const has=(obj,key)=>Object.hasOwn(obj,key);
export function validateMeal(data){
  const name=String(data.name??'').trim();
  if(!name||name.length>120||!has(mealSlots,data.slot)||!has(mealKinds,data.kind))throw Error('Adj meg nevet és érvényes étkezéstípust.');
  if(data.url&&!safeUrl(data.url))throw Error('Érvényes HTTP(S) linket adj meg.');
  if(data.time&&!data.date)throw Error('Időponthoz dátum is szükséges.');
  const price=data.price===''||data.price==null?null:Number(data.price);
  if(price!==null&&(!Number.isFinite(price)||price<0||price>1000000000||!activityCurrencies.includes(data.currency)))throw Error('Érvénytelen becsült ár.');
  const ingredients=data.ingredients||[];
  if(!Array.isArray(ingredients)||ingredients.length>40)throw Error('Legfeljebb 40 hozzávaló adható meg.');
  return {...data,name,price,ingredients:ingredients.map(i=>{
    const name=String(i.name??'').trim(),quantity=Number(i.quantity);
    if(!name||name.length>120||!Number.isFinite(quantity)||quantity<=0||quantity>1000000||!ingredientUnits.includes(i.unit))throw Error('Minden hozzávalóhoz adj nevet, pozitív mennyiséget és mértékegységet.');
    return {name,quantity,unit:i.unit};
  })};
}
export function mealGroups(items){
  const days=new Map();
  const scheduled=items.filter(p=>p.final&&p.date).sort((a,b)=>a.date.localeCompare(b.date)||Object.keys(mealSlots).indexOf(a.slot)-Object.keys(mealSlots).indexOf(b.slot)||(a.time||'99').localeCompare(b.time||'99')||a.name.localeCompare(b.name,'hu'));
  for(const p of scheduled){if(!days.has(p.date))days.set(p.date,[]);days.get(p.date).push(p);}
  return {days,proposals:sortProposals(items.filter(p=>!p.final)),unscheduled:items.filter(p=>p.final&&!p.date)};
}
function button(action,p,label,extra=''){return `<button type="button" class="button secondary" data-meal-action="${action}" data-id="${esc(p?.id)}" ${extra}>${label}</button>`;}
function card(p,trip,active,state){
  const {members}=trip.meals,self=members.find(m=>m.self),people=p.participants||[],url=safeUrl(p.url);
  const counts=Object.keys(mealVotes).map(v=>p.votes.filter(x=>x.vote===v).length);
  const tasks=p.tasks||[],ingredients=p.ingredients||[];
  return `<article class="poll-card activity-card meal-card"><div class="poll-card-title"><h3>${esc(p.name)}</h3><span>${esc(mealKinds[p.kind])}</span></div>
  <p><strong>${esc(mealSlots[p.slot])}</strong>${p.time?' · '+esc(p.time):''}${p.location?' · '+esc(p.location):''}</p>
  ${p.date&&!p.final?'<p>'+esc(p.date)+'</p>':''}
  ${p.date&&((trip.startDate&&p.date<trip.startDate)||(trip.endDate&&p.date>trip.endDate))?'<p class="activity-warning">A nyaralás dátumain kívül esik.</p>':''}
  ${p.price!=null?`<p>${esc(p.price)} ${esc(p.currency)} / fő${p.final?' · Összesen kb. '+esc((p.price*people.length).toLocaleString('hu-HU',{maximumFractionDigits:2}))+' '+esc(p.currency):''}</p>`:''}
  ${p.final?`<p><strong>${people.length} fő</strong> · ${esc(members.filter(m=>people.includes(m.id)).map(m=>m.name).join(', ')||'Nincs résztvevő')}</p>
  ${active&&self?button(people.includes(self.id)?'leave':'join',p,people.includes(self.id)?'Kihagyom':'Csatlakozom'):''}`:
  `<div class="poll-counts"><span class="poll-chip yes">${counts[0]} igen</span><span class="poll-chip maybe">${counts[1]} mindegy</span><span class="poll-chip no">${counts[2]} kihagyja</span></div>
  ${active?`<div class="poll-buttons">${Object.entries(mealVotes).map(([v,label])=>`<button type="button" class="button poll-vote ${v}" data-meal-action="vote" data-id="${esc(p.id)}" data-vote="${v}" aria-pressed="${p.votes.find(x=>x.self)?.vote===v}">${label}</button>`).join('')}</div>`:''}`}
  <details data-meal-open="detail-${esc(p.id)}" ${state.get('detail-'+p.id)?'open':''}><summary>Részletek és szavazatok</summary>
  ${p.note?'<p class="stay-note">'+esc(p.note)+'</p>':''}${url?`<p><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Recept / étterem megnyitása ↗</a></p>`:''}
  ${ingredients.length?`<h4>Hozzávalók (teljes mennyiség)</h4><ul class="meal-ingredients">${ingredients.map(i=>`<li>${esc(i.name)} <strong>${esc(i.quantity)} ${esc(i.unit)}</strong></li>`).join('')}</ul>`:''}
  <ul class="poll-members">${p.votes.map(v=>`<li><span>${esc(v.name)}${v.self?' (te)':''}</span><span>${esc(mealVotes[v.vote]||'Még nem szavazott')}</span></li>`).join('')}</ul></details>
  ${p.final?`<details data-meal-open="tasks-${esc(p.id)}" ${state.get('tasks-'+p.id)?'open':''}><summary>Feladatok és felelősök</summary><ul class="meal-task-list">${Object.entries(mealTasks).map(([k,label])=>{
    const assigned=tasks.filter(t=>t.task===k).map(t=>t.user),mine=assigned.includes(self?.id);
    return `<li><div><strong>${label}</strong><p>${esc(members.filter(m=>assigned.includes(m.id)).map(m=>m.name).join(', ')||'Még nincs felelős')}</p></div>${active&&self?button(mine?'untask':'task',p,mine?'Visszavonom':'Vállalom',`data-task="${k}"`):''}</li>`;
  }).join('')}</ul></details>`:''}
  ${active?`<div class="detail-actions">${button(p.final?'plan':'edit',p,'Szerkesztés')}${p.final?'':button('finalize',p,'Véglegesítés')}${p.editable?button('delete',p,'Törlés'):''}${p.final&&trip.role==='owner'?button('reopen',p,'Szavazás újranyitása'):''}</div>`:''}</article>`;
}
export function renderMeals(trip,state=new Map()){
  if(!trip.meals)return '<section class="section poll-panel"><h2>Étkezések</h2><p>Futtasd a Sprint 8 adatbázis-frissítést (sprint8.sql).</p></section>';
  const active=trip.status==='active',g=mealGroups(trip.meals.items);
  const cards=list=>list.length?`<div class="activity-list">${list.map(p=>card(p,trip,active,state)).join('')}</div>`:'<p class="poll-empty">Még nincs étkezés.</p>';
  const section=(key,label,body,open=true)=>`<details class="activity-section" data-meal-open="${esc(key)}" ${(state.get(key)??open)?'open':''}><summary><strong>${label}</strong></summary>${body}</details>`;
  const daily=[...g.days].map(([date,list])=>section('day-'+date,esc(new Date(date+'T12:00:00').toLocaleDateString('hu-HU',{weekday:'long',month:'long',day:'numeric'})),cards(list))).join('');
  const preferences=trip.meals.preferences||[];
  return `<section class="section poll-panel" id="meals"><div class="section-heading"><h2>Étkezések</h2>${active?button('add',null,'+ Étkezésjavaslat'):''}</div>
  ${section('daily','Napi étkezési terv',daily||'<p class="poll-empty">Még nincs időzített étkezés.</p>')}
  ${section('proposals','Étkezési javaslatok és szavazás ('+g.proposals.length+')',cards(g.proposals))}
  ${section('unscheduled','Elfogadott, még nem ütemezett étkezések ('+g.unscheduled.length+')',cards(g.unscheduled),false)}
  ${section('diet','Étrendi igények',`<p class="muted">Opcionális, csak a nyaralás tagjai látják. Nem helyettesíti az allergének személyes ellenőrzését.</p>${active?button('diet',null,'Saját étrendi igényeim'):''}
  <ul class="meal-ingredients">${preferences.map(p=>`<li><strong>${esc(trip.meals.members.find(m=>m.id===p.user)?.name||'')}</strong><span>${esc(p.tags.map(k=>diets[k]).filter(Boolean).join(', '))}${p.note?' · '+esc(p.note):''}</span></li>`).join('')}</ul>`,false)}</section>`;
}
