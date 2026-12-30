const modern='banya_view_v13';
const methods=[modern,...[10,9,8,7,6,5,4].map(v=>'banya_list_trips_v'+v),'banya_list_trips'];
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function tripReader(cloud){
  let method;
  return async route=>{
    if(route&&!uuid.test(route.id))return {data:[],scoped:false};
    for(const name of methods.slice(Math.max(0,methods.indexOf(method)))){
      try{
        const scoped=name===modern;
        const data=await cloud.rpc(name,scoped?{p_id:route?.id??null,p_tab:route?.tab??'list'}:{});
        method=name;
        return {data,scoped};
      }catch(error){
        if(error.code!=='PGRST202'||name===methods.at(-1))throw error;
      }
    }
  };
}

export function relevant({id,tab},record){
  if(record?.trip_id!==id)return false;
  const section=record.section;
  return section==='all'||section===tab||
    (tab==='overview'&&section==='stays')||
    (tab==='stays'&&section==='schedule')||
    (tab==='shopping'&&section==='meals');
}

// Realtime is advisory. Only the authenticated RPC supplies display data.
export function tripWatcher(cloud,invalidate,Socket=globalThis.WebSocket){
  let ws,heartbeat,deadline,key,token,ready=false;
  function stop(){
    clearInterval(heartbeat);
    clearTimeout(deadline);
    const old=ws;
    ws=null;key=null;token=null;ready=false;
    old?.close();
  }
  function watch(route){
    if(!Socket||!route||route.tab==='photos'||!cloud.signedIn)return stop();
    const next=route.id+'/'+route.tab;
    if(ws&&key===next&&token===cloud.session.access_token)return;
    stop();
    key=next;token=cloud.session.access_token;
    const topic='realtime:banya-'+route.id;
    let socket;
    try{
      socket=ws=new Socket(cloud.base.replace(/^https:/,'wss:')+
        '/realtime/v1/websocket?vsn=1.0.0&apikey='+encodeURIComponent(cloud.config.publishableKey));
    }catch{return stop();}
    let ref=1;
    const fail=()=>{if(ws===socket)stop();};
    deadline=setTimeout(fail,10000);
    socket.onerror=socket.onclose=fail;
    socket.onopen=()=>{
      if(socket!==ws)return;
      socket.send(JSON.stringify({topic,event:'phx_join',ref:'1',join_ref:'1',payload:{
        access_token:token,config:{broadcast:{ack:false,self:false},presence:{enabled:false},
          postgres_changes:[{event:'*',schema:'public',table:'banya_section_changes',filter:'trip_id=eq.'+route.id}]}
      }}));
    };
    socket.onmessage=({data})=>{
      if(socket!==ws)return;
      let m;
      try{m=JSON.parse(data);}catch{return;}
      if(m?.event==='phx_reply'&&m.topic==='phoenix'&&m.ref===String(ref)){
        clearTimeout(deadline);return;
      }
      if(m?.topic!==topic)return;
      if(m.event==='phx_error'||m.event==='phx_close'||m.payload?.status==='error')return stop();
      if(m.event==='phx_reply'&&m.ref==='1'&&!ready){
        if(m.payload?.status!=='ok'||!m.payload.response?.postgres_changes?.length)return stop();
        clearTimeout(deadline);ready=true;
        heartbeat=setInterval(()=>{
          socket.send(JSON.stringify({topic:'phoenix',event:'heartbeat',ref:String(++ref),payload:{}}));
          deadline=setTimeout(fail,10000);
        },25000);
        invalidate(); // Cover changes between the initial read and subscription.
      }
      if(m.event==='postgres_changes'&&relevant(route,m.payload?.data?.record))invalidate();
    };
  }
  return {watch,stop,get ready(){return ready;}};
}
