import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {tripTabs,tripHref,parseTripRoute,renderTripNav,renderTripTab,tripTabLabel} from '../trip-navigation.js';

test('legacy trip links, module deep links and malformed routes',()=>{
  assert.deepEqual(parseTripRoute('#trip/abc'),{id:'abc',tab:'overview'});
  for(const tab of tripTabs)assert.deepEqual(parseTripRoute(tripHref('a/b',tab.id)),{id:'a/b',tab:tab.id});
  assert.deepEqual(parseTripRoute('#trip/abc/unknown'),{id:'abc',tab:'overview'});
  assert.equal(parseTripRoute('#trip/%XX'),null);
  assert.equal(parseTripRoute('#home'),null);
});
test('all eight tabs visible and only active link marked',()=>{
  const html=renderTripNav('abc','expenses');
  assert.equal(tripTabs.length,8);
  for(const t of tripTabs)assert.ok(html.includes(t.label));
  assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
  assert.match(html,/data-trip-tab="expenses" class="active"/);
});
test('only chosen renderer executes, placeholders are explicit',()=>{
  let called=[];
  const funcs=Object.fromEntries(['overview','schedule','stays','expenses'].map(id=>[id,()=>{called.push(id);return id;}]));
  assert.equal(renderTripTab('stays',funcs),'stays');
  assert.deepEqual(called,['stays']);
  assert.match(renderTripTab('activities',funcs),/Programok/);
  assert.deepEqual(called,['stays']);
});
test('app render and currentTrip resolve nested routes and hide navigation outside trips',async()=>{
  const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
  const render=app.slice(app.indexOf('function render()'),app.indexOf('function notify('));
  const current=app.slice(app.indexOf('function currentTrip()'),app.indexOf('const resetExpenseForm='));
  const nav={dataset:{},hidden:true,innerHTML:''},crumb={textContent:''},view={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[]};
  const trip={id:'abc',name:'Balaton',theme:'coast',status:'active',role:'owner'};
  const location={hash:'#trip/abc/expenses'};
  const cloud={configured:true,signedIn:true};
  const context={resetToken:'',dashboard:()=>"",renderAccount(){},renderAuth(){},document:{querySelector:s=>s==='#trip-nav'?nav:crumb,querySelectorAll:()=>[]},view,cloud,location,trips:[trip],loaded:true,parseTripRoute,tripHref,tripTabLabel,renderTripNav,renderTripTab,renderExpenses:()=>'<section>EXPENSES</section>',renderStays:()=>'<section>STAYS</section>',renderSchedule:()=>'<section>SCHEDULE</section>',escape:String,dateLabel:()=>'',selectedStay:()=>null,memberPanel:()=>'<section>MEMBERS</section>',listTrips:()=>[],list:()=>'',filter:'active',filters:()=>''};
  context.photoGallery={clear(){},mount(){}};
  context.renderPhotos=()=>'<section>PHOTOS</section>';
  const code=render+'\n'+current+'\nrender(); currentTrip();';
  assert.equal(runInNewContext(code,context).id,'abc');
  assert.equal(nav.hidden,false);assert.equal(view.innerHTML.includes('EXPENSES'),true);assert.equal(view.innerHTML.includes('STAYS'),false);
  assert.equal(crumb.textContent,'Balaton · Költségek');
  location.hash='#trip/abc/stays';runInNewContext('render()',context);
  assert.match(view.innerHTML,/STAYS/);assert.doesNotMatch(view.innerHTML,/EXPENSES/);
  location.hash='#trip/abc';runInNewContext('render()',context);assert.match(view.innerHTML,/MEMBERS/);
  location.hash='#trip/abc/photos';runInNewContext('render()',context);assert.match(view.innerHTML,/PHOTOS/);
  location.hash='#home';runInNewContext('render()',context);assert.equal(nav.hidden,true);
});

test('mobile header scrolls normally while desktop keeps sidebar sticky',async()=>{
  const css=await readFile(new URL('../styles.css',import.meta.url),'utf8');
  assert.match(css,/\.sidebar\{position:sticky;top:0;height:100dvh/);
  assert.match(css,/@media\(max-width:640px\)\s*\{\s*\.sidebar\{position:static;overflow:visible\}/);
});
