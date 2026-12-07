import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const root=new URL('../',import.meta.url);
const scope='https://shinoseiya.github.io/DIVIDEBREAK/';
test('マニフェストの起動設定とPNGアイコンの寸法',async()=>{
  const manifest=JSON.parse(await readFile(new URL('manifest.webmanifest',root),'utf8'));
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.start_url,'./');
  assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512']);
  for(const icon of manifest.icons) {
    const buffer=await readFile(new URL(icon.src,root));
    assert.equal(buffer.toString('ascii',1,4),'PNG');
    assert.equal(buffer.readUInt32BE(16)+'x'+buffer.readUInt32BE(20),icon.sizes);
  }
});
test('Service Workerのキャッシュ更新、オフライン配信とフォールバック',async()=>{
  const handlers=new Map(),entries=new Map(),deleted=[];
  const cache={
    async addAll(requests) {
      for(const request of requests) {
        assert.equal(request.cache,'reload');
        const path=request.url.slice(scope.length);
        await access(new URL(path===''?'index.html':path.split('?')[0],root));
        entries.set(request.url,new Response(path));
      }
    },
    async match(req) {return entries.get(new URL(typeof req==='string'?req:req.url,scope).href)?.clone();}
  };
  let claimed=false;
  runInNewContext(await readFile(new URL('service-worker.js',root),'utf8'),{
    self:{addEventListener:(event,fn)=>handlers.set(event,fn),registration:{scope},
      skipWaiting:async()=>{},clients:{claim:async()=>{claimed=true;}}},
    caches:{open:async()=>cache,keys:async()=>['divide-break-old','another-app','divide-break-v6'],
      delete:async key=>deleted.push(key)},
    fetch:async()=>{throw Error('offline');},Response,Request,URL
  });
  const run=async name=>{
    let pending;handlers.get(name)({waitUntil(promise){pending=promise;}});await pending;
  };
  await run('install');
  assert.equal(entries.size,16);
  assert.ok(entries.has(scope+'js/main.js?v=6'));
  assert.ok(entries.has(scope+'integration/adapter.js?v=6'));
  await run('activate');
  assert.deepEqual(deleted,['divide-break-old']);assert.equal(claimed,true);
  const navigate=async path=>{
    let pending;
    handlers.get('fetch')({request:{method:'GET',mode:'navigate',url:new URL(path,scope).href},
      respondWith(promise){pending=promise;}});
    return (await pending).text();
  };
  assert.equal(await navigate('./'),'');
  assert.equal(await navigate('./missing'),'index.html');
});
