import test from 'node:test';
import assert from 'node:assert/strict';
import {minor,splitEqual,makeShares,ledger,suggestions,renderExpenses} from '../expenses.js';
test('integer minor units and currency precision',()=>{
 assert.equal(minor('12.34','EUR'),1234);assert.equal(minor('12,3','EUR'),1230);assert.equal(minor('12','HUF'),12);
 for(const val of ['-2','1e3','1.234',''])assert.throws(()=>minor(val,'EUR'));
 assert.throws(()=>minor('1.01','HUF'));
});
test('equal split distributes remainder deterministically',()=>{
 assert.deepEqual(splitEqual(100,['c','a','b']),{a:34,b:33,c:33});
 assert.throws(()=>splitEqual(2,['a','b','c']));
});
test('custom split requires exact sum and positive shares',()=>{
 assert.deepEqual(makeShares(100,[{id:'a',value:'0.60'},{id:'b',value:'0.40'}],'custom','EUR'),{a:60,b:40});
 assert.throws(()=>makeShares(100,[{id:'a',value:'0.70'}],'custom','EUR'));
 assert.throws(()=>makeShares(100,[{id:'a',value:'1'},{id:'b',value:'0'}],'custom','EUR'));
});
const members=[{id:'a',name:'A'},{id:'b',name:'B'},{id:'c',name:'C'}];
const items=[{id:'1',name:'<script>',category:'stay',amount:100,currency:'HUF',payer:'a',shares:{a:34,b:33,c:33},editable:true},{id:'2',name:'Food',category:'food',amount:300,currency:'EUR',payer:'b',shares:{b:100,c:200}}];
test('balances and settlements independent by currency',()=>{
 const data={members,items,transfers:[]};
 assert.deepEqual(ledger(data).HUF.balances,{a:66,b:-33,c:-33});
 assert.deepEqual(ledger(data).EUR.balances,{a:0,b:200,c:-200});
 assert.deepEqual(suggestions(ledger(data).HUF.balances),[{from:'b',to:'a',amount:33},{from:'c',to:'a',amount:33}]);
 data.transfers.push({from:'b',to:'a',currency:'HUF',amount:33});
 assert.deepEqual(ledger(data).HUF.balances,{a:33,b:0,c:-33});
 assert.equal(ledger(data).HUF.total,100);
 data.transfers.pop();assert.equal(ledger(data).HUF.balances.a,66);
});
test('settlement suggestions clear all balances',()=>{
 const balances={a:123,b:-77,c:-89,d:43};
 for(const t of suggestions(balances)){balances[t.from]+=t.amount;balances[t.to]-=t.amount;}
 assert.deepEqual(balances,{a:0,b:0,c:0,d:0});
});
test('closed trip is read only and unsafe text escaped',()=>{
 const trip={status:'active',expenses:{members,items,transfers:[]}};
 const html=renderExpenses(trip);
 assert.ok(html.includes('data-expense-new'));assert.ok(html.includes('data-expense-settle'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));
 const closed=renderExpenses({...trip,status:'past'});assert.ok(!closed.includes('data-expense-new'));assert.ok(!closed.includes('data-expense-settle'));assert.ok(!closed.includes('data-expense-action'));
});
