import test from 'node:test';
import assert from 'node:assert/strict';
import {costParts,safeUrl,renderStays,selectedStay} from '../stays.js';
const p={id:'a',name:'<Test>',price:240000,currency:'HUF',capacity:2,votes:[{name:'Member',self:true,vote:'yes'}]};
const trip={status:'active',role:'owner',startDate:'2027-06-01',endDate:'2027-06-05',members:[{}, {}, {}],stays:{proposals:[p],members:[],final:null}};
test('total cost estimates distinguish nights from travel days',()=>{
 assert.deepEqual(costParts(trip,p),{people:3,nights:4,price:240000,perPerson:80000,perNight:60000,perPersonNight:20000});
 assert.equal(costParts({...trip,startDate:''},p).perNight,null);
 assert.equal(costParts(trip,{price:null}).perPerson,null);
 assert.equal(costParts({...trip,schedule:{final:{},attendance:[{answer:'no'},{answer:'yes'},{answer:null}]}},p).people,2);
});
test('links reject executable schemes and credentials',()=>{
 assert.equal(safeUrl('javascript:alert(1)'),'');
 assert.equal(safeUrl('https://user:pass@example.com'),'');
 assert.equal(safeUrl('http://example.com',true),'');
 assert.equal(safeUrl('https://example.com'),'https://example.com/');
});
test('proposal UI escapes text and selects the current vote',()=>{
 const html=renderStays(trip);
 assert.ok(html.includes('&lt;Test&gt;'));
 assert.ok(html.includes('aria-pressed="true" data-stay-action="vote"'));
 assert.ok(html.includes('Legnépszerűbb'));
 assert.ok(html.includes('data-stay-dialog="edit" data-proposal="a"'));
 assert.ok(!renderStays({...trip,status:'past'}).includes('data-stay-dialog="edit"'));
 assert.ok(html.includes('férőhely nem elegendő'));
 assert.ok(!renderStays({...trip,status:'past'}).includes('data-stay-action='));
});
test('selected stay closes voting but allows booking and owner reopen',()=>{
 const t={...trip,stays:{...trip.stays,final:{proposalId:'a',status:'booked'}}};
 assert.equal(selectedStay(t),p);
 assert.ok(renderStays(t).includes('Lefoglalva'));
 assert.ok(!renderStays(t).includes('data-stay-action="vote"'));
 assert.ok(!renderStays(t).includes('data-stay-dialog="edit"'));
 assert.ok(renderStays(t).includes('data-stay-action="reopen"'));
 assert.ok(!renderStays({...t,role:'member'}).includes('data-stay-action="reopen"'));
});
