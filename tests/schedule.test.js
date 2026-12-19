import test from 'node:test';
import assert from 'node:assert/strict';
import { dayCount, voteCounts, leadingProposals, durationResults, renderSchedule } from '../schedule.js';
test('inclusive calendar dates are independent of time zones',()=>{
  assert.equal(dayCount('2027-03-27','2027-03-29'),3);
  assert.equal(dayCount('2027-06-01','2027-06-01'),1);
});
test('votes include missing and ties, without highlighting unvoted proposals',()=>{
  const proposal=(id,...values)=>({id,votes:values.map(vote=>({vote}))});
  assert.deepEqual(voteCounts(proposal('a','yes','maybe','no',null).votes),{yes:1,maybe:1,no:1,missing:1});
  assert.deepEqual(leadingProposals([proposal('a',null),proposal('b','no')]),[]);
  assert.deepEqual(leadingProposals([proposal('a','yes','maybe'),proposal('b','yes','maybe'),proposal('c','yes','no')]),['a','b']);
});
test('duration counts ignore absent or invalid votes',()=>{
  assert.deepEqual(durationResults([5,3,null,5,0,61].map(days=>({days}))),[[5,2],[3,1]]);
});
test('member can finalize; finalized and past trips cannot vote; names are escaped',()=>{
  const trip={role:'member',status:'active',startDate:'2027-06-01',endDate:'2027-06-03',
    schedule:{proposals:[{id:'p',startDate:'2027-06-01',endDate:'2027-06-03',votes:[{name:'<script>',vote:'yes',self:true}]}],
      durations:[{name:'<script>',days:3,self:true}],attendance:[{name:'<script>',self:true,answer:null}],final:null}};
  const open=renderSchedule(trip);
  assert.ok(open.includes('data-schedule-action="finalize"'));
  assert.ok(open.includes('&lt;script&gt;'));
  assert.ok(!open.includes('<script>'));
  assert.ok(!renderSchedule({...trip,status:'past'}).includes('data-schedule-action="vote"'));
  trip.schedule.final={proposalId:'p',token:'f'};
  const closed=renderSchedule(trip);
  assert.ok(closed.includes('data-schedule-action="attendance"'));
  assert.ok(!closed.includes('data-schedule-action="finalize"'));
  assert.ok(!closed.includes('data-schedule-action="reopen"'));
  assert.ok(renderSchedule({...trip,role:'owner'}).includes('data-schedule-action="reopen"'));
});
