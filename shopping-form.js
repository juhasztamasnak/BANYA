import {ingredientUnits} from './meals.js';
import {shoppingCategories,validateShopping} from './shopping.js';
export function initShoppingForm({currentTrip,mutating,runMutation,save,notify}){
  const dialog=document.createElement('dialog');
  dialog.id='shopping-dialog';dialog.setAttribute('aria-labelledby','shopping-title');
  dialog.innerHTML=`<form><h2 id="shopping-title"></h2>
    <label>Tétel neve<input name="name" required maxlength="120"></label>
    <div class="activity-fields"><label>Mennyiség<input name="quantity" type="number" value="1" min="0.001" max="1000000" step="0.001" required></label><label>Mértékegység<select name="unit"></select></label></div>
    <label>Kategória<select name="category"></select></label>
    <label>Megjegyzés<textarea name="note" maxlength="500" rows="2"></textarea></label>
    <p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="button secondary" data-shopping-close>Mégse</button><button type="submit" class="button primary">Mentés</button></div></form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'),error=form.querySelector('.form-error');
  form.elements.unit.replaceChildren(...ingredientUnits.map(u=>new Option(u,u)));form.elements.unit.value='db';
  form.elements.category.replaceChildren(...Object.entries(shoppingCategories).map(([k,v])=>new Option(v,k)));
  let context=null;
  const payload=i=>({id:i.id,token:i.token,source:i.source});
  const find=(trip,el)=>trip?.shopping?.items.find(i=>i.id===el.dataset.id&&i.source===el.dataset.source);
  function open(trip,item){
    context={id:trip.id,item};form.reset();error.textContent='';
    form.elements.unit.value='db';
    dialog.querySelector('h2').textContent=item?'Tétel szerkesztése':'Új bevásárlási tétel';
    if(item)for(const key of ['name','quantity','unit','category','note'])form.elements[key].value=item[key]??'';
    dialog.showModal();form.elements.name.focus();
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(!context||mutating())return;
    let data;try{data=validateShopping(Object.fromEntries(new FormData(form)));}catch(e){error.textContent=e.message;return;}
    const {id,item}=context,submit=form.querySelector('[type=submit]');submit.disabled=true;
    await runMutation(async()=>{await save(id,item?'edit':'add',{source:'manual',...(item?payload(item):{}),...data});dialog.close();notify('Tétel mentve.');},m=>error.textContent=m);
    submit.disabled=false;
  });
  document.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b||mutating())return;
    if(b.hasAttribute('data-shopping-close')){dialog.close();return;}
    const action=b.dataset.shoppingAction;if(!action)return;
    const trip=currentTrip();if(trip?.status!=='active'||!trip.shopping)return;
    const item=find(trip,b);
    if(action==='add'||(action==='edit'&&item?.source==='manual')){open(trip,item);return;}
    if(!item||!['check','delete'].includes(action))return;
    if(action==='delete'&&!confirm('Törlöd ezt a bevásárlási tételt?'))return;
    await runMutation(async()=>{await save(trip.id,action,{...payload(item),checked:!item.checked});notify(action==='delete'?'Tétel törölve.':item.checked?'Újra beszerzendő.':'Megvéve!');});
  });
  document.addEventListener('change',async e=>{
    const el=e.target;if(!el.matches('[data-shopping-assign]'))return;
    const trip=currentTrip(),item=find(trip,el);if(!item||trip.status!=='active')return;
    const previous=item.assignee||'';
    if(mutating()){el.value=previous;return;}
    el.disabled=true;
    await runMutation(async()=>{await save(trip.id,'assign',{...payload(item),assignee:el.value||null});notify('Felelős mentve.');},m=>{el.value=previous;notify(m);});
    el.disabled=false;
  });
  dialog.addEventListener('cancel',e=>{if(mutating())e.preventDefault();});
  return ()=>{context=null;if(dialog.open)dialog.close();};
}
