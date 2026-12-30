from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from shutil import which
from pathlib import Path
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=which('google-chrome') or which('chromium'),headless=True)
 page=browser.new_page(viewport={'width':390,'height':844})
 page.on('pageerror',lambda e: print(e))
 page.goto('http://127.0.0.1:%s/photos.js'%server.server_port)
 page.set_content(Path("index.html").read_text().split('<dialog id="photo-dialog"')[1].split('</dialog>')[0].join(['<dialog id="photo-dialog"','</dialog><main></main>']))
 result=page.evaluate("""async()=>{
 const api=await import('/photos.js'),c=document.createElement('canvas');
 c.width=3200;c.height=2000;
 const ctx=c.getContext('2d'),im=ctx.createImageData(c.width,c.height);
 let seed=5;
 for(let i=0;i<im.data.length;i+=4){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  im.data[i]=(seed&255)>>1;im.data[i+1]=(seed>>>8)&127;im.data[i+2]=(seed>>>16)&127;im.data[i+3]=255;
 }
 ctx.putImageData(im,0,0);
 const file=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));
 const photo=await api.optimizePhoto(file),thumb=await api.makeThumbnail(photo);
 const root=crypto.randomUUID()+'/'+crypto.randomUUID()+'/',paths=Array.from({length:3},()=>root+crypto.randomUUID()+'.jpg');
 const trip={id:'a',status:'active',photos:{thumbnails:true,uploadPrefix:root.slice(0,-1),items:paths.map((path,i)=>({path,hasThumbnail:i!==2,createdAt:new Date()}))}};
 const calls=[];
 const cloud={signedIn:true,async photoDownload(path){calls.push(path);if(path===paths[1].slice(0,-4)+'.thumb.jpg')throw Object.assign(Error(),{status:404});return path.endsWith('.thumb.jpg')?thumb:photo;}};
 document.querySelector('main').innerHTML=api.renderPhotos(trip);
 const gallery=api.initPhotos({cloud,currentTrip:()=>trip,mutating:()=>false});
 gallery.mount();
 const wait=async cond=>{for(let i=0;i<100;i++){if(cond())return;await new Promise(r=>setTimeout(r,25));}throw Error('timeout '+JSON.stringify(calls))};
 const grid=[...document.querySelectorAll('main img')];
 await wait(()=>grid.every(img=>img.naturalWidth));
 const widths=grid.map(img=>img.naturalWidth);
 if(String(widths)!=='480,2560,2560'||calls.includes(paths[0]))throw Error('grid '+widths);
 document.querySelector('[data-photo-open]').click();
 const big=document.querySelector('dialog img'),link=document.querySelector('dialog a');
 await wait(()=>big.naturalWidth===2560&&link.hasAttribute('href'));
 if((await (await fetch(link.href)).blob()).size!==photo.size)throw Error('download');
 document.querySelector('[data-photo-step="1"]').click();
 await wait(()=>link.download.includes(paths[1].split('/').pop()));
 gallery.clear();
 return {grid:widths,full:photo.size,preview:thumb.size,reduction:1-thumb.size/photo.size,closed:!document.querySelector('dialog').open};
}""")
 print(result)
 assert result["closed"] and result["reduction"]>0.8, result
 # Run the real UI with a fake session and transport. No Supabase traffic.
 page=browser.new_page(service_workers='block',viewport={'width':390,'height':844})
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.route("https://**/*",lambda route: route.abort())
 page.goto('http://127.0.0.1:%s/cloud.js'%server.server_port)
 page.evaluate("""async()=>{
 const {CLOUD_CONFIG:c}=await import('/cloud-config.js');
 sessionStorage.setItem('banya.cloud.session.v1',JSON.stringify({base:c.url,key:c.publishableKey,
 access_token:'dummy',refresh_token:'dummy',email:'test@example.com',expires_at:Date.now()/1000+3600}));
 }""")
 page.add_init_script("""(() => {
 window.WebSocket=undefined;
 window.calls=[];
 const trip={id:'10000000-0000-0000-0000-000000000099',name:'Test',status:'active',role:'owner',theme:'coast'};
 window.fetch=async (url,options)=>{
   if(url.endsWith('/banya_home_v14')){calls.push('home');return new Response(JSON.stringify([{...trip,home:{me:'Tomi',stays:true}}]));}
   if(!url.endsWith('/banya_view_v13'))throw Error('unexpected RPC');
   const {p_tab:tab}=JSON.parse(options.body);
   calls.push(tab);
   if(tab==='expenses')await new Promise(resolve=>window.finish=resolve);
   return new Response(JSON.stringify([{...trip,members:[],expenses:{members:[],items:[],transfers:[]}}]),{status:200});
 };
 })();""")
 page.goto('http://127.0.0.1:%s/'%server.server_port)
 page.locator('.lake').wait_for(timeout=5000)
 assert page.locator('.todo').count()==1
 for width in [360,1280]:
  page.set_viewport_size(dict(width=width,height=820))
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 page.locator('.lake').click(timeout=5000)
 page.locator('[data-trip-content="overview"]').wait_for(timeout=5000)
 page.locator('[data-trip-tab="expenses"]').click(timeout=5000)
 page.wait_for_function('!!window.finish',timeout=5000)
 page.evaluate("location.hash='trips'")
 page.locator('.trip-card').first.wait_for(timeout=5000)
 page.evaluate('window.finish()')
 page.wait_for_timeout(150)
 assert page.locator('.trip-card').count()>0 and not errors,errors
 assert page.evaluate('calls')==['home','overview','expenses','list']
 browser.close()
server.shutdown()
