import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game} from '../js/game.js';
import {Questions} from '../js/question-generator.js';
import {Learning,empty} from '../js/learning-record.js';
import {rules,modes} from '../js/config.js';
function fixture(mode='normal', ready=true) {
  const events=[];
  let seed=162433;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
  const game=new Game(mode,{get:empty,record:()=>true},(event,data)=>events.push([event,data]),random);
  if(ready) enter(game);
  return {game,events,random};
}
function advance(game,seconds) {
  for(let i=0;i<Math.round(seconds*120);i++) game.step(1/120);
}
function enter(game) {
  for(let i=0;i<120&&!game.target();i++) game.step(1/120);
  assert.ok(game.target());
}
test('空の画面から敵が上端に入り、攻撃対象になった後は通常速度で落下する',()=>{
  for(const mode of Object.keys(modes)) {
    const {game}=fixture(mode,false);
    const first=game.groups[0];
    assert.ok(first.top+first.height<0);
    assert.equal(game.target(),null);
    assert.equal(game.input(1),false);
    enter(game);
    assert.ok(game.target().y>=33&&game.target().y<=34);
    const y=game.target().y;
    advance(game,1);
    assert.ok(Math.abs(game.target().y-y-modes[mode].speed)<1e-9);
    assert.equal(game.lives,3);
  }
});
test('全72問、重複のない各場、連続する帯の境界',()=>{
  for(const [mode,config] of Object.entries(modes)) {
    const {random,game}=fixture(mode);
    const generator=new Questions(mode,{get:empty},random);
    const pairs=new Set();
    let previous=0;
    for(let i=0;i<2000;i++) {
      const group=generator.next(),d=group[0].d;
      assert.notEqual(d,previous);previous=d;
      assert.ok(group.length>=2&&group.length<=config.max);
      assert.equal(new Set(group.map(e=>e.q)).size,group.length);
      for(const e of group) {
        assert.ok(e.q>=1&&e.q<=9);
        assert.equal(e.value,d*e.q);assert.equal(e.d,d);
        pairs.add(d+'/'+e.q);
      }
    }
    assert.equal(pairs.size,72);
    const before=game.groups.map(g=>g.top);
    game.step(.025);
    game.groups.forEach((g,i)=>{
      assert.ok(Math.abs(g.top-before[i]-.025*config.speed)<1e-10);
      if(i>0) assert.ok(Math.abs(g.top+g.height-game.groups[i-1].top)<1e-10);
    });
  }
});
test('弾は衝突時に撃破し、場の境界をまたいだ予約入力を順に処理',()=>{
  const {game}=fixture();
  while(game.position(game.groups[1],0)<40) game.step(1/120);
  while(game.groups[0].enemies.filter(e=>!e.removed).length>1) {
    game.input(game.target().enemy.q);advance(game,.25);
  }
  const first=game.target().enemy, second=game.groups[1].enemies[0];
  assert.notEqual(first.d,second.d);
  const prior=game.kills;
  assert.ok(game.input(first.q));
  assert.ok(game.input(second.q));
  assert.equal(game.kills,prior);
  advance(game,.5);
  assert.equal(game.kills,prior+2);
  assert.equal(game.wrong,0);
});
test('誤答では予約破棄、0.5秒制限、敵とライフの維持',()=>{
  const {game,events}=fixture();
  const {enemy}=game.target();
  game.input(enemy.q%9+1);game.input(enemy.q);
  advance(game,.18);
  assert.ok(events.some(([event])=>event==='wrong'));
  assert.equal(game.target().enemy,enemy);
  assert.equal(game.lives,3);assert.equal(game.combo,0);
  assert.equal(game.input(enemy.q),false);
  advance(game,.5);assert.ok(game.input(enemy.q));
  advance(game,.2);assert.equal(game.kills,1);
});
test('防衛ライン、停止と再開、ゲーム終了',()=>{
  const {game}=fixture("normal",false);
  game.state='paused';advance(game,10);
  assert.equal(game.time,0);assert.equal(game.input(1),false);
  game.state='playing';advance(game,10.5);assert.equal(game.lives,2);
  advance(game,20);assert.equal(game.lives,0);assert.equal(game.state,'ended');
});
test('レベルとスコア、30分相当の連続プレイで配列が増え続けない',()=>{
  const {game}=fixture('hard');
  game.signal=()=>{};
  for(let i=0;i<1800*60;i++) {
    const target=game.target();
    if(target&&!game.shot) game.input(target.enemy.q);
    game.step(1/60);
    assert.ok(game.groups.length<=9);
    assert.ok(game.queue.length<=3);
    if(game.kills===8) {assert.equal(game.level,2);assert.equal(game.score,1000);}
  }
  assert.ok(game.kills>1000);assert.equal(game.lives,3);
});
test('記録は永続化され、最初の反応時間のみが集計される',()=>{
  const storage=new Map();
  globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
  const history=new Learning();
  const game=new Game('easy',history);
  enter(game);
  const {enemy:e}=game.target();
  advance(game,.2);game.input(e.q%9+1);advance(game,.7);game.input(e.q);advance(game,.5);
  const row=new Learning().get(e.d,e.q);
  assert.equal(row.seen,1);assert.equal(row.correct,1);assert.equal(row.wrong,1);
  assert.equal(row.samples,1);
  assert.ok(Math.abs(row.latest-.2)<1e-8);
  assert.equal(row.fastest,row.latest);assert.ok(row.last);
});
