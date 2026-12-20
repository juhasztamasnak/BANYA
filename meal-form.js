import {mealSlots,mealKinds,diets,ingredientUnits,validateMeal} from './meals.js';
import {activityCurrencies} from './activities.js';
export function initMealForm({currentTrip,mutating,runMutation,save,notify}){
  const dialog=document.createElement('dialog');
  dialog.id='meal-dialog';dialog.setAttribute('aria-labelledby','meal-title');
  dialog.innerHTML=`<form><h2 id="meal-title"></h2>
    <fieldset id="meal-fields"><label>Étel / étkezés neve<input name="name" required maxlength="120"></label>
    <div class="activity-fields"><label>Étkezés<select name="slot"></select></label><label>Típus<select name="kind"></select></label></div>
    <label>Helyszín<input name="location" maxlength="200"></label>
    <div class="activity-fields"><label>Dátum (opcionális)<input name="date" type="date"></label><label>Idő (opcionális)<input name="time" type="time"></label></div>
    <div class="activity-fields"><label>Becsült ár / fő<input name="price" type="number" min="0" max="1000000000" step="0.01"></label><label>Pénznem<select name="currency"></select></label></div>
    <label>Recept / étterem linkje<input name="url" type="url" maxlength="2000"></label>
    <label>Megjegyzés<textarea name="note" maxlength="2000" rows="3"></textarea></label>
    <fieldset><legend>Hozzávalók</legend><p class="muted">Add meg a teljes tervezett mennyiséget; nem szorozzuk automatikusan a létszámmal.</p><div id="meal-ingredient-rows"></div><button type="button" class="button secondary" id="meal-add-ingredient">+ Hozzávaló</button></fieldset>
    <fieldset id="meal-participants"><legend>Résztvevők</legend><p class="muted">Később mindenki maga is csatlakozhat vagy kiléphet.</p><div id="meal-people"></div></fieldset></fieldset>
    <fieldset id="meal-diet"><legend>Saját étrendi igények</legend><p class="muted">Csak azt add meg, amit meg szeretnél osztani a nyaralás résztvevőivel. Minden jelölés törlésével és üres megjegyzéssel eltávolíthatod az adatokat.</p><div id="meal-diet-options"></div><label>Részletek, allergének<textarea name="dietNote" maxlength="1000" rows="3"></textarea></label></fieldset>
    <p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="button secondary" data-meal-close>Mégse</button><button type="submit" class="button primary">Mentés</button></div></form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),field=n=>form.elements[n],error=form.querySelector('.form-error');
  const fields=form.querySelector('#meal-fields'),diet=form.querySelector('#meal-diet'),people=form.querySelector('#meal-people'),participantField=form.querySelector('#meal-participants'),rows=form.querySelector('#meal-ingredient-rows');
  for(const [name,opts] of [['slot',mealSlots],['kind',mealKinds],['currency',Object.fromEntries(activityCurrencies.map(c=>[c,c]))]])field(name).replaceChildren(...Object.entries(opts).map(([v,n])=>new Option(n,v)));
  function check(container,name,value,label,checked){
    const wrap=document.createElement('label'),input=document.createElement('input');
    input.type='checkbox';input.name=name;input.value=value;input.checked=checked;wrap.className='activity-person';wrap.append(input,document.createTextNode(label));container.append(wrap);
  }
  function addIngredient(i={}){
    if(rows.children.length>=40)return;
    const row=document.createElement('div');row.className='meal-ingredient-row';
    row.innerHTML='<label>Hozzávaló<input name="ingredientName" required maxlength="120"></label><div class="meal-quantity"><label>Mennyiség<input name="ingredientQuantity" required type="number" min="0.001" max="1000000" step="0.001"></label><label>Egység<select name="ingredientUnit"></select></label><button type="button" class="button secondary" aria-label="Hozzávaló eltávolítása">×</button></div>';
    row.querySelector('[name=ingredientName]').value=i.name||'';
    row.querySelector('[name=ingredientQuantity]').value=i.quantity??'';
    const unit=row.querySelector('select');unit.replaceChildren(...ingredientUnits.map(u=>new Option(u,u)));unit.value=i.unit||'db';
    row.querySelector('button').addEventListener('click',()=>row.remove());
    rows.append(row);
  }
  form.querySelector('#meal-add-ingredient').addEventListener('click',()=>addIngredient());
  let context=null;
  function open(trip,action,p){
    context={id:trip.id,action,p};form.reset();error.textContent='';rows.replaceChildren();people.replaceChildren();
    const isDiet=action==='diet';
    fields.hidden=fields.disabled=isDiet;diet.hidden=diet.disabled=!isDiet;
    dialog.querySelector('h2').textContent={add:'Új étkezésjavaslat',edit:'Étkezés szerkesztése',plan:'Étkezés szerkesztése',finalize:'Étkezés véglegesítése',diet:'Saját étrendi igényeim'}[action];
    if(isDiet){
      const options=form.querySelector('#meal-diet-options');options.replaceChildren();
      const self=trip.meals.members.find(m=>m.self),pref=trip.meals.preferences.find(x=>x.user===self?.id);
      for(const [k,v] of Object.entries(diets))check(options,'dietTag',k,v,pref?.tags.includes(k)||false);
      field('dietNote').value=pref?.note||'';
    }else{
      for(const key of ['name','slot','kind','location','date','time','price','currency','url','note'])if(p?.[key]!=null)field(key).value=p[key];
      for(const i of p?.ingredients||[])addIngredient(i);
      participantField.hidden=participantField.disabled=action!=='finalize';
      for(const m of trip.meals.members)check(people,'participant',m.id,m.name,p?.votes.some(v=>v.id===m.id&&v.vote==='yes')||false);
    }
    dialog.showModal();
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(!context||mutating())return;
    const raw=new FormData(form);let data;
    try{
      if(context.action==='diet')data={tags:raw.getAll('dietTag'),note:raw.get('dietNote')};
      else data=validateMeal({...Object.fromEntries(raw),ingredients:[...rows.children].map(r=>({name:r.querySelector('[name=ingredientName]').value,quantity:r.querySelector('[name=ingredientQuantity]').value,unit:r.querySelector('select').value})),participants:raw.getAll('participant'),id:context.p?.id,token:context.p?.token});
    }catch(e){error.textContent=e.message;return;}
    const submit=form.querySelector('[type=submit]');submit.disabled=true;
    await runMutation(async()=>{await save(context.id,context.action,data);dialog.close();notify('Étkezési terv mentve.');},m=>error.textContent=m);
    submit.disabled=false;
  });
  document.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b||mutating())return;
    if(b.hasAttribute('data-meal-close')){dialog.close();return;}
    const action=b.dataset.mealAction;if(!action)return;
    const trip=currentTrip();if(trip?.status!=='active'||!trip.meals)return;
    const p=trip.meals.items.find(p=>p.id===b.dataset.id);
    if(['add','diet'].includes(action)||(p&&['edit','finalize','plan'].includes(action))){open(trip,action,p);return;}
    if(!p)return;
    if(action==='delete'&&!confirm('Törlöd az étkezést, a szavazatokat, a hozzávalókat és a feladatokat?'))return;
    if(action==='reopen'&&!confirm('Újranyitod a szavazást? A részvétel és a feladatvállalások törlődnek.'))return;
    await runMutation(async()=>{await save(trip.id,action,{id:p.id,token:p.token,vote:b.dataset.vote,task:b.dataset.task});notify('Mentve.');});
  });
  dialog.addEventListener('cancel',e=>{if(mutating())e.preventDefault();});
  return ()=>{context=null;if(dialog.open)dialog.close();};
}
