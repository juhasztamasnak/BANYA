import {currencies,categories,scale,minor,makeShares,money} from './expenses.js';

export function initExpenseForm({currentTrip,mutating,runMutation,save,notify}){
  const dialog=document.querySelector('#expense-dialog'),form=document.querySelector('#expense-form');
  const error=document.querySelector('#expense-error'), people=document.querySelector('#expense-people');
  let context=null;
  const field=name=>form.elements[name];
  field('currency').replaceChildren(...currencies.map(c=>new Option(c,c)));
  field('category').replaceChildren(...Object.entries(categories).map(([v,n])=>new Option(n,v)));
  function update(){
    const step=scale(field('currency').value)===1?'1':'0.01';
    field('amount').step=step;field('amount').min=step;
    for(const row of people.children){
      const checked=row.querySelector('input[type=checkbox]').checked;
      const amount=row.querySelector('input[type=number]');
      amount.hidden=field('mode').value!=='custom';amount.disabled=!checked||amount.hidden;amount.step=step;amount.min=step;
    }
  }
  form.addEventListener('change',update);
  function open(trip,item){
    if(mutating()||trip?.status!=='active'||!trip.expenses)return;
    context={id:trip.id,item};form.reset();error.textContent='';
    field('payer').replaceChildren(...trip.expenses.members.map(m=>new Option(m.name,m.id)));
    field('payer').value=item?.payer||trip.expenses.members.find(m=>m.self)?.id||trip.expenses.members[0]?.id;
    field('currency').value=item?.currency||'HUF';field('category').value=item?.category||'other';
    field('name').value=item?.name||'';field('amount').value=item?item.amount/scale(item.currency):'';
    field('mode').value=item?'custom':'equal';
    people.replaceChildren();
    for(const m of trip.expenses.members){
      const row=document.createElement('div');row.className='expense-person';
      const label=document.createElement('label'),check=document.createElement('input');
      check.type='checkbox';check.value=m.id;check.checked=!item||Object.hasOwn(item.shares,m.id);
      label.append(check,document.createTextNode(m.name));
      const amount=document.createElement('input');amount.type='number';amount.setAttribute('aria-label',m.name+' része');amount.placeholder='Összeg';
      if(item&&check.checked)amount.value=item.shares[m.id]/scale(item.currency);
      row.append(label,amount);people.append(row);
    }
    document.querySelector('#expense-title').textContent=item?'Költség szerkesztése':'Új költség';
    update();dialog.showModal();
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(!context||mutating())return;
    error.textContent='';
    const currency=field('currency').value;
    let data;
    try{
      const amount=minor(field('amount').value,currency);
      const selected=[...people.children].filter(r=>r.querySelector('input[type=checkbox]').checked).map(r=>({id:r.querySelector('input[type=checkbox]').value,value:r.querySelector('input[type=number]').value}));
      const name=field('name').value.trim();if(!name||!amount)throw Error('Adj meg nevet és pozitív összeget.');
      data={name,amount,currency,category:field('category').value,payer:field('payer').value,shares:makeShares(amount,selected,field('mode').value,currency),id:context.item?.id,token:context.item?.token};
    }catch(e){error.textContent=e.message;return;}
    const submit=form.querySelector('[type=submit]');submit.disabled=true;
    await runMutation(async()=>{await save(context.id,context.item?'edit':'add',data);dialog.close();notify('Költség mentve.');},m=>error.textContent=m);
    submit.disabled=false;
  });
  document.addEventListener('click',async e=>{
    const button=e.target.closest('button');if(!button||mutating())return;
    if(button.hasAttribute('data-expense-close')){dialog.close();return;}
    const trip=currentTrip();if(trip?.status!=='active'||!trip.expenses)return;
    if(button.hasAttribute('data-expense-new')){open(trip);return;}
    const action=button.dataset.expenseAction;
    if(action==='edit'){const item=trip.expenses.items.find(i=>i.id===button.dataset.id&&i.editable);if(item)open(trip,item);return;}
    if(action==='delete'||action==='undo'){
      const item=(action==='delete'?trip.expenses.items:trip.expenses.transfers).find(i=>i.id===button.dataset.id&&i.editable);
      if(!item||!confirm(action==='delete'?'Törlöd ezt a költséget? Az egyenlegek újraszámolódnak.':'Visszavonod a rögzített rendezést?'))return;
      await runMutation(async()=>{await save(trip.id,action,{id:item.id,token:item.token});notify('Mentve.');});
    }
    if(button.hasAttribute('data-expense-settle')){
      const {from,to,currency,amount}=button.dataset;
      const name=id=>trip.expenses.members.find(m=>m.id===id)?.name;
      if(!confirm(name(from)+' → '+name(to)+': '+money(Number(amount),currency)+' ténylegesen átadásra került?'))return;
      await runMutation(async()=>{await save(trip.id,'settle',{from,to,currency,amount:Number(amount)});notify('Rendezés rögzítve.');});
    }
  });
  dialog.addEventListener('cancel',e=>{if(mutating())e.preventDefault();});
  return ()=>{context=null;if(dialog.open)dialog.close();};
}
