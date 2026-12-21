import test from 'node:test';
import assert from 'node:assert/strict';
import {shoppingGroups,validateShopping,renderShopping} from '../shopping.js';
const item=(extra={})=>({id:'i',source:'manual',name:'Kenyér',quantity:2,unit:'db',category:'food',checked:false,...extra});
const trip=(items,status='active')=>({status,shopping:{items,members:[{id:'a',name:'Anna',self:true}]}});
test('validates manual shopping quantities, names, categories and units',()=>{
  const data={name:' Kenyér ',quantity:'2.125',unit:'db',category:'food',note:' friss '};
  assert.deepEqual(validateShopping(data),{name:'Kenyér',quantity:2.125,unit:'db',category:'food',note:'friss'});
  for(const quantity of [0,-1,'abc',0.0001,2.1234,1000001,Infinity])assert.throws(()=>validateShopping({...data,quantity}));
  assert.throws(()=>validateShopping({...data,name:' '}));
  assert.throws(()=>validateShopping({...data,category:'bad'}));
  assert.throws(()=>validateShopping({...data,unit:'bad'}));
});
test('groups pending versus purchased without mutating input',()=>{
  const a=item({name:'Alma'}),b=item({name:'Banán'}),c=item({checked:true});
  const input=[b,c,a];
  assert.deepEqual(shoppingGroups(input),{pending:[a,b],done:[c]});
  assert.deepEqual(input,[b,c,a]);
});
test('meal items show source, manual rows editable, completed details open when requested',()=>{
  const a=item({id:'m',source:'meal',name:'<script>',sources:['<img>'],assignee:'a'}),b=item({note:'<b>',checked:true});
  const html=renderShopping(trip([a,b]),true);
  assert.match(html,/1 \/ 2 beszerezve/);
  assert.match(html,/&lt;script&gt;/);
  assert.match(html,/&lt;img&gt;/);
  assert.match(html,/&lt;b&gt;/);
  assert.doesNotMatch(html,/<script>|<img>/);
  assert.equal((html.match(/data-shopping-action="edit"/g)||[]).length,1);
  assert.match(html,/data-shopping-done open/);
  assert.match(html,/Anna \(te\)/);
});
test('closed trip is read-only and old schema shows actionable message',()=>{
  const html=renderShopping(trip([item()],'past'));
  assert.doesNotMatch(html,/data-shopping-action|data-shopping-assign/);
  assert.match(renderShopping({}),/sprint9.sql/);
});
