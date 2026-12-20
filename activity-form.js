import {activityCategories,activityCurrencies,activityBookings,validateActivity} from './activities.js';
export function initActivityForm({currentTrip,mutating,runMutation,save,notify}){
  const dialog=document.createElement('dialog');
  dialog.id='activity-dialog';
  dialog.innerHTML=`<form id="activity-form"><h2 id="activity-title"></h2>
    <label>Program neve<input name="name" required maxlength="120"></label>
    <label>Kategória<select name="category"></select></label>
    <label>Helyszín<input name="location" maxlength="200"></label>
    <label>Weboldal vagy térképlink<input name="url" type="url" maxlength="2000"></label>
    <div class="activity-fields"><label>Becsült ár / fő<input name="price" type="number" min="0" max="1000000000" step="0.01"></label><label>Pénznem<select name="currency"></select></label></div>
    <label>Becsült időtartam (perc)<input name="duration" type="number" min="1" max="1440"></label>
    <label>Képek (legfeljebb 6 HTTPS-link, soronként egy)<textarea name="imageUrls" rows="3"></textarea></label>
    <label>Megjegyzés<textarea name="note" maxlength="2000" rows="3"></textarea></label>
    <label>Dátum (opcionális)<input name="date" type="date"></label>
    <div class="activity-fields"><label>Kezdés<input name="start" type="time"></label><label>Befejezés<input name="end" type="time"></label></div>
    <fieldset id="activity-booking"><legend>Foglalás</legend><label>Állapot<select name="booking"></select></label><label>Felelős<select name="responsible"></select></label></fieldset>
    <fieldset id="activity-people"><legend>Résztvevők</legend><p class="muted">A résztvevők később maguk is csatlakozhatnak vagy kiléphetnek.</p><div id="activity-checkboxes"></div></fieldset>
    <p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="button secondary" data-activity-close>Mégse</button><button type="submit" class="button primary">Mentés</button></div></form>`;
  document.body.append(dialog);dialog.setAttribute('aria-labelledby','activity-title');
  const form=dialog.querySelector('form'),field=n=>form.elements[n],error=form.querySelector('.form-error'),people=form.querySelector('#activity-checkboxes'),booking=form.querySelector('#activity-booking'),participants=form.querySelector('#activity-people');
  const options=(select,values)=>select.replaceChildren(...Object.entries(values).map(([v,n])=>new Option(n,v)));
  options(field('category'),activityCategories);options(field('booking'),activityBookings);
  field('currency').replaceChildren(...activityCurrencies.map(c=>new Option(c,c)));
  let context=null;
  function open(trip,action,p){
    context={id:trip.id,action,p};form.reset();error.textContent='';
    dialog.querySelector('h2').textContent={add:'Új programjavaslat',edit:'Program szerkesztése',finalize:'Program véglegesítése',plan:'Program ütemezése / foglalása'}[action];
    for(const key of ['name','category','location','url','price','currency','duration','note','date','start','end','booking'])if(p?.[key]!=null)field(key).value=p[key];
    field('imageUrls').value=(p?.images||[]).join('\n');
    booking.hidden=booking.disabled=!['finalize','plan'].includes(action);
    participants.hidden=participants.disabled=action!=='finalize';
    field('responsible').replaceChildren(new Option('Nincs megadva',''),...trip.activities.members.map(m=>new Option(m.name,m.id)));
    field('responsible').value=p?.responsible||'';
    people.replaceChildren();
    for(const m of trip.activities.members){
      const label=document.createElement('label'),check=document.createElement('input');
      label.className='activity-person';check.type='checkbox';check.name='participant';check.value=m.id;
      check.checked=p?.votes.some(v=>v.id===m.id&&v.vote==='yes');
      label.append(check,document.createTextNode(m.name));people.append(label);
    }
    dialog.showModal();
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(!context||mutating())return;
    const raw=new FormData(form);let data;
    try{data=validateActivity(Object.fromEntries(raw));data.participants=raw.getAll('participant');data.id=context.p?.id;data.token=context.p?.token;}
    catch(e){error.textContent=e.message;return;}
    const submit=form.querySelector('[type=submit]');submit.disabled=true;
    await runMutation(async()=>{await save(context.id,context.action,data);dialog.close();notify('Program mentve.');},m=>error.textContent=m);
    submit.disabled=false;
  });
  document.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b||mutating())return;
    if(b.hasAttribute('data-activity-close')){dialog.close();return;}
    const action=b.dataset.activityAction;if(!action)return;
    const trip=currentTrip();if(trip?.status!=='active'||!trip.activities)return;
    const p=trip.activities.items.find(p=>p.id===b.dataset.id);
    if(action==='add'||(p&&['edit','finalize','plan'].includes(action))){open(trip,action,p);return;}
    if(!p)return;
    if(action==='delete'&&!confirm('Törlöd a programot és a szavazatait?'))return;
    if(action==='reopen'&&!confirm('Újranyitod a szavazást? Az ütemezési javaslat megmarad, a résztvevők és a foglalás törlődnek.'))return;
    await runMutation(async()=>{await save(trip.id,action,{id:p.id,token:p.token,vote:b.dataset.vote});notify('Mentve.');});
  });
  dialog.addEventListener('cancel',e=>{if(mutating())e.preventDefault();});
  return ()=>{context=null;if(dialog.open)dialog.close();};
}
