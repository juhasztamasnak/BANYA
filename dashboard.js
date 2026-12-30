import {money,suggestions} from './expenses.js';
import {tripHref} from './trip-navigation.js';
import {dateLabel} from './model.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tasks={shopping:'Bevásárlás',cooking:'Főzés',prep:'Előkészítés',washing:'Mosogatás',booking:'Foglalás'};
const paths={
 vote:'M4 13h16v8H4z M8 13 4 9l8-8 8 8-4 4 M9 8l2 2 4-4',
 cart:'M2 3h3l3 13h11l3-9H6 M10 20h.1 M18 20h.1',
 pay:'M3 6a9 4 0 1 0 18 0 9 4 0 1 0-18 0 M3 6v12a9 4 0 0 0 18 0V6 M3 12a9 4 0 0 0 18 0',
 task:'M3 12l6 6L21 5'
};
export function clock(now=new Date()){
  const pad=x=>String(x).padStart(2,'0');
  return now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate())+'T'+pad(now.getHours())+':'+pad(now.getMinutes());
}
export function summary(trips,now=clock()){
  const today=now.slice(0,10), actions=[],events=[];
  const active=trips.filter(t=>t.status==='active').sort((a,b)=>(a.startDate||'z').localeCompare(b.startDate||'z'));
  const focus=active.find(t=>t.startDate&&(!t.endDate?t.startDate>=today:t.endDate>=today))||active.find(t=>!t.startDate)||active.at(-1);
  for(const trip of active){
    const h=trip.home;
    if(!h)continue;
    const add=(tab,title,icon='task',amount='')=>actions.push({trip,tab,title,icon,amount});
    if(h.dates)add('schedule','Szavazz az időpontról','vote');
    if(h.stays)add('stays','Szavazz a szállásról','vote');
    if(h.activities)add('activities','Szavazz a programokról','vote');
    if(h.meals)add('meals','Szavazz az étkezésekről','vote');
    if(h.booking)add('stays','Foglald le a szállást');
    if(h.shopping)add('shopping','Nézd meg a bevásárlólistád','cart');
    for(const k of h.tasks||[])if(!k.date||k.date>=today)add('meals',(tasks[k.task]||'Teendő')+' · '+k.name);
    for(const e of h.events||[]){
      if(e.date&&e.date+'T'+(e.time||'23:59')<now)continue;
      if(e.responsible)add('activities','Szervezés · '+e.name);
      if(e.date)events.push({...e,trip});
    }
    const balances=h.balances||[];
    for(const c of new Set(balances.map(b=>b.currency))){
      const group=balances.filter(b=>b.currency===c);
      for(const s of suggestions(Object.fromEntries(group.map(b=>[b.id,b.amount])))){
        if(s.from===h.uid)add('expenses','Elszámolás · '+group.find(b=>b.id===s.to).name,'pay',money(s.amount,c));
      }
    }
  }
  const key=e=>e.date+(e.time||'23:59');
  events.sort((a,b)=>key(a).localeCompare(key(b)));
  const days=focus?.startDate?(Date.parse(focus.startDate)-Date.parse(today))/86400000:null;
  const badge=days===null?'Tervezés alatt':days>0?'Még '+days+' nap':days===0?'Ma indulunk':focus.endDate>=today?'Úton vagyunk':'Az út véget ért';
  return {focus,actions,event:events[0],badge,multiple:active.length>1};
}

export function dashboard(trips,now=clock()){
  const {focus,actions,event:e,badge,multiple}=summary(trips,now);
  if(!focus)return '<section class="personal"><h1>Szia!</h1><a class="lake" href="#trips"><strong>Merre indulunk?</strong><span>Nyaralások megnyitása →</span></a><button class="button primary" data-create>＋ Új nyaralás</button></section>';
  const context=t=>multiple?'<small>'+esc(t.name)+'</small>':'';
  const lines=actions.map(a=>'<a class="todo" href="'+tripHref(a.trip.id,a.tab)+'"><svg aria-hidden="true" class="'+a.icon+'" viewBox="0 0 24 24"><path d="'+paths[a.icon]+'"/></svg><span>'+esc(a.title)+context(a.trip)+'</span><b>'+esc(a.amount)+'</b><i aria-hidden="true">›</i></a>').join('');
  const greeting=focus.home?.me?'Szia, '+esc(focus.home.me)+'!':'Szia!';
  let content='<h1>'+greeting+'</h1><a class="lake" href="'+tripHref(focus.id)+'"><strong>'+esc(focus.name)+'</strong><span>'+esc(dateLabel(focus))+'</span><b>'+badge+'</b></a>';
  if(!focus.home)return '<div class="personal">'+content+'<p>A személyes teendőkhöz a Sprint 14 adatbázis-frissítés szükséges.</p></div>';
  content+='<section><h2>Teendőim</h2>'+(lines||'<p>Nincs függőben lévő teendőd.</p>')+'</section>';
  if(e){
    const date=new Date(e.date+'T12:00');
    content+='<section><h2>Következő program</h2><a class="next-event" href="'+tripHref(e.trip.id,'activities')+'"><time datetime="'+esc(e.date)+'">'+date.toLocaleDateString('hu-HU',{month:'short'})+'<b>'+date.getDate()+'</b></time><span><strong>'+esc(e.name)+'</strong>'+esc([e.time,e.location].filter(Boolean).join(' · '))+context(e.trip)+'</span></a></section>';
  }
  return '<div class="personal">'+content+'</div>';
}
