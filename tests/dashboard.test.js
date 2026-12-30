import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summary,dashboard} from '../dashboard.js';
const now='2027-03-27T12:00';
const trip={id:'a',status:'active',startDate:'2027-03-29',endDate:'2027-04-04',name:'<Lake>',home:{
 me:'<Tomi>',uid:'a',stays:true,balances:[{currency:'HUF',id:'a',amount:-8400},{currency:'HUF',id:'b',amount:8400,name:'Anna'}],
 events:[{name:'Gone',date:'2027-03-27',time:'10:00'},{name:'Next',date:'2027-03-27',time:'13:00'}]}};
test('local dates, pending votes and personal settlement suggestions',()=>{
 const s=summary([trip],now);
 assert.equal(s.badge,'Még 2 nap');
 assert.equal(s.event.name,'Next');
 assert.deepEqual(s.actions.map(a=>a.tab),['stays','expenses']);
 assert.match(s.actions[1].title,/Anna/);
 assert.equal(summary([trip],'2027-03-30T12:00').badge,'Úton vagyunk');
});
test('escape names, link to correct modules and exclude closed trips',()=>{
 const html=dashboard([trip,{...trip,id:'b',status:'past'}],now);
 assert.doesNotMatch(html,/<Lake>|<Tomi>|#trip\/b/);
 assert.match(html,/#trip\/a\/expenses/);
 assert.match(html,/#trip\/a\/activities/);
 assert.match(dashboard([]),/data-create/);
 assert.match(dashboard([{...trip,home:null}]),/Sprint 14/);
});
test('tasks survive an undated second trip and settled balances vanish',()=>{
 const other={id:'c',status:'active',home:{shopping:true,tasks:[{name:'Dinner',task:'cooking'}]}};
 const s=summary([other,{...trip,home:{balances:[]}}],now);
 assert.equal(s.focus.id,'a');
 assert.deepEqual(s.actions.map(a=>a.tab),['shopping','meals']);
});
