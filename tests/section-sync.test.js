import test from 'node:test';
import assert from 'node:assert/strict';
import {tripReader,tripWatcher,relevant} from '../trip-sync.js';
const id='10000000-0000-0000-0000-000000000099';

test('requests just the summary or the active module',async()=>{
  const calls=[];
  const read=tripReader({rpc:async(...args)=>{calls.push(args);return [];}});
  await read(null);
  await read({id,tab:'meals'});
  await read({id:'invalid',tab:'meals'});
  assert.deepEqual(calls,[['banya_view_v13',{p_id:null,p_tab:'list'}],['banya_view_v13',{p_id:id,p_tab:'meals'}]]);
});
test('remembers the compatible RPC and never downgrades on permission errors',async()=>{
  const calls=[];
  const read=tripReader({rpc:async name=>{
    calls.push(name);
    if(name==='banya_view_v13')throw {code:'PGRST202'};
    return [];
  }});
  await read(null);await read(null);
  assert.deepEqual(calls,['banya_view_v13','banya_list_trips_v10','banya_list_trips_v10']);
  const denied=tripReader({rpc:async name=>{assert.equal(name,'banya_view_v13');throw Error('denied');}});
  await assert.rejects(denied(null),/denied/);
});
test('includes dependencies and ignores unrelated changes',()=>{
  for(const [tab,section] of [['stays','schedule'],['shopping','meals'],['overview','stays'],['expenses','all']]){
    assert.ok(relevant({id,tab},{trip_id:id,section}));
    assert.ok(!relevant({id,tab},{trip_id:'other',section}));
    assert.ok(!relevant({id,tab},{trip_id:id,section:'activities'}));
  }
});
test('lost subscriptions fall back to polling, stale sockets cannot invalidate',t=>{
  let socket,count=0;
  class Socket{
    constructor(url){socket=this;this.url=url;}
    send(data){this.message=JSON.parse(data);}
    close(){this.closed=true;}
  }
  const cloud={signedIn:true,session:{access_token:'private'},base:'https://test.supabase.co',config:{publishableKey:'public'}};
  const w=tripWatcher(cloud,()=>count++,Socket);
  t.after(()=>w.stop());
  w.watch({id,tab:'shopping'});
  const old=socket;
  old.onopen();
  assert.ok(!old.url.includes('private'));
  assert.equal(old.message.payload.config.postgres_changes[0].filter,'trip_id=eq.'+id);
  const emit=(event,payload)=>old.onmessage({data:JSON.stringify({event,topic:old.message.topic,payload,ref:'1'})});
  emit('phx_reply',{status:'ok',response:{postgres_changes:[{}]}});
  assert.ok(w.ready);
  const change=section=>emit('postgres_changes',{data:{record:{trip_id:id,section}}});
  change('expenses');change('meals');
  assert.equal(count,2);
  old.onclose();
  assert.ok(!w.ready);
  w.watch({id,tab:'stays'});
  change('all');
  assert.equal(count,2);
  w.watch(null);
  assert.ok(socket.closed);
});
