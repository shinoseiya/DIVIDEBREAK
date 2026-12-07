import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('復帰ボタンの表示と復帰先は結果送信や再挑戦・途中終了から独立する', async () => {
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html, /id="linkResult"[\s\S]*?<\/section>\s*<button[^>]+id="linkReturn"/);
  let run=0;
  async function boot(linked, fail=false) {
    const nodes=new Map(), frames=[], requests=[], arrivals=[];
    let accept=false, warning;
    let now=performance.now();
    const canvas=new Proxy({createLinearGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]??(()=>{})});
    class Element {
      children=[]; dataset={}; hidden=true;
      classList={toggle(){}};
      focus(){} animate(){} setAttribute(){}
      append(...nodes){this.children.push(...nodes);}
      replaceChildren(...nodes){this.children=nodes;}
      add(option){this.value??=option.value;}
      addEventListener(event,fn){this[event]=fn;}
      getBoundingClientRect(){return {width:360,height:470};}
      getContext(){return canvas;}
    }
    const get=id=>{
      if(!nodes.has(id)) nodes.set(id,Object.assign(new Element(),{id}));
      return nodes.get(id);
    };
    const bbs='https://bbs-aruka-proxy.seiya-shino.workers.dev';
    const hash=linked ? '#'+new URLSearchParams({
      bbs, session_id:'a'.repeat(48),ticket:'b'.repeat(64),game_id:'1',
      game_code:'divide-break',game_version:'1.0.0',protocol_version:'1'
    }) : '';
    const url=new URL('https://shinoseiya.github.io/DIVIDEBREAK/'+hash);
    let complete;
    globalThis.location={href:url.href,origin:url.origin,assign:value=>arrivals.push(value)};
    globalThis.history={replaceState(){}};
    const storage=new Map();
    globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
    globalThis.fetch=async (url,options)=>{
      requests.push({url,body:JSON.parse(options.body)});
      if(url.endsWith('/start')) return Response.json({token:'c'.repeat(64)});
      return new Promise(resolve=>{complete=()=>resolve(fail?Response.json({}, {status:503}):
        Response.json({ok:true,criteria_met:false,reward_eligible:false}));});
    };
    globalThis.document={
      body:get('body'),getElementById:get,createElement:()=>new Element(),addEventListener(){},
      querySelector:()=>({value:'normal'}),
      querySelectorAll:s=>s==='.screen'?['title','play','result','analysis','options'].map(get):[get('resultHome')]
    };
    globalThis.window={scrollTo(){},addEventListener(){},confirm:message=>{warning=message;return accept;}};
    globalThis.requestAnimationFrame=fn=>frames.push(fn);
    globalThis.Path2D=class {};
    globalThis.Option=class {constructor(text,value){this.value=value;}};
    globalThis.devicePixelRatio=1;
    await import('../js/main.js?ui-test='+ ++run);
    const tick=(steps=1)=>{for(let i=0;i<steps;i++) frames.shift()(now+=1000/60);};
    return {get,requests,arrivals,storage,tick,returnUrl:bbs+'/',settle:async()=>{complete();await new Promise(setImmediate);},
      allow:()=>{accept=true;},warning:()=>warning};
  }

  for(const kills of [0,2,10]) {
    const ui=await boot(true,kills===2);
    const {get,tick,requests}=ui;
    assert.equal(get('linkReopen').hidden,false);
    await get('start').onclick();
    for(let i=0;i<kills;i++) {
      const seen=()=>JSON.parse(ui.storage.get('divide-break.learning')||'{}');
      for(let j=0;j<300&&!Object.values(seen()).some(x=>x.seen>x.correct);j++) tick();
      const [key]=Object.entries(seen()).find(([,row])=>row.seen>row.correct);
      const answer=Number(key.split('/')[1]);
      get('pad').children[answer-1].click();
      tick(12);
    }
    for(let j=0;j<1600&&get('result').hidden;j++) tick();
    assert.equal(get('result').hidden,false,JSON.stringify({kills,lives:get('lives').textContent,play:get('play').hidden, requests:requests.map(x=>x.url)}));
    assert.equal(get('linkReturn').hidden,false);
    assert.equal(requests[1].body.metadata.completed_units,kills);
    assert.equal(get('retry').disabled,true);
    get('linkReturn').onclick();
    assert.match(ui.warning(),/送信中/);
    assert.deepEqual(ui.arrivals,[]);
    ui.allow();
    get('linkReturn').onclick();
    assert.deepEqual(ui.arrivals,[ui.returnUrl]);
    await ui.settle();
    assert.equal(get('linkReturn').hidden,false);
    assert.equal(get('linkRetry').hidden,kills!==2);
    get('retry').onclick();
    for(let j=0;j<1600&&get('result').hidden;j++) tick();
    assert.equal(get('result').hidden,false,JSON.stringify({kills,lives:get('lives').textContent,play:get('play').hidden, requests:requests.map(x=>x.url)}));
    assert.equal(get('linkReturn').hidden,false);
    assert.equal(requests.length,2);
  }
  const quit=await boot(true);
  await quit.get('start').onclick();
  quit.get('pause').onclick();
  quit.get('quit').onclick();
  assert.equal(quit.get('linkReopen').hidden,false);
  quit.get('linkReopen').onclick();
  assert.deepEqual(quit.arrivals,[quit.returnUrl]);
  assert.equal(quit.requests.length,1);
  const direct=await boot(false);
  assert.equal(direct.get('linkReopen').hidden,true);
  await direct.get('start').onclick();
  direct.tick(1500);
  assert.equal(direct.get('result').hidden,false);
  assert.equal(direct.get('linkReturn').hidden,true);
  assert.equal(direct.requests.length,0);
});
