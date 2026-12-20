import test from 'node:test';
import assert from 'node:assert/strict';
import {activityGroups,sortProposals,overlaps,renderActivities,validateActivity} from '../activities.js';
const item=(id,extra={})=>({id,name:id,category:'hike',votes:[],participants:[],images:[],booking:'none',...extra});
const trip=(items,status='active')=>({id:'trip',status,role:'member',activities:{items,members:[{id:'a',name:'Anna',self:true},{id:'b',name:'Béla'}]}});
test('proposals ranked by yes then maybe then no, independent of finalized programs',()=>{
  const a=item('a',{votes:[{vote:'maybe'}]}),b=item('b',{votes:[{vote:'yes'}]}),c=item('c',{final:true});
  assert.deepEqual(sortProposals([a,b]).map(p=>p.id),['b','a']);
  assert.deepEqual(activityGroups([a,c,b]).unscheduled,[c]);
});
test('itinerary order, overlapping intervals, adjacent intervals and undated items',()=>{
  const a=item('a',{final:true,date:'2027-07-17',start:'09:00',end:'11:00'});
  const b=item('b',{final:true,date:'2027-07-17',start:'10:00',end:'12:00'});
  const c=item('c',{final:true,date:'2027-07-17',start:'11:00',end:'13:00'});
  const d=item('d',{final:true});
  const items=[c,d,b,a];
  assert.deepEqual(activityGroups(items).scheduled,[a,b,c]);
  assert.deepEqual(overlaps(a,items),[b]);
  assert.deepEqual(overlaps(d,items),[]);
});
test('voluntary participation, parallel activities, safety and closed trips',()=>{
  const a=item('a',{name:'<script>',final:true,date:'2027-07-17',start:'09:00',end:'11:00',participants:['a'],url:'javascript:alert(1)'});
  const b=item('b',{final:true,date:a.date,start:'10:00',end:'12:00',participants:['b']});
  const html=renderActivities(trip([a,b]));
  assert.match(html,/Párhuzamos/);assert.doesNotMatch(html,/Közös résztvevő is van/);
  assert.match(html,/data-activity-action="leave"/);assert.match(html,/data-activity-action="join"/);
  assert.doesNotMatch(html,/<script>|javascript:/);
  assert.doesNotMatch(renderActivities(trip([a,b],'past')), /data-activity-action/);
  b.participants=['a'];assert.match(renderActivities(trip([a,b])),/Közös résztvevő is van/);
});
test('optional dates and prices, safe images and invalid intervals',()=>{
  const d={name:'Beach',price:'',duration:'',url:'',imageUrls:''};
  assert.equal(validateActivity(d).price,null);
  assert.throws(()=>validateActivity({...d,start:'09:00',end:'10:00'}));
  assert.throws(()=>validateActivity({...d,date:'2027-07-17',start:'10:00',end:'09:00'}));
  assert.throws(()=>validateActivity({...d,imageUrls:'http://example.org/a.png'}));
  assert.equal(validateActivity({...d,price:'0'}).price,0);
});
