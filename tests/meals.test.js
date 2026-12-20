import test from 'node:test';
import assert from 'node:assert/strict';
import {mealGroups,renderMeals,validateMeal} from '../meals.js';
const item=(id,extra={})=>({id,name:id,slot:'lunch',kind:'cooking',votes:[],tasks:[],ingredients:[],participants:[],...extra});
const trip=(items,status='active',preferences=[])=>({id:'trip',status,role:'owner',meals:{items,preferences,members:[{id:'a',name:'Anna',self:true},{id:'b',name:'Béla'}]}});
test('daily menu sorts slots, allows parallel meals, separates undated plans and proposals',()=>{
  const a=item('a',{final:true,date:'2027-07-17',slot:'breakfast'}),b=item('b',{final:true,date:a.date}),c=item('c',{final:true,date:a.date}),d=item('d',{final:true}),e=item('e',{votes:[{vote:'yes'}]}),f=item('f');
  const g=mealGroups([c,f,d,b,a,e]);
  assert.deepEqual(g.days.get(a.date),[a,b,c]);
  assert.deepEqual(g.unscheduled,[d]);assert.deepEqual(g.proposals,[e,f]);
});
test('meal validation accepts optional dates, rejects unsafe links and invalid amounts',()=>{
  const d={name:' Grill ',slot:'dinner',kind:'grill',price:'',ingredients:[{name:'Csirke',quantity:'1.5',unit:'kg'}]};
  assert.deepEqual(validateMeal(d).ingredients,[{name:'Csirke',quantity:1.5,unit:'kg'}]);
  assert.equal(validateMeal(d).name,'Grill');assert.equal(validateMeal(d).price,null);
  assert.throws(()=>validateMeal({...d,time:'10:00'}));
  assert.throws(()=>validateMeal({...d,url:'javascript:alert(1)'}));
  assert.throws(()=>validateMeal({...d,price:-3,currency:'HUF'}));
  for(const quantity of [0,-1,'abc',Infinity])assert.throws(()=>validateMeal({...d,ingredients:[{name:'x',quantity,unit:'kg'}]}));
  assert.throws(()=>validateMeal({...d,ingredients:[{name:'x',quantity:1,unit:'wrong'}]}));
});
test('meal cards escape user text, show participants, total cost, multiple volunteers and diet',()=>{
  const a=item('a',{name:'<script>',url:'javascript:alert(1)',final:true,date:'2027-07-17',participants:['a','b'],price:20,currency:'EUR',ingredients:[{name:'<b>',quantity:2,unit:'kg'}],tasks:[{user:'a',task:'cooking'},{user:'b',task:'cooking'}]});
  const b=item('b',{final:true,date:a.date});
  const html=renderMeals(trip([a,b],'active',[{user:'a',tags:['allergy'],note:'<img>'}]));
  assert.match(html,/40 EUR/);assert.match(html,/Anna, Béla/);assert.match(html,/data-meal-action="untask"/);assert.match(html,/data-meal-action="join"/);
  assert.match(html,/Ételallergia/);assert.match(html,/&lt;img&gt;/);assert.match(html,/&lt;b&gt;/);
  assert.doesNotMatch(html,/<script>|javascript:/);
  assert.doesNotMatch(renderMeals(trip([a,b],'past')), /data-meal-action/);
});
test('menu maintains collapsed state and missing migration is explicit',()=>{
  assert.match(renderMeals(trip([]),new Map([['daily',false]])),/data-meal-open="daily"\s*>/);
  assert.match(renderMeals({}),/sprint8.sql/);
});
