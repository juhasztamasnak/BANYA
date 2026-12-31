export const SESSION_KEY = "banya.cloud.session.v1";
export const REMEMBER_KEY = "banya.cloud.remember.v1";
export function validConfig(config) {
  try {
    const url = new URL(config.url);
    return url.protocol === "https:" && /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)
      && !url.username && !url.password && !url.port && url.pathname === "/" && !url.search && !url.hash
      && /^sb_publishable_[A-Za-z0-9_-]+$/.test(config.publishableKey);
  } catch { return false; }
}
export function normalizeInvite(value) {
  const code = String(value).trim().toLowerCase();
  return /^[a-f0-9]{32}$/.test(code) ? code : null;
}
export class CloudError extends Error {
  constructor(message, status=0, code="") { super(message); this.status=status; this.code=code; }
}
export class BanyaCloud {
  constructor(config, {fetcher=globalThis.fetch.bind(globalThis), storage, persistentStorage, now=Date.now}={}) {
    this.config=config; this.fetcher=fetcher; this.now=now;
    try{this.storage=storage??globalThis.sessionStorage;}catch{this.storage=null;}
    try{this.persistentStorage=persistentStorage??globalThis.localStorage;}catch{this.persistentStorage=null;}
    this.base=validConfig(config)?new URL(config.url).origin:null;
    this.session=null; this.refreshing=null;this.remember=false;
    const temporary=this.readSession(this.storage,SESSION_KEY);
    const remembered=this.readSession(this.persistentStorage,REMEMBER_KEY);
    if(temporary)this.session=temporary;
    else if(remembered){this.session=remembered;this.remember=true;}
  }
  readSession(storage,key){
    try{
      const saved=JSON.parse(storage?.getItem(key));
      if(this.base&&saved?.base===this.base&&saved.key===this.config.publishableKey&&typeof saved.access_token==="string"&&typeof saved.refresh_token==="string"&&Number.isFinite(saved.expires_at))return saved;
    }catch{}
    return null;
  }
  syncRememberedSession(){
    if(!this.remember||!this.session)return;
    const latest=this.readSession(this.persistentStorage,REMEMBER_KEY);
    if(!latest||latest.email!==this.session.email){this.session=null;this.remember=false;return;}
    this.session=latest;
  }
  withRefreshLock(action){
    const locks=globalThis.navigator?.locks;
    return this.remember&&locks?locks.request('banya-auth-refresh:'+this.base,action):action();
  }
  get configured(){return Boolean(this.base);}
  get signedIn(){return Boolean(this.session);}
  saveSession(data) {
    if(!data?.access_token || !data?.refresh_token) throw new CloudError("INVALID_SESSION");
    this.session={base:this.base,key:this.config.publishableKey,access_token:data.access_token,refresh_token:data.refresh_token,
      expires_at:Number(data.expires_at)||Math.floor(this.now()/1000)+Number(data.expires_in||3600),
      email:data.user?.email||this.session?.email||""};
    if(this.remember){
      try{
        if(!this.persistentStorage)throw new Error('Storage unavailable');
        this.persistentStorage.setItem(REMEMBER_KEY,JSON.stringify(this.session));
        try{this.storage?.removeItem(SESSION_KEY);}catch{}
        return;
      }catch{this.remember=false;}
    }
    try{this.persistentStorage?.removeItem(REMEMBER_KEY);}catch{}
    try{this.storage?.setItem(SESSION_KEY,JSON.stringify(this.session));}catch{}
  }
  clearSession(){
    this.session=null;this.remember=false;
    try{this.storage?.removeItem(SESSION_KEY);}catch{}
    try{this.persistentStorage?.removeItem(REMEMBER_KEY);}catch{}
  }
  async request(path,body,token,method="POST") {
    if(!this.configured)throw new CloudError("NOT_CONFIGURED");
    const headers={apikey:this.config.publishableKey,"Content-Type":"application/json"};
    if(token)headers.Authorization="Bearer "+token;
    let response;
    try{response=await this.fetcher(this.base+path,{method,headers,body:JSON.stringify(body??{}),cache:"no-store",signal:globalThis.AbortSignal?.timeout?.(15000)});}
    catch{throw new CloudError("NETWORK");}
    if(response.status===204)return null;
    const data=await response.json().catch(()=>null);
    if(!response.ok)throw new CloudError(data?.message||data?.msg||data?.error_description||"REQUEST_FAILED",response.status,data?.error_code||data?.code||"");
    return data;
  }
  async requestReset(email,redirectTo){
    await this.request("/auth/v1/recover?redirect_to="+encodeURIComponent(redirectTo),{email});
  }
  async resetPassword(token,password){
    if(!token)throw new CloudError("AUTH_REQUIRED");
    await this.request("/auth/v1/user",{password},token,"PUT");
    try{await this.request("/auth/v1/logout?scope=local",{},token);}catch{}
  }
  async signUp(email,password,displayName,redirectTo){
    const path="/auth/v1/signup"+(redirectTo?"?redirect_to="+encodeURIComponent(redirectTo):"");
    const data=await this.request(path,{email,password,data:{display_name:displayName}});
    if(data?.access_token){this.saveSession(data);return true;}
    return false;
  }
  async signIn(email,password,remember=false){
    const data=await this.request("/auth/v1/token?grant_type=password",{email,password});
    this.remember=remember===true;this.saveSession(data);
  }
  async refresh(){
    if(!this.session)throw new CloudError("AUTH_REQUIRED");
    if(!this.refreshing){
      const previous=this.session.access_token;
      this.refreshing=this.withRefreshLock(async()=>{
        this.syncRememberedSession();
        if(!this.session)throw new CloudError("AUTH_REQUIRED");
        if(this.session.access_token!==previous&&this.session.expires_at>this.now()/1000+60)return;
        try{
          const data=await this.request("/auth/v1/token?grant_type=refresh_token",{refresh_token:this.session.refresh_token});
          this.syncRememberedSession();
          if(!this.session)throw new CloudError("AUTH_REQUIRED");
          this.saveSession(data);
        }
        catch(error){if(error.status===400||error.status===401||error.status===403)this.clearSession();throw error;}
      }).finally(()=>{this.refreshing=null;});
    }
    await this.refreshing;
  }
  async rpc(name,body={}){
    this.syncRememberedSession();
    if(!this.session)throw new CloudError("AUTH_REQUIRED");
    if(this.session.expires_at<=this.now()/1000+60)await this.refresh();
    try{return await this.request("/rest/v1/rpc/"+name,body,this.session.access_token);}
    catch(error){
      if(error.status!==401)throw error;
      await this.refresh();
      try{return await this.request("/rest/v1/rpc/"+name,body,this.session.access_token);}
      catch(retryError){if(retryError.status===401)this.clearSession();throw retryError;}
    }
  }
  async photoRequest(method,path,body){
    if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}(?:\.thumb)?\.jpg$/.test(path))throw new CloudError('INVALID_PHOTO');
    this.syncRememberedSession();
    if(!this.session)throw new CloudError('AUTH_REQUIRED');
    if(this.session.expires_at<=this.now()/1000+60)await this.refresh();
    const bucket='/storage/v1/object/',key='banya-photos/'+path;
    const endpoint=method==='GET'?bucket+'authenticated/'+key:method==='DELETE'?bucket+'banya-photos':bucket+key;
    const request=async()=>{
      const headers={apikey:this.config.publishableKey,Authorization:'Bearer '+this.session.access_token};
      if(method==='POST'){headers['Content-Type']='image/jpeg';headers['x-upsert']='false';headers['cache-control']='0';}
      if(method==='DELETE')headers['Content-Type']='application/json';
      try{return await this.fetcher(this.base+endpoint,{method,headers,body:method==='DELETE'?JSON.stringify({prefixes:[path]}):body,cache:'no-store',signal:globalThis.AbortSignal?.timeout?.(60000)});}
      catch{throw new CloudError('NETWORK');}
    };
    let response=await request();
    if(response.status===401){await this.refresh();response=await request();if(response.status===401)this.clearSession();}
    if(!response.ok)throw new CloudError('PHOTO_REQUEST_FAILED',response.status);
    if(method==='GET')return response.blob();
    const result=await response.json();
    if(method==='DELETE'&&(!Array.isArray(result)||(!path.endsWith('.thumb.jpg')&&!result.some(row=>row.name===path))))throw new CloudError('NOT_ALLOWED');
    return result;
  }
  photoUpload(path,blob){return this.photoRequest('POST',path,blob);}
  photoDownload(path){return this.photoRequest('GET',path);}
  async photoDelete(path,paired=false){
    // Leave the original available for another attempt if preview removal fails.
    if(paired)await this.photoRequest('DELETE',thumbnailPath(path));
    return this.photoRequest('DELETE',path);
  }
  async signOut(){
    try{
      this.syncRememberedSession();
      if(this.session){
        if(this.session.expires_at<=this.now()/1000+60)await this.refresh();
        await this.withRefreshLock(async()=>{
          this.syncRememberedSession();
          if(this.session)await this.request("/auth/v1/logout?scope=local",{},this.session.access_token);
          this.clearSession();
        });
      }
    }finally{this.clearSession();}
  }
}


export function tripPayload(trip) {
  return {p_id:trip.id,p_name:trip.name,p_destination:trip.destination,
    p_start:trip.startDate||null,p_end:trip.endDate||null,p_theme:trip.theme};
}
export function normalizeCloudTrips(value) {
  if(!Array.isArray(value)) throw new CloudError("INVALID_RESPONSE");
  return value.map(t=>({...t,startDate:t.startDate||"",endDate:t.endDate||"",demo:false}));
}

export function thumbnailPath(path){
  if(!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(path))throw new CloudError('INVALID_PHOTO');
  return path.slice(0,-4)+'.thumb.jpg';
}
