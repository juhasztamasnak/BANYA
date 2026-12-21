import {ingredientUnits} from './meals.js';
export const shoppingCategories={food:'Élelmiszer',drink:'Ital',household:'Háztartás',other:'Egyéb'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function validateShopping(data){
  const name=String(data.name??'').trim(),quantity=Number(data.quantity),note=String(data.note??'').trim();
  if(!name||name.length>120||!Number.isFinite(quantity)||quantity<0.001||quantity>1000000||Math.abs(quantity*1000-Math.round(quantity*1000))>0.000001||!ingredientUnits.includes(data.unit)||!Object.hasOwn(shoppingCategories,data.category)||note.length>500)throw Error('Adj meg nevet, pozitív mennyiséget (legfeljebb 3 tizedesjeggyel), egységet és kategóriát.');
  return {name,quantity,unit:data.unit,category:data.category,note};
}
export function shoppingGroups(items){
  const sort=(a,b)=>a.name.localeCompare(b.name,'hu')||a.unit.localeCompare(b.unit,'hu');
  return {pending:items.filter(i=>!i.checked).sort(sort),done:items.filter(i=>i.checked).sort(sort)};
}
function row(i,members,active){
  const attrs=`data-id="${esc(i.id)}" data-source="${esc(i.source)}"`;
  const assignee=members.find(m=>m.id===i.assignee);
  return `<li class="shopping-row${i.checked?' shopping-checked':''}">
    ${active?`<button type="button" class="shopping-check" data-shopping-action="check" ${attrs} role="checkbox" aria-checked="${!!i.checked}" aria-label="${esc(i.name)} – ${i.checked?'visszajelölés':'megvéve'}">${i.checked?'✓':''}</button>`:`<span class="shopping-check" aria-label="${i.checked?'Megvéve':'Beszerzendő'}">${i.checked?'✓':''}</span>`}
    <div class="shopping-product"><div class="shopping-name"><strong>${esc(i.name)}</strong><span>${esc(Number(i.quantity).toLocaleString('hu-HU',{maximumFractionDigits:20}))} ${esc(i.unit)}</span></div>
    ${i.source==='meal'?`<p class="shopping-source">Étkezések: ${esc((i.sources||[]).join(', '))}</p>`:i.note?`<p class="shopping-source">${esc(i.note)}</p>`:''}
    ${active?`<label class="shopping-assignee">Felelős <select data-shopping-assign ${attrs}><option value="">Nincs kijelölve</option>${members.map(m=>`<option value="${esc(m.id)}" ${i.assignee===m.id?'selected':''}>${esc(m.name)}${m.self?' (te)':''}</option>`).join('')}</select></label>`:`<p class="shopping-source">Felelős: ${esc(assignee?.name||'Nincs kijelölve')}</p>`}
    </div>
    ${active&&i.source==='manual'?`<div class="shopping-actions"><button type="button" class="button secondary" data-shopping-action="edit" ${attrs}>Szerkesztés</button><button type="button" class="button secondary" data-shopping-action="delete" ${attrs}>Törlés</button></div>`:''}
  </li>`;
}
export function renderShopping(trip,doneOpen=false){
  if(!trip.shopping)return '<section class="section poll-panel"><h2>Bevásárlás</h2><p>Futtasd a Sprint 9 adatbázis-frissítést (sprint9.sql).</p></section>';
  const {items,members}=trip.shopping,active=trip.status==='active',g=shoppingGroups(items);
  const list=items=>`<ul class="shopping-list">${items.map(i=>row(i,members,active)).join('')}</ul>`;
  const pending=Object.entries(shoppingCategories).map(([k,label])=>{
    const category=g.pending.filter(i=>i.category===k);
    return category.length?`<div class="shopping-category"><h3>${label} <span>${category.length}</span></h3>${list(category)}</div>`:'';
  }).join('');
  return `<section class="section poll-panel" id="shopping"><div class="section-heading"><h2>Bevásárlólista</h2>${active?'<button type="button" class="button primary" data-shopping-action="add">+ Új tétel</button>':''}</div>
    <div class="shopping-progress"><strong>${g.done.length} / ${items.length} beszerezve</strong><progress value="${g.done.length}" max="${items.length||1}" aria-label="Beszerzett tételek"></progress></div>
    <p class="shopping-hint">A véglegesített étkezések hozzávalói automatikusan megjelennek. Az azonos nevű, azonos egységű hozzávalók összeadódnak. A kézi tételek külön maradnak.</p>
    <h3 class="shopping-subheading">Beszerzendő (${g.pending.length})</h3>${pending||'<p class="poll-empty">Nincs beszerzendő tétel.</p>'}
    <details class="activity-section" data-shopping-done ${doneOpen?'open':''}><summary><strong>Megvéve (${g.done.length})</strong></summary>${g.done.length?list(g.done):'<p class="poll-empty">Még nincs kipipált tétel.</p>'}</details>
  </section>`;
}
