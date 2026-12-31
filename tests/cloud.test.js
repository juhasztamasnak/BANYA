import test from 'node:test';
import assert from 'node:assert/strict';
import { BanyaCloud, SESSION_KEY, REMEMBER_KEY, validConfig, normalizeInvite, tripPayload, normalizeCloudTrips } from '../cloud.js';
import { createTrip, normalizeTrip, dateLabel } from '../model.js';

const config={url:'https://test-project.supabase.co',publishableKey:'sb_publishable_test123'};
const makeStorage=()=>{const entries=new Map();return {getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};};
const response=(data,status=200)=>({status,ok:status<400,json:async()=>data});
const session=(access='access',refresh='refresh',expires_at=4000)=>({access_token:access,refresh_token:refresh,expires_at,user:{email:'test@example.com'}});

test('only valid HTTPS project URLs and publishable keys pass',()=>{
  assert.equal(validConfig(config),true);
  for(const url of ['http://test-project.supabase.co','https://test-project.supabase.co.evil.example','https://test-project.supabase.co/path','https://user@test-project.supabase.co','https://test-project.supabase.co?q=1'])
    assert.equal(validConfig({...config,url}),false);
  assert.equal(validConfig({...config,publishableKey:'sb_secret_x'}),false);
});
test('invite normalization and rejection',()=>{
  const code='a'.repeat(32);assert.equal(normalizeInvite(' '+code.toUpperCase()+' '),code);
  for(const bad of ['a','g'.repeat(32),'a'.repeat(33),null])assert.equal(normalizeInvite(bad),null);
});
test('registration sends display name and waits for email confirmation',async()=>{
  let call;
  const cloud=new BanyaCloud(config,{storage:makeStorage(),fetcher:async(url,request)=>{call={url,request};return response({user:{id:'u'}});}});
  assert.equal(await cloud.signUp('a@example.com','password','Tomi','http://127.0.0.1:8780/'),false);
  assert.equal(cloud.signedIn,false);
  assert.equal(JSON.parse(call.request.body).data.display_name,'Tomi');
  assert.match(call.url,/redirect_to=/);
  assert.equal(call.request.headers.Authorization,undefined);
});
test('login, authenticated RPC and session persistence',async()=>{
  const calls=[],storage=makeStorage();
  const cloud=new BanyaCloud(config,{storage,now:()=>1000,fetcher:async(url,request)=>{calls.push({url,request});return response(url.includes('/token?')?session():[]);}});
  await cloud.signIn('a@example.com','password');assert.equal(cloud.signedIn,true);
  assert.deepEqual(await cloud.rpc('banya_list_trips'),[]);
  assert.equal(calls[1].request.headers.Authorization,'Bearer access');
  assert.equal(calls[1].request.headers.apikey,config.publishableKey);
  const restored=new BanyaCloud(config,{storage,fetcher:async()=>response([])});
  assert.equal(restored.signedIn,true);
  assert.equal(new BanyaCloud({...config,url:'https://another.supabase.co'},{storage,fetcher:async()=>response([])}).signedIn,false);
});
test('expired session refreshes before calling RPC',async()=>{
  let calls=[];
  const cloud=new BanyaCloud(config,{storage:makeStorage(),now:()=>100000,fetcher:async(url,request)=>{calls.push({url,request});return response(url.includes('refresh_token')?session('new','newr',4000):[]);}});
  cloud.saveSession(session('old','oldr',120));
  await cloud.rpc('banya_list_trips');
  assert.match(calls[0].url,/refresh_token/);
  assert.equal(calls[1].request.headers.Authorization,'Bearer new');
});
test('expired refresh token clears session',async()=>{
  const storage=makeStorage();
  const cloud=new BanyaCloud(config,{storage,now:()=>100000,fetcher:async()=>response({message:'invalid refresh token'},400)});
  cloud.saveSession(session('old','oldr',120));
  await assert.rejects(cloud.rpc('banya_list_trips'));
  assert.equal(cloud.signedIn,false);
  assert.equal(storage.getItem(SESSION_KEY),null);
});
test('no unauthenticated RPC or logout residual session',async()=>{
  const storage=makeStorage();let calls=0;
  const cloud=new BanyaCloud(config,{storage,now:()=>1000,fetcher:async()=>{calls++;return response(null,204);}});
  await assert.rejects(cloud.rpc('banya_list_trips'),/AUTH_REQUIRED/);assert.equal(calls,0);
  cloud.saveSession(session());await cloud.signOut();
  assert.equal(cloud.signedIn,false);assert.equal(storage.getItem(SESSION_KEY),null);assert.equal(calls,1);
});
test('payload translates empty dates to null and cloud results preserve members',()=>{
  assert.deepEqual(tripPayload({id:'i',name:'Trip',destination:'',startDate:'',endDate:'',theme:'coast'}),{p_id:'i',p_name:'Trip',p_destination:'',p_start:null,p_end:null,p_theme:'coast'});
  assert.deepEqual(normalizeCloudTrips([{startDate:null,endDate:null,members:[{name:'Tomi'}]}]),[{startDate:'',endDate:'',members:[{name:'Tomi'}],demo:false}]);
  assert.throws(()=>normalizeCloudTrips(null),/INVALID_RESPONSE/);
});
test('create form without date inputs sends null dates; dates can be added later',()=>{
  const trip=createTrip({name:'Közös nyaralás',destination:''},'trip-id');
  assert.equal(tripPayload(trip).p_start,null);
  assert.equal(tripPayload(trip).p_end,null);
  assert.equal(dateLabel(trip),'Időpont egyeztetés alatt');
  const edited={...trip,...normalizeTrip({name:trip.name,startDate:'2027-07-01',endDate:'2027-07-05'})};
  assert.equal(tripPayload(edited).p_start,'2027-07-01');
  assert.equal(tripPayload(edited).p_end,'2027-07-05');
});
test('a 401 RPC refreshes once and refuses an invalid retried session',async()=>{
  let calls=0;
  const cloud=new BanyaCloud(config,{storage:makeStorage(),now:()=>1000,fetcher:async(url)=>{calls++;return url.includes('refresh_token')?response(session('new')):response({message:'unauthorized'},401);}});
  cloud.saveSession(session());await assert.rejects(cloud.rpc('banya_list_trips'));
  assert.equal(calls,3);assert.equal(cloud.signedIn,false);
});

test('remember me is opt-in and restores across new browser tabs without storing password',async()=>{
  const temporary=makeStorage(),persistent=makeStorage(),fetcher=async()=>response(session());
  const cloud=new BanyaCloud(config,{storage:temporary,persistentStorage:persistent,fetcher,now:()=>1000});
  await cloud.signIn('a@example.com','secret-password',true);
  assert.equal(temporary.getItem(SESSION_KEY),null);
  assert.ok(persistent.getItem(REMEMBER_KEY));
  assert.ok(!persistent.getItem(REMEMBER_KEY).includes('secret-password'));
  const restored=new BanyaCloud(config,{storage:makeStorage(),persistentStorage:persistent,fetcher,now:()=>1000});
  assert.equal(restored.signedIn,true);assert.equal(restored.remember,true);
  await cloud.signIn('a@example.com','secret-password',false);
  assert.equal(persistent.getItem(REMEMBER_KEY),null);
  assert.ok(temporary.getItem(SESSION_KEY));
  restored.syncRememberedSession();assert.equal(restored.signedIn,false);
  assert.equal(new BanyaCloud(config,{storage:makeStorage(),persistentStorage:persistent,fetcher}).signedIn,false);
});
test('remembered session renews tokens and clears on logout even if server is unreachable',async()=>{
  const temporary=makeStorage(),persistent=makeStorage();
  const cloud=new BanyaCloud(config,{storage:temporary,persistentStorage:persistent,now:()=>100000,fetcher:async(url)=>{
    if(url.includes('grant_type=password'))return response(session('old','oldr',120));
    if(url.includes('grant_type=refresh_token'))return response(session('new','newr',4000));
    if(url.includes('/logout'))throw new Error('offline');
    return response([]);
  }});
  await cloud.signIn('a@example.com','password',true);
  await cloud.rpc('list');
  assert.equal(JSON.parse(persistent.getItem(REMEMBER_KEY)).access_token,'new');
  assert.equal(temporary.getItem(SESSION_KEY),null);
  await assert.rejects(cloud.signOut(),/NETWORK/);
  assert.equal(persistent.getItem(REMEMBER_KEY),null);
  assert.equal(temporary.getItem(SESSION_KEY),null);
  assert.equal(cloud.signedIn,false);
});
test('remembered session is not restored for a different Supabase project',async()=>{
  const persistent=makeStorage(),fetcher=async()=>response(session());
  const cloud=new BanyaCloud(config,{storage:makeStorage(),persistentStorage:persistent,fetcher});
  await cloud.signIn('a@example.com','password',true);
  assert.equal(new BanyaCloud({...config,url:'https://other.supabase.co'},{storage:makeStorage(),persistentStorage:persistent,fetcher}).signedIn,false);
});
test('blocked local storage falls back to temporary session',async()=>{
  const temporary=makeStorage(),blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}};
  const cloud=new BanyaCloud(config,{storage:temporary,persistentStorage:blocked,fetcher:async()=>response(session())});
  await cloud.signIn('a@example.com','password',true);
  assert.equal(cloud.signedIn,true);assert.equal(cloud.remember,false);
  assert.ok(temporary.getItem(SESSION_KEY));
});

test('password reset uses an isolated recovery token without saving a login',async()=>{
  const calls=[];
  const cloud=new BanyaCloud(config,{storage:makeStorage(),persistentStorage:makeStorage(),
    fetcher:async(url,options)=>{calls.push({url,...options});return response({});}});
  const target='https://example.test/BANYA/';
  await cloud.requestReset('a@example.test',target);
  assert.equal(calls[0].url,config.url+'/auth/v1/recover?redirect_to='+encodeURIComponent(target));
  assert.equal(calls[0].method,'POST');
  assert.equal(calls[0].headers.Authorization,undefined);
  await assert.rejects(cloud.resetPassword('', 'example-only'));
  await cloud.resetPassword('temporary','example-only');
  assert.equal(calls[1].method,'PUT');
  assert.equal(calls[1].url,config.url+'/auth/v1/user');
  assert.equal(calls[1].headers.Authorization,'Bearer temporary');
  assert.deepEqual(JSON.parse(calls[1].body),{password:'example-only'});
  assert.equal(cloud.signedIn,false);
});
