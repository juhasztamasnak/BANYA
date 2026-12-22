import test from 'node:test';
import assert from 'node:assert/strict';
import {photoDimensions,renderPhotos,MAX_EDGE,MAX_BYTES,SLIDE_MS,stepPhoto,shuffledPhotos,deletablePhotos,initPhotos} from '../photos.js';
import {BanyaCloud} from '../cloud.js';
const path='10000000-0000-0000-0000-000000000001/20000000-0000-0000-0000-000000000001/30000000-0000-0000-0000-000000000001.jpg';
test('preserves photo aspect ratio, caps long edge, never enlarges',()=>{
  assert.deepEqual(photoDimensions(6000,4000),[MAX_EDGE,1707]);
  assert.deepEqual(photoDimensions(4000,6000),[1707,MAX_EDGE]);
  assert.deepEqual(photoDimensions(900,600),[900,600]);
  assert.throws(()=>photoDimensions(0,100));
  assert.equal(MAX_BYTES,3145728);
});
test('gallery renders private paths, escapes names and respects closed trips',()=>{
  const trip={status:'active',photos:{items:[{path,author:'<script>',createdAt:'2026-01-01',canDelete:true},{path:'javascript:bad'}]}};
  const html=renderPhotos(trip);
  assert.match(html,/photo-upload/);assert.match(html,/data-photo-delete/);
  assert.match(html,/data-photo-check/);assert.match(html,/data-photo-delete-selected/);assert.match(html,/data-photo-slideshow/);
  assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/javascript:bad/);
  const closed=renderPhotos({...trip,status:'past'});
  assert.doesNotMatch(closed,/photo-upload|data-photo-delete/);
  assert.doesNotMatch(closed,/data-photo-check|data-photo-select/);
  assert.match(closed,/data-photo-slideshow/);
  assert.match(closed,/data-photo-open/);
  assert.match(renderPhotos({}),/SQL/);
});
test('viewer navigation wraps across the entire album including page boundaries',()=>{
  assert.equal(stepPhoto(23,1,50),24);
  assert.equal(stepPhoto(49,1,50),0);
  assert.equal(stepPhoto(0,-1,50),49);
  assert.equal(stepPhoto(1,1,0),-1);
});
test('shuffle visits each photo once per round and avoids immediate repetition',()=>{
  const paths=['a','b','c','d'];
  for(let i=0;i<20;i++){
    const round=shuffledPhotos(paths,'a');
    assert.deepEqual([...round].sort(),paths);
    assert.notEqual(round[0],'a');
  }
  assert.deepEqual(shuffledPhotos(['a','a'],'a'),['a']);
  assert.equal(SLIDE_MS,3000);
});
test('bulk deletion only includes eligible photos in the current active trip',()=>{
  const other=path.replace('30000000','40000000');
  const trip={status:'active',photos:{items:[{path,canDelete:true},{path:other,canDelete:false}]}};
  assert.deepEqual(deletablePhotos(trip,[path,path,other,'invalid']),[path]);
  assert.deepEqual(deletablePhotos({...trip,status:'past'},[path]),[]);
  assert.deepEqual(deletablePhotos(undefined,[path]),[]);
});
test('viewer buttons and timer advance, pause, and stop on close',async t=>{
  const element=()=>({handlers:{},dataset:{},hidden:false,textContent:'',attributes:{},
    addEventListener(name,fn){this.handlers[name]=fn;},
    setAttribute(name,value){this.attributes[name]=value;},
    removeAttribute(name){delete this.attributes[name];delete this[name];}});
  const large=element(),download=element(),play=element(),position=element(),status=element(),close=element(),left=element(),right=element();
  left.dataset.photoStep='-1';right.dataset.photoStep='1';
  const modal=Object.assign(element(),{open:false,querySelector(selector){return ({
    img:large,a:download,'[data-photo-play]':play,'[data-photo-position]':position,
    '[data-photo-view-status]':status,'[data-photo-close]':close})[selector];},
    querySelectorAll(){return [left,right];},showModal(){this.open=true;},close(){this.open=false;}});
  const doc=Object.assign(element(),{querySelector(){return modal;}});
  const originalDocument=globalThis.document,originalImage=globalThis.Image;
  globalThis.document=doc;globalThis.Image=class{async decode(){}};
  t.after(()=>{globalThis.document=originalDocument;globalThis.Image=originalImage;});
  t.mock.timers.enable({apis:['setTimeout']});
  const paths=[path,path.replace('30000000','40000000'),path.replace('30000000','50000000')];
  const trip={status:'active',photos:{items:paths.map(path=>({path,canDelete:true}))}};
  const cloud={signedIn:true,async photoDownload(){return new Blob(['image'],{type:'image/jpeg'});}};
  const gallery=initPhotos({cloud,currentTrip:()=>trip,mutating:()=>false,runMutation:async fn=>fn(),refresh:async()=>{},notify(){}});
  t.after(()=>gallery.clear());
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  const openButton={dataset:{photoOpen:paths[0]},hasAttribute:()=>false};
  await doc.handlers.click({target:{closest:()=>openButton}});await flush();
  assert.equal(modal.open,true);assert.equal(position.textContent,'1 / 3');
  right.handlers.click();await flush();assert.equal(position.textContent,'2 / 3');
  left.handlers.click();await flush();assert.equal(position.textContent,'1 / 3');
  play.handlers.click();t.mock.timers.tick(SLIDE_MS);await flush();
  assert.notEqual(position.textContent,'1 / 3');
  const paused=position.textContent;play.handlers.click();t.mock.timers.tick(SLIDE_MS*2);await flush();
  assert.equal(position.textContent,paused);
  close.handlers.click();assert.equal(modal.open,false);assert.equal(large.src,undefined);
  t.mock.timers.tick(SLIDE_MS*2);await flush();assert.equal(position.textContent,'');
});
test('Storage requests use JWT, no public URLs, no overwrite; delete checks result',async()=>{
  const calls=[];
  const cloud=new BanyaCloud({url:'https://test-project.supabase.co',publishableKey:'sb_publishable_test123'},{now:()=>1000,fetcher:async(url,request)=>{
    calls.push({url,request});
    return new Response(request.method==='GET'?new Blob(['image'],{type:'image/jpeg'}):JSON.stringify(request.method==='DELETE'?[{name:path}]:{Key:path}));
  }});
  await assert.rejects(cloud.photoDownload(path),/AUTH_REQUIRED/);
  cloud.saveSession({access_token:'token',refresh_token:'refresh',expires_at:4000});
  const blob=new Blob(['test'],{type:'image/jpeg'});
  await cloud.photoUpload(path,blob);
  await cloud.photoDownload(path);
  await cloud.photoDelete(path);
  assert.equal(calls[0].request.body,blob);assert.equal(calls[0].request.headers['x-upsert'],'false');
  assert.match(calls[1].url,/object\/authenticated\/banya-photos\//);
  assert.deepEqual(JSON.parse(calls[2].request.body),{prefixes:[path]});
  for(const call of calls){assert.equal(call.request.headers.Authorization,'Bearer token');assert.equal(call.request.cache,'no-store');}
  await assert.rejects(cloud.photoDownload('../private'),/INVALID_PHOTO/);
});
