export const currencies=['HUF','EUR','USD','GBP','CHF','PLN','CZK','JPY','RON'];
export const categories={stay:'Szállás',travel:'Utazás',food:'Étkezés',shopping:'Bevásárlás',activity:'Programok',other:'Egyéb'};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const scale=c=>['HUF','JPY'].includes(c)?1:100;
export function minor(value,c){
  const s=String(value).trim().replace(',','.');
  if(!currencies.includes(c)||!/^\d+(\.\d{1,2})?$/.test(s)|| (scale(c)===1&&s.includes('.')))throw Error('Érvényes összeget adj meg a pénznem pontosságával.');
  const [whole,fraction='']=s.split('.');
  const n=Number(whole)*scale(c)+(scale(c)===100?Number(fraction.padEnd(2,'0')):0);
  if(!Number.isSafeInteger(n)||n<0||n>100000000000)throw Error('Az összeg túl nagy.');
  return n;
}
export function splitEqual(amount,ids){
  const sorted=[...new Set(ids)].sort();
  if(!sorted.length||amount<sorted.length)throw Error('Válassz érintetteket, és adj meg elegendő összeget.');
  return Object.fromEntries(sorted.map((id,i)=>[id,Math.floor(amount/sorted.length)+(i<amount%sorted.length?1:0)]));
}
export function makeShares(amount,people,mode,c){
  if(mode==='equal')return splitEqual(amount,people.map(p=>p.id));
  const shares=Object.fromEntries(people.map(p=>[p.id,minor(p.value,c)]));
  if(!people.length||Object.values(shares).some(v=>v<=0)||Object.values(shares).reduce((a,b)=>a+b,0)!==amount)throw Error('Az egyedi részek összege egyezzen a teljes költséggel, és minden rész legyen pozitív.');
  return shares;
}
export function money(amount,c){
  return new Intl.NumberFormat('hu-HU',{style:'currency',currency:c,minimumFractionDigits:scale(c)===1?0:2,maximumFractionDigits:scale(c)===1?0:2}).format(amount/scale(c));
}
export function ledger(data){
  const groups={};
  function group(c){return groups[c]??={total:0,balances:Object.fromEntries(data.members.map(m=>[m.id,0]))};}
  for(const e of data.items){
    const g=group(e.currency);g.total+=e.amount;g.balances[e.payer]+=e.amount;
    for(const [id,n] of Object.entries(e.shares))g.balances[id]-=n;
  }
  for(const t of data.transfers){const g=group(t.currency);g.balances[t.from]+=t.amount;g.balances[t.to]-=t.amount;}
  return groups;
}
export function suggestions(balances){
  const sorted=Object.entries(balances).sort(([a],[b])=>a.localeCompare(b));
  const debt=sorted.filter(([,n])=>n<0).map(([id,n])=>[id,-n]);
  const credit=sorted.filter(([,n])=>n>0).map(([id,n])=>[id,n]);
  const result=[];
  while(debt.length&&credit.length){
    debt.sort((a,b)=>b[1]-a[1]);credit.sort((a,b)=>b[1]-a[1]);
    const d=debt[0],c=credit[0],amount=Math.min(d[1],c[1]);
    result.push({from:d[0],to:c[0],amount});
    d[1]-=amount;c[1]-=amount;if(!d[1])debt.shift();if(!c[1])credit.shift();
  }
  return result;
}
export function renderExpenses(trip,open=true){
  const data=trip.expenses;
  if(!data)return '<section class="section poll-panel"><h2>Közös költségek</h2><p class="poll-empty">A költségekhez futtasd a Sprint 6 adatbázis-frissítését.</p></section>';
  const active=trip.status==='active', name=id=>esc(data.members.find(m=>m.id===id)?.name||'Résztvevő');
  const btn=(action,id,label)=>`<button class="button secondary compact" data-expense-action="${action}" data-id="${esc(id)}">${label}</button>`;
  const groups=Object.entries(ledger(data));
  return `<section class="section poll-panel" id="expenses"><details class="expense-details" ${open?'open':''}><summary><h2>Közös költségek</h2></summary>
  <div class="poll-subhead"><h3>Kiadások és elszámolás</h3>${active?'<button class="button primary" data-expense-new>+ Új költség</button>':''}</div>
  ${groups.length?groups.map(([c,g])=>`<div class="expense-currency"><div class="poll-card-title"><h3>${c}</h3><strong>Összes kiadás: ${money(g.total,c)}</strong></div>
  <ul class="poll-members">${Object.entries(g.balances).map(([id,n])=>`<li><span>${name(id)}</span><strong class="${n>0?'expense-positive':n<0?'expense-negative':''}">${n>0?'+':''}${money(n,c)} ${n>0?'jár neki':n<0?'tartozik':'rendezve'}</strong></li>`).join('')}</ul>
  <h4>Javasolt utalások</h4>${suggestions(g.balances).map(t=>`<div class="expense-transfer"><span>${name(t.from)} → ${name(t.to)} <strong>${money(t.amount,c)}</strong></span>${active? `<button class="button secondary compact" data-expense-settle data-from="${esc(t.from)}" data-to="${esc(t.to)}" data-currency="${c}" data-amount="${t.amount}">Rendezve</button>`:''}</div>`).join('')||'<p class="poll-empty">Nincs fennmaradó tartozás.</p>'}</div>`).join(''):'<p class="poll-empty">Még nincs rögzített költség.</p>'}
  <h3 class="expense-heading">Költségek</h3><div class="poll-grid">${data.items.map(e=>`<article class="poll-card"><div class="poll-card-title"><h3>${esc(e.name)}</h3><strong>${money(e.amount,e.currency)}</strong></div><p>${categories[e.category]} · Fizette: ${name(e.payer)}</p><details><summary>Megosztás</summary><ul class="poll-members">${Object.entries(e.shares).map(([id,n])=>`<li><span>${name(id)}</span><strong>${money(n,e.currency)}</strong></li>`).join('')}</ul></details>${active&&e.editable?`<div class="poll-buttons">${btn('edit',e.id,'Szerkesztés')}${btn('delete',e.id,'Törlés')}</div>`:''}</article>`).join('')}</div>
  ${data.transfers.length?`<h3 class="expense-heading">Rögzített rendezések</h3>${data.transfers.map(t=>`<div class="expense-transfer"><span>${name(t.from)} → ${name(t.to)} <strong>${money(t.amount,t.currency)}</strong></span>${active&&t.editable?btn('undo',t.id,'Visszavonás'):''}</div>`).join('')}`:''}
  <p class="poll-empty">A pénznemeket külön számoljuk. A pozitív egyenleg visszajáró összeg, a negatív fizetendő tartozás.</p></details></section>`;
}
