import { dayCount, voteCounts, leadingProposals } from './schedule.js';
export const bookingLabels={pending:'Foglalásra vár',booked:'Lefoglalva',deposit:'Előleg fizetve',paid:'Teljesen kifizetve'};
const labels={yes:'Tetszik',maybe:'Elfogadható',no:'Nem tetszik'};
const safe=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function safeUrl(value,image=false){
  try{const u=new URL(value);return (image?u.protocol==='https:':['https:','http:'].includes(u.protocol))&&!u.username&&!u.password?u.href:'';}catch{return '';}
}
export const MAX_STAY_IMAGES=6;
export function parseStayImages(value){
  const lines=String(value??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(lines.length>MAX_STAY_IMAGES)throw new Error('Legfeljebb 6 képlink adható meg.');
  const urls=lines.map(line=>{
    const url=safeUrl(line,true);
    if(!url||url.length>2000)throw new Error('Minden képhez érvényes, közvetlen HTTPS-linket adj meg.');
    return url;
  });
  return [...new Set(urls)];
}
export function stayImages(p){
  const values=Array.isArray(p?.imageUrls)?p.imageUrls:[p?.imageUrl];
  return [...new Set(values.map(v=>safeUrl(v,true)).filter(Boolean))].slice(0,MAX_STAY_IMAGES);
}
export function costParts(trip,p){
  const n=trip.schedule?.final?trip.schedule.attendance.filter(a=>a.answer==='yes').length:0;
  const all=trip.members?.length??0;
  // Until every member has responded, estimates use all members except explicit declines.
  const declined=trip.schedule?.final?trip.schedule.attendance.filter(a=>a.answer==='no').length:0;
  const people=Math.max(n,all-declined);
  const nights=trip.startDate&&trip.endDate?dayCount(trip.startDate,trip.endDate)-1:0;
  const price=p.price==null||p.price===''?null:Number(p.price);
  return {people,nights,price,perPerson:price!==null&&people>0?price/people:null,perNight:price!==null&&nights>0?price/nights:null,perPersonNight:price!==null&&people>0&&nights>0?price/people/nights:null};
}
const money=(n,c)=>n==null?'—':new Intl.NumberFormat('hu-HU',{style:'currency',currency:c,maximumFractionDigits:c==='HUF'?0:2}).format(n);
export function selectedStay(trip){return trip.stays?.proposals.find(p=>p.id===trip.stays.final?.proposalId);}
export function galleryIndex(index,delta,length){
  if(length<1)return 0;
  return ((index+delta)%length+length)%length;
}
export function renderStayCarousel(images,id,index=0){
  if(!images.length)return '';
  const current=Number.isInteger(index)?Math.max(0,Math.min(index,images.length-1)):0;
  return `<div class="stay-carousel ${images.length===1?'single':''}" data-gallery-id="${safe(id)}" data-index="${current}" role="group" aria-label="Szállás képgaléria">
    <div class="stay-carousel-stage">
    ${images.length>1?'<button class="stay-arrow prev" type="button" data-gallery-step="-1" aria-label="Előző kép">‹</button>':''}
    <div class="stay-carousel-frame">${images.map((image,i)=>`<img class="stay-slide" src="${safe(image)}" alt="Szállás képe ${i+1}" loading="lazy" referrerpolicy="no-referrer" ${i!==current?'hidden':''}>`).join('')}</div>
    ${images.length>1?'<button class="stay-arrow next" type="button" data-gallery-step="1" aria-label="Következő kép">›</button>':''}
    </div>
    ${images.length>1?`<p class="stay-carousel-count" aria-live="polite">${current+1} / ${images.length}</p>`:''}
    </div>`;
}
export function moveStayGallery(gallery,delta){
  const slides=[...gallery.querySelectorAll('.stay-slide')];
  if(!slides.length)return;
  const index=galleryIndex(Number(gallery.dataset.index)||0,delta,slides.length);
  gallery.dataset.index=String(index);
  slides.forEach((slide,i)=>{slide.hidden=i!==index;});
  const count=gallery.querySelector('.stay-carousel-count');
  if(count)count.textContent=(index+1)+' / '+slides.length;
}
export function renderStays(trip,galleryPositions=new Map()){
  const s=trip.stays;
  if(!s)return '<section class="section poll-panel"><h2>Szállás</h2><p>A szállásszavazáshoz futtasd a Sprint 5 adatbázis-frissítést.</p></section>';
  const active=trip.status==='active',open=active&&!s.final,chosen=selectedStay(trip),leaders=leadingProposals(s.proposals);
  return `<section class="section poll-panel" id="stays">
    <div class="section-heading"><h2>Szállás</h2><span class="poll-state">${s.final?'Véglegesítve':open?'Egyeztetés alatt':'Lezárt út'}</span></div>
    ${chosen?`<div class="poll-final"><h3>${safe(chosen.name)}</h3><p>${safe(bookingLabels[s.final.status])} · ${money(chosen.price,chosen.currency)}</p>
    <p>Felelős: ${safe(s.members.find(m=>m.id===s.final.responsible)?.name||'Nincs megadva')} · Határidő: ${safe(s.final.deadline||'Nincs megadva')}</p>
    ${active?'<button class="button secondary" data-stay-dialog="booking">Foglalás szerkesztése</button>':''}
    ${active&&trip.role==='owner'?'<button class="button secondary" data-stay-action="reopen">Szavazás újranyitása</button>':''}</div>`:''}
    <div class="poll-subhead"><h3>Szállásjavaslatok</h3>${open?'<button class="button primary compact" data-stay-dialog="propose">＋ Szállásjavaslat</button>':''}</div>
    ${s.proposals.length?'':'<p class="poll-empty">Még nincs szállásjavaslat.</p>'}
    ${s.proposals.length?`<p class="poll-empty">Becsült árak a várható résztvevők és a megadott dátumok alapján, átváltás nélkül.</p><div class="stay-table"><table><thead><tr><th>Szállás</th><th>Teljes ár</th><th>Ár/fő</th><th>🟢</th><th>🟡</th><th>🔴</th></tr></thead><tbody>${s.proposals.map(p=>{const c=voteCounts(p.votes),cost=costParts(trip,p);return `<tr><th scope="row">${safe(p.name)}</th><td>${money(cost.price,p.currency)}</td><td>${money(cost.perPerson,p.currency)}</td><td>${c.yes}</td><td>${c.maybe}</td><td>${c.no}</td></tr>`;}).join('')}</tbody></table></div>`:''}
    <div class="poll-grid">${s.proposals.map(p=>{
      const c=voteCounts(p.votes),cost=costParts(trip,p),winner=!s.final&&leaders.includes(p.id),selected=chosen?.id===p.id;
      const link=safeUrl(p.url),images=stayImages(p);
      return `<article class="poll-card ${winner||selected?'poll-leading':''}"><div class="poll-card-title"><h3>${safe(p.name)}</h3><strong>${money(cost.price,p.currency)}</strong></div>
      ${selected?'<span class="poll-badge">Véglegesített</span>':winner?'<span class="poll-badge">Legnépszerűbb</span>':''}
      ${renderStayCarousel(images,p.id,galleryPositions.get(p.id))}
      <p>${safe(p.location||'')}</p><div class="poll-counts"><span class="poll-chip yes">${c.yes} tetszik</span><span class="poll-chip maybe">${c.maybe} elfogadható</span><span class="poll-chip no">${c.no} nem tetszik</span></div>
      ${open?`<div class="poll-buttons">${Object.entries(labels).map(([v,label])=>`<button class="button poll-vote ${v}" type="button" aria-pressed="${p.votes.find(row=>row.self)?.vote===v}" data-stay-action="vote" data-proposal="${safe(p.id)}" data-value="${v}">${label}</button>`).join('')}</div>`:''}
      <details><summary>Szállás részletei</summary>
      <p>Férőhely: ${safe(p.capacity??'—')} · Hálószoba: ${safe(p.bedrooms??'—')}</p>
      <p>Ár/fő: ${money(cost.perPerson,p.currency)} (${cost.people} fő) · Ár/éj: ${money(cost.perNight,p.currency)} · Ár/fő/éj: ${money(cost.perPersonNight,p.currency)}</p>
      ${p.capacity!=null&&p.capacity<cost.people?'<p class="form-error">A férőhely nem elegendő a várható résztvevőknek.</p>':''}
      ${p.note?`<p class="stay-note">${safe(p.note)}</p>`:''}${link?`<a href="${safe(link)}" target="_blank" rel="noopener noreferrer">Szállás megnyitása ↗</a>`:''}</details>
      <details><summary>Szavazatok résztvevőnként</summary><ul class="poll-members">${p.votes.map(v=>`<li><span>${safe(v.name)}${v.self?' (te)':''}</span><span class="poll-chip ${safe(v.vote||'missing')}">${labels[v.vote]||'Még nem szavazott'}</span></li>`).join('')}</ul></details>
      ${open?`<button class="button secondary" data-stay-dialog="edit" data-proposal="${safe(p.id)}">Szerkesztés</button><button class="button secondary" data-stay-action="finalize" data-proposal="${safe(p.id)}">Szállás véglegesítése</button>`:''}${open&&trip.role==='owner'?`<button class="button secondary stay-delete" data-stay-action="delete" data-proposal="${safe(p.id)}">Szállás törlése</button>`:''}</article>`;
    }).join('')}</div></section>`;
}
