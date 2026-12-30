import test from 'node:test';
import assert from 'node:assert/strict';
import {thumbnailPath,BanyaCloud} from '../cloud.js';
import {pendingPreviews,uploadPhoto,renderPhotos,photoDimensions} from '../photos.js';

const prefix='10000000-0000-0000-0000-000000000001/20000000-0000-0000-0000-000000000001';
const path=prefix+'/30000000-0000-0000-0000-000000000001.jpg';
const thumb=path.replace('.jpg','.thumb.jpg');
test('private preview path and size',()=>{
  assert.equal(thumbnailPath(path),thumb);
  assert.throws(()=>thumbnailPath(thumb));
  assert.throws(()=>thumbnailPath('../'+path));
  assert.deepEqual(photoDimensions(2560,1920,480),[480,360]);
  assert.deepEqual(photoDimensions(180,420,480),[180,420]);
});
test('backfill only proposes own missing previews in active upgraded albums',()=>{
  const photos={uploadPrefix:prefix,thumbnails:true,items:[
    {path},{path:path.replace('20000000','40000000')},{path:path.replace('30000000','50000000'),hasThumbnail:true}]};
  const trip={photos,status:'active'};
  assert.deepEqual(pendingPreviews(trip),[{path}]);
  assert.match(renderPhotos(trip),/data-photo-repair/);
  assert.equal(renderPhotos(trip).match(/data-thumbnail="yes"/g).length,1);
  assert.deepEqual(pendingPreviews({...trip,status:'past'}),[]);
  assert.deepEqual(pendingPreviews({...trip,photos:{...photos,thumbnails:false}}),[]);
});
test('original succeeds even if preview creation fails, original failure stops preview',async()=>{
  const sent=[];
  const cloud={photoUpload:async(p,b)=>sent.push([p,b])};
  assert.equal(await uploadPhoto(cloud,path,1,true,async()=>2),true);
  assert.deepEqual(sent,[[path,1],[thumb,2]]);
  assert.equal(await uploadPhoto(cloud,path,1,true,async()=>{throw Error();}),false);
  assert.equal(sent.length,3);
  assert.equal(await uploadPhoto(cloud,path,1,false),true);
  assert.equal(sent.length,4);
  await assert.rejects(uploadPhoto({photoUpload:async()=>{throw Error('offline');}},path,1,true),/offline/);
});
test('paired deletion removes thumbnail first and protects original on transport failure',async()=>{
  const sent=[];
  const cloud=new BanyaCloud({url:'https://test-project.supabase.co',publishableKey:'sb_publishable_test123'},{now:()=>1000,fetcher:async(url,request)=>{
    const [name]=JSON.parse(request.body).prefixes;
    sent.push(name);
    return new Response(JSON.stringify([{name}]));
  }});
  cloud.saveSession({access_token:'token',refresh_token:'refresh',expires_at:4000});
  await cloud.photoDelete(path,true);
  assert.deepEqual(sent,[thumb,path]);
  cloud.fetcher=async()=>{sent.push('error');throw Error();};
  await assert.rejects(cloud.photoDelete(path,true));
  assert.equal(sent.length,3);
});
