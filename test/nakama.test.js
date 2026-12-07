import {test,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {NakamaSession,resultData,receiptLines,gameCode,gameVersion,mode,bbsOrigin} from '../integration/adapter.js';
import {NakamaGame} from '../integration/nakama-sdk.js';
import {Game} from '../js/game.js';
import {empty} from '../js/learning-record.js';

const defaults = Object.getOwnPropertyDescriptors(globalThis);
for (const key of ['location','history','fetch','localStorage']) {
  afterEach(()=>{
    if (defaults[key]) Object.defineProperty(globalThis,key,defaults[key]);
    else delete globalThis[key];
  });
}
const ticket='a'.repeat(64), token='b'.repeat(64), session='c'.repeat(48);
function setup(parameters={}, responses=[]) {
  const hash = parameters===null ? '' : '#'+new URLSearchParams({
    bbs:bbsOrigin, session_id:session, ticket, game_id:'42',
    game_code:gameCode, game_version:gameVersion, protocol_version:'1', ...parameters
  });
  const replaced=[], requests=[];
  globalThis.location = new URL('https://shinoseiya.github.io/DIVIDEBREAK/'+hash);
  globalThis.history = {replaceState:(_state,_title,url)=>replaced.push(url)};
  globalThis.localStorage = {setItem(){assert.fail('連携情報の永続化');}};
  globalThis.fetch = (url,options)=>{
    requests.push({url,options});
    assert.ok(responses.length,'予期しない通信');
    return Promise.resolve(responses.shift());
  };
  return {replaced,requests};
}
const json=(value,status=200)=>new Response(JSON.stringify(value),{status});
function finishGame(kills) {
  const game=new Game('normal',{get:empty,record:()=>true});
  const advance=()=>game.step(1/120);
  while(!game.target()) advance();
  const wrong=game.target().enemy.q%9+1;
  game.input(wrong);
  game.input(game.target().enemy.q);
  while(game.shot) advance();
  assert.equal(game.wrong,1);
  assert.equal(game.correct,0);
  while(game.kills<kills) {
    if(game.target()&&!game.shot) game.input(game.target().enemy.q);
    advance();
  }
  assert.equal(game.state,'playing');
  while(game.state!=='ended') advance();
  return game;
}
test('SDK原本のSHA-256と登録情報が実装に一致する',async()=>{
  const root=new URL('../integration/',import.meta.url);
  const sdk=await readFile(new URL('nakama-sdk.js',root));
  assert.equal(createHash('sha256').update(sdk).digest('hex'),'269eeab64de490bc802639a7f17fd6e1cde3bc4308e52b287ac5690e0362b358');
  const registration=await readFile(new URL('game.json',root));
  assert.ok(registration.length<=32*1024);
  const data=JSON.parse(registration);
  assert.equal(data.code,gameCode);
  assert.equal(data.game_version,gameVersion);
  assert.equal(data.sdk_version,NakamaGame.version);
  assert.equal(data.launch_url,'https://shinoseiya.github.io/DIVIDEBREAK/');
  assert.deepEqual(data.criteria,{
    min_questions:10,min_seconds:10,min_correct:10,min_completed_units:10,
    require_full_course:false,allowed_modes:[mode]
  });
});
test('通常起動は通信せず、不正なOriginや識別情報を拒否してURLから消す',async()=>{
  let trace=setup(null);
  const standalone=new NakamaSession();
  assert.equal(standalone.status,'standalone');
  assert.equal(await standalone.start(),false);
  assert.equal(standalone.finish({state:'ended'}),null);
  assert.deepEqual(trace.requests,[]);
  for(const params of [{bbs:'https://other.example'},{game_code:'other'},
    {game_version:'2.0.0'},{protocol_version:'2'},{ticket:'invalid'}]) {
    trace=setup(params);
    const invalid=new NakamaSession();
    assert.equal(invalid.status,'invalid');
    assert.deepEqual(trace.replaced,['/DIVIDEBREAK/']);
    assert.equal(invalid.returnUrl,bbsOrigin+'/');
    invalid.abandon();
    assert.equal(invalid.status,'standalone');
    assert.deepEqual(trace.requests,[]);
  }
});
test('開始成功を待ち、通信待機・一時停止を除いた結果を一度だけ送信する',async()=>{
  let resolveStart, resolveReport, now=0;
  const {requests,replaced}=setup({},[new Promise(r=>{resolveStart=r;}),new Promise(r=>{resolveReport=r;})]);
  const link=new NakamaSession(()=>now);
  const starting=link.start();
  assert.equal(link.status,'starting');
  assert.deepEqual(replaced,['/DIVIDEBREAK/']);
  assert.equal(await link.start(),false);
  link.resume();
  now=5000;
  resolveStart(json({token}));
  assert.equal(await starting,true);
  link.resume();now+=6500;
  link.pause();now+=20000;
  link.resume();now+=3999;
  const game=finishGame(10);
  const send=link.finish(game);
  assert.equal(link.status,'reporting');
  assert.equal(link.finish(game),null);
  await link.send();
  assert.equal(requests.length,2);
  const [start,complete]=requests;
  assert.equal(start.url,bbsOrigin+'/api/v1/game/start');
  assert.equal(start.options.headers.Authorization,'Bearer '+ticket);
  assert.equal(complete.url,bbsOrigin+'/api/v1/game/complete');
  assert.equal(complete.options.headers.Authorization,'Bearer '+token);
  assert.equal(complete.options.credentials,'omit');
  const body=JSON.parse(complete.options.body);
  assert.deepEqual(body,{
    completed:true,score:game.score,question_count:11,correct_count:10,incorrect_count:1,
    duration_seconds:10,difficulty:'normal',mode:'survival',
    metadata:{completed_units:10,target_units:0,course_completed:false,timeout_count:3,final_level:2,max_combo:game.bestCombo},
    game_id:42,game_version:'1.0.0',session_id:session,protocol_version:1
  });
  resolveReport(json({ok:true,test:false,criteria_met:true,reward_eligible:true,mission:{completed:2,required:3},reward:{unlocked:true,newly_unlocked:true}}));
  await send;
  assert.equal(link.status,'recorded');
  assert.deepEqual(receiptLines(link.receipt),['学習達成','達成条件クリア','報酬対象','今日のチャレンジ 2 / 3','限定スタンプを解禁しました']);
  link.abandon();
  assert.equal(await link.start(),false);
  assert.equal(link.finish(game),null);
  assert.equal(requests.length,2);
});
test('10体未満でも送信し、再送には凍結時と同じデータを使う',async()=>{
  let now=0;
  const {requests}=setup({},[json({token}),json({},503),json({ok:true,criteria_met:false,reward_eligible:false,reward:{unlocked:false}})]);
  const link=new NakamaSession(()=>now);
  await link.start();
  link.resume();
  now=12345;
  const game=finishGame(3);
  await link.finish(game);
  assert.equal(link.status,'retryable');
  now+=100000;game.score=999;
  await link.send();
  assert.equal(link.status,'recorded');
  assert.equal(requests[1].options.body,requests[2].options.body);
  assert.equal(JSON.parse(requests[2].options.body).metadata.completed_units,3);
  assert.deepEqual(receiptLines(link.receipt),['学習結果を記録しました','達成条件に届きませんでした','報酬対象外','限定スタンプ未解禁']);
  assert.deepEqual(receiptLines({test:true,reward_eligible:true}),['連携テスト成功','学習記録・報酬の付与はありません。']);
});
test('途中終了と開始・送信の期限切れでは完了報告や再送を抑止する',async()=>{
  let trace=setup({},[json({},410)]);
  let link=new NakamaSession();
  assert.equal(await link.start(),false);
  assert.equal(link.status,'startFailed');
  assert.equal(await link.start(),false);
  assert.equal(trace.requests.length,1);
  trace=setup({},[json({token})]);
  link=new NakamaSession();
  await link.start();
  assert.equal(link.finish({state:'paused'}),null);
  link.abandon();
  assert.equal(link.finish(finishGame(0)),null);
  assert.equal(trace.requests.length,1);
  trace=setup({},[json({token}),json({},410)]);
  link=new NakamaSession();
  await link.start();
  await link.finish(finishGame(0));
  assert.equal(link.status,'reportFailed');
  await link.send();
  assert.equal(trace.requests.length,2);
});
test('API上限を超えても回答数の内訳が一致し、metadataが上限に収まる',()=>{
  const data=resultData({correct:9999,wrong:40000,kills:9999,score:999999999,
    mode:'hard',lives:0,level:1250,bestCombo:9000},12345678);
  assert.equal(data.score,100000000);
  assert.equal(data.duration_seconds,10000);
  assert.equal(data.question_count,10000);
  assert.equal(data.question_count,data.correct_count+data.incorrect_count);
  assert.ok(Buffer.byteLength(JSON.stringify(data.metadata))<=2048);
});
