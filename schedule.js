import { dateLabel } from './model.js';

export const voteLabels = {yes:'Megfelel',maybe:'Megoldható',no:'Nem felel meg'};
const attendanceLabels = {yes:'Részt veszek',no:'Nem veszek részt'};
const safe = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function dayCount(start,end) {
  return Math.round((Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000)+1;
}
export function voteCounts(votes) {
  const counts={yes:0,maybe:0,no:0,missing:0};
  for(const {vote} of votes) counts[Object.hasOwn(voteLabels,vote)?vote:'missing']++;
  return counts;
}
export function leadingProposals(proposals) {
  const ranked=proposals.map(p=>({id:p.id,...voteCounts(p.votes)}));
  ranked.sort((a,b)=>b.yes-a.yes||b.maybe-a.maybe||a.no-b.no);
  const best=ranked[0];
  if(!best||!best.yes&&!best.maybe)return [];
  return ranked.filter(p=>p.yes===best.yes&&p.maybe===best.maybe&&p.no===best.no).map(p=>p.id);
}
export function durationResults(votes) {
  const counts=new Map();
  for(const {days} of votes) if(Number.isInteger(days)&&days>=1&&days<=60)counts.set(days,(counts.get(days)||0)+1);
  return [...counts].sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
}
function members(rows,field,labels) {
  return '<ul class="poll-members">'+rows.map(row=>`<li><span>${safe(row.name)}${row.self?' (te)':''}</span><span class="poll-chip ${safe(row[field]??'missing')}">${safe(labels[row[field]]||'Még nem válaszolt')}</span></li>`).join('')+'</ul>';
}
function buttons(labels,current,action,attrs='') {
  return '<div class="poll-buttons">'+Object.entries(labels).map(([v,label])=>`<button type="button" class="button poll-vote ${v}" aria-pressed="${v===current}" data-schedule-action="${action}" data-value="${v}" ${attrs}>${safe(label)}</button>`).join('')+'</div>';
}
export function renderSchedule(trip) {
  const s=trip.schedule;
  if(!s)return '<section class="section poll-panel" id="schedule"><h2>Időpontok</h2><p>A szavazáshoz szükséges a Sprint 4 adatbázis-frissítés.</p></section>';
  const active=trip.status==='active', open=active&&!s.final;
  const leaders=leadingProposals(s.proposals);
  const duration=durationResults(s.durations), mine=s.durations.find(x=>x.self)?.days;
  const selected=s.proposals.find(p=>p.id===s.final?.proposalId);
  return `<section class="section poll-panel" id="schedule">
    <div class="section-heading"><h2>Időpontok és szavazás</h2><span class="poll-state">${s.final?'Véglegesítve':open?'Egyeztetés alatt':'Lezárt út'}</span></div>
    ${s.final?`<div class="poll-final"><h3>Végleges időpont</h3><p>${safe(dateLabel(trip))} · ${dayCount(trip.startDate,trip.endDate)} nap</p>
      <h3>Részvétel visszaigazolása</h3><p>${s.attendance.filter(a=>a.answer==='yes').length}/${s.attendance.length} fő visszaigazolta a részvételt.</p>
      ${active?buttons(attendanceLabels,s.attendance.find(a=>a.self)?.answer,'attendance',`data-token="${safe(s.final.token)}"`):''}
      ${members(s.attendance,'answer',attendanceLabels)}
      ${active&&trip.role==='owner'?`<button class="button secondary" data-schedule-action="reopen" data-token="${safe(s.final.token)}">Szavazás újranyitása</button>`:''}</div>`:''}
    <div class="poll-subhead"><h3>Javasolt időpontok</h3>${open?'<button class="button primary compact" data-schedule-dialog="propose">＋ Időpontjavaslat</button>':''}</div>
    ${s.proposals.length?'':'<p class="poll-empty">Még nincs időpontjavaslat.</p>'}
    <div class="poll-grid">${s.proposals.map(p=>{
      const c=voteCounts(p.votes), winner=leaders.includes(p.id), chosen=selected?.id===p.id;
      return `<article class="poll-card ${winner&&!s.final||chosen?'poll-leading':''}"><div class="poll-card-title"><h3>${safe(dateLabel(p))}</h3><span>${dayCount(p.startDate,p.endDate)} nap</span></div>
        ${chosen?'<span class="poll-badge">Véglegesített</span>':winner&&!s.final?'<span class="poll-badge">Legnépszerűbb</span>':''}
        <div class="poll-counts"><span class="poll-chip yes">${c.yes} megfelel</span><span class="poll-chip maybe">${c.maybe} megoldható</span><span class="poll-chip no">${c.no} nem felel meg</span><span class="poll-chip missing">${c.missing} nem szavazott</span></div>
        ${open?buttons(voteLabels,p.votes.find(v=>v.self)?.vote,'vote',`data-proposal="${safe(p.id)}"`):''}
        <details ${open?'':'open'}><summary>Szavazatok résztvevőnként</summary>${members(p.votes,'vote',voteLabels)}</details>
        ${open?`<button class="button secondary" data-schedule-action="finalize" data-proposal="${safe(p.id)}">Időpont véglegesítése</button>`:''}</article>`;
    }).join('')}</div>
    <div class="poll-subhead"><h3>Hány napos legyen?</h3>${open?'<button class="button primary compact" data-schedule-dialog="duration">Időtartam szavazása</button>':''}</div>
    <p class="poll-empty">${mine?'A szavazatod: '+mine+' nap.':'Még nem szavaztál az időtartamra.'} (Érkezés és hazautazás napjával együtt.)</p>
    ${duration.length?`<div class="duration-results">${duration.map(([days,count])=>`<div class="duration-row"><strong>${days} nap</strong><div class="duration-track"><div style="width:${100*count/s.durations.length}%"></div></div><span>${count}/${s.durations.length} fő</span></div>`).join('')}</div>`:'<p class="poll-empty">Még nincs szavazat.</p>'}
    <ul class="poll-members">${s.durations.map(v=>`<li><span>${safe(v.name)}${v.self?' (te)':''}</span><span>${v.days?safe(v.days)+' nap':'Még nem szavazott'}</span></li>`).join('')}</ul>
  </section>`;
}
