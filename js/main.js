import {choices,divisors,modes} from './config.js';
import {Game} from './game.js';
import {Field} from './field.js';
import {Sound} from './audio.js';
import {Learning,empty,read,write,accuracy,average} from './learning-record.js';
import { NakamaSession, receiptLines, bbsOrigin } from '../integration/adapter.js?v=6';
const link=new NakamaSession();
const $=id=>document.getElementById(id);
const field=new Field($('field')), sound=new Sound(), history=new Learning();
const settings={sfx:true,bgm:false,vibration:false,...read('settings',{})};
const best=read('best',{});
let mode=read('mode','normal');
if(!modes[mode]) mode='normal';
document.querySelector('input[value="'+mode+'"]').checked=true;
let game, screen='title', previous=0, endAt=0, noticeTimer;
const launchMessages={
  ready:'なかまひろば連携中',
  starting:'なかまひろばと通信中…',
  invalid:'連携情報が無効です。なかまひろばから開き直してください。',
  startFailed:'開始できませんでした。なかまひろばから開き直してください。'
};
const reportMessages={
  reporting:'学習結果を送信中…',
  recorded:'学習結果の送信完了',
  retryable:'送信できませんでした。同じ学習結果を再送できます。',
  reportFailed:'送信できませんでした。次の連携プレイは、なかまひろばから開き直してください。'
};
function renderLaunch() {
  const {status}=link;
  const recovery=status==='invalid'||status==='startFailed';
  const message=launchMessages[status] || (link.launchedFromBbs?'通常プレイ（報酬対象外）':'');
  $('linkLaunch').hidden=!message;
  $('linkLaunchStatus').textContent=message;
  $('linkReopen').hidden=!(link.launchedFromBbs||recovery);
  $('linkOffline').hidden=!recovery;
  $('start').disabled=recovery||status==='starting';
  $('history').disabled=$('settings').disabled=status==='starting';
}
function renderReport() {
  const {status,receipt}=link;
  const linkedPage=link.launchedFromBbs;
  const sending=status==='reporting';
  const message=reportMessages[status] || (linkedPage?'通常プレイ（報酬対象外・結果送信なし）':'');
  $('linkReturn').hidden=!linkedPage;
  $('retry').disabled=$('resultHome').disabled=sending;
  $('linkResult').hidden=!message;
  $('linkResultStatus').textContent=message??'';
  $('linkRetry').hidden=status!=='retryable';
  $('linkResultDetails').replaceChildren(...(status==='recorded'?receiptLines(receipt):[]).map(line=>{
    const p=document.createElement('p');p.textContent=line;return p;
  }));
  $('retry').textContent=linkedPage?'再挑戦（報酬対象外）':'再挑戦';
  $('retry').classList.toggle('primary',!linkedPage);
}
async function report(operation) {
  renderReport();
  await operation;
  if(screen==='result') renderReport();
}
function leaveLink() {
  if(link.status==='standalone') return;
  link.abandon();
  renderLaunch();
}
function returnToBbs() {
  if(link.status==='reporting' && !window.confirm('学習結果を送信中です。今戻ると、結果が記録されないことがあります。なかまひろばに戻りますか？')) return;
  location.assign(link.returnUrl ?? bbsOrigin+'/');
}
function notice(message) {
  $('notice').textContent=message;$('notice').hidden=false;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{$('notice').hidden=true;},3800);
}
function save(key,value) {
  if(!write(key,value)) notice('このブラウザでは端末内に保存できません。');
}
function open(id,focus) {
  for(const el of document.querySelectorAll('.screen')) el.hidden=el.id!==id;
  screen=id;document.body.classList.toggle('in-game',id==='play');
  window.scrollTo(0,0);
  if(focus) $(focus).focus({preventScroll:true});
}
function feedback(message,tone='') {
  $('feedback').textContent=message;$('feedback').dataset.tone=tone;
}
function hud() {
  $('score').textContent=game.score.toLocaleString('ja-JP');
  $('level').textContent=game.level;
  $('combo').textContent=game.combo;
  $('lives').textContent='♥'.repeat(game.lives)+'♡'.repeat(3-game.lives);
  $('lives').setAttribute('aria-label','残り'+game.lives);
}
function signal(event,data) {
  field.effect(event,data);sound.effect(event,settings);
  if(event==='storage') notice('学習履歴を端末内に保存できません。');
  if(event==='hit') feedback(data.combo>1 ? data.combo+' コンボ！　+'+data.points : '撃破！　+'+data.points,'hit');
  if(event==='wrong') feedback('はじかれた！　もう一度','wrong');
  if(event==='breach') feedback('防衛ライン突破！','wrong');
  if(event==='level') feedback('レベル '+data.level+' にアップ！','hit');
  if(event==='end') {
    sound.setMusic(false);
    best[mode]=Math.max(best[mode]??0,game.score);
    save('best',best);
    endAt=performance.now()+380;
    const completion=link.finish(game);
    if(completion) void report(completion);
  }
}
function start() {
  sound.unlock();
  field.effects=[];
  game=new Game(mode,history,signal);
  endAt=0;
  $('overlay').hidden=true;
  feedback('いちばん下の敵をねらえ！');
  open('play','pause');hud();
  link.resume();
  sound.setMusic(settings.bgm);
}
function pause() {
  if(game?.state!=='playing'||screen!=='play') return;
  game.state='paused';link.pause();sound.setMusic(false);
  $('overlay').hidden=false;$('pad').inert=true;$('pause').disabled=true;
  $('resume').focus({preventScroll:true});
}
function releasePause() {
  $('overlay').hidden=true;$('pad').inert=false;$('pause').disabled=false;
}
function resume() {
  if(game?.state!=='paused') return;
  sound.unlock();game.state='playing';link.resume();
  releasePause();$('pause').focus({preventScroll:true});sound.setMusic(settings.bgm);
}
function home() {
  leaveLink();sound.setMusic(false);game=null;releasePause();open('title','start');
}
function results() {
  endAt=0;
  $('finalScore').textContent=game.score.toLocaleString('ja-JP');
  const stats={['ハイスコア（'+modes[mode].label+'）']:best[mode],'到達レベル':game.level,'撃破数':game.kills,
    '正答率':accuracy(game),'最大コンボ':game.bestCombo,'平均回答時間':average(game)};
  $('resultStats').replaceChildren(...Object.entries(stats).map(([name,value])=>{
    const box=document.createElement('div'),term=document.createElement('dt'),desc=document.createElement('dd');
    term.textContent=name;desc.textContent=value;box.append(term,desc);return box;
  }));
  renderReport();
  open('result',link.launchedFromBbs?'linkReturn':'retry');
}
function input(n,button) {
  if(screen!=='play'||!game?.input(n)) return;
  sound.unlock();
  button.animate([{background:'#477767'},{background:'#192e43'}],{duration:170});
}
for(const n of choices) {
  const button=document.createElement('button');
  button.textContent=n;button.dataset.digit=n;
  button.addEventListener('click',()=>input(n,button));$('pad').append(button);
}
document.addEventListener('keydown',e=>{
  if(screen!=='play') return;
  if(e.key==='Escape') {e.preventDefault();if(game.state==='paused') resume();else pause();}
  if(/^[1-9]$/.test(e.key)&&!e.ctrlKey&&!e.metaKey&&!e.altKey) {
    e.preventDefault();
    if(!e.repeat) input(Number(e.key),$('pad').children[Number(e.key)-1]);
  }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause();});
window.addEventListener('pagehide',()=>{
  pause();
  if(link.status==='starting') leaveLink();
});
$('start').onclick=async()=>{
  if($('start').disabled) return;
  mode=document.querySelector('input[name="mode"]:checked').value;
  save('mode',mode);
  if(link.status==='ready') {
    sound.unlock();
    const starting=link.start();
    renderLaunch();
    const started=await starting;
    renderLaunch();
    if(!started) {
      if(link.status==='startFailed') $('linkReopen').focus();
      return;
    }
    start();
    if(document.hidden) pause();
    return;
  }
  start();
};
$('retry').onclick=()=>{leaveLink();start();};
$('linkReopen').onclick=$('linkReturn').onclick=returnToBbs;
$('linkOffline').onclick=()=>{leaveLink();$('start').focus();};
$('linkRetry').onclick=()=>{void report(link.send());};
renderLaunch();
$('pause').onclick=pause;$('resume').onclick=resume;$('quit').onclick=home;
for(const el of document.querySelectorAll('.home')) el.onclick=home;
$('history').onclick=()=>{renderAnalysis();open('analysis','filter');};
$('settings').onclick=()=>open('options','sfx');
for(const id of Object.keys(settings)) if($(id)) {
  $(id).checked=settings[id];
  $(id).onchange=()=>{settings[id]=$(id).checked;save('settings',settings);};
}
$('vibrationNote').hidden=typeof navigator.vibrate==='function';
function allRows() {
  return divisors.flatMap(d=>choices.map(q=>({divisor:d,quotient:q,dividend:d*q,...history.get(d,q)})));
}
function table(name,heading,rows) {
  const t=document.createElement('table'),caption=t.createCaption();
  caption.textContent=name;
  const head=t.createTHead().insertRow();
  for(const label of [heading,'出題','正解','誤答','時間切れ','正答率','平均']) {
    const th=document.createElement('th');th.scope='col';th.textContent=label;head.append(th);
  }
  const body=t.createTBody();
  for(const [label,row] of rows) {
    const tr=body.insertRow();
    for(const value of [label,row.seen,row.correct,row.wrong,row.timeout,accuracy(row),average(row)]) tr.insertCell().textContent=value;
  }
  return t;
}
function renderAnalysis() {
  const d=Number($('filter').value);
  const summary=divisors.map(n=>{
    const sum=empty();
    for(const q of choices) {
      const row=history.get(n,q);
      for(const k of ['seen','correct','wrong','timeout','samples','total']) sum[k]+=row[k];
    }
    return ['÷'+n,sum];
  });
  $('tables').replaceChildren(table('場ごとの集計','場',summary),
    table('問題ごとの集計','問題',choices.map(q=>[(d*q)+' ÷ '+d,history.get(d,q)])));
}
for(const d of divisors) $('filter').add(new Option('÷ '+d,d));
$('filter').onchange=renderAnalysis;
function download(format) {
  const rows=allRows().map(row=>({
    divisor:row.divisor,quotient:row.quotient,dividend:row.dividend,seen:row.seen,correct:row.correct,
    wrong:row.wrong,timeout:row.timeout,accuracy:row.correct+row.wrong ? row.correct/(row.correct+row.wrong):null,
    averageSeconds:row.samples?row.total/row.samples:null,latestSeconds:row.latest,fastestSeconds:row.fastest,
    lastPresented:row.last?new Date(row.last).toISOString():null
  }));
  const content=format==='json'?JSON.stringify(rows,null,2):
    '\ufeff'+[Object.keys(rows[0]),...rows.map(Object.values)].map(values=>values.join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([content],{type:format==='json'?'application/json':'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='divide-break-history.'+format;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('csv').onclick=()=>download('csv');$('json').onclick=()=>download('json');
function frame(now) {
  const dt=Math.min(.05,(now-(previous||now))/1000);
  previous=now;
  if(screen==='play') {
    if(game.state==='playing') game.step(dt);
    field.paint(game,game.state==='paused'?0:dt);
    hud();
    if(endAt&&now>=endAt) results();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if('serviceWorker' in navigator) navigator.serviceWorker.register('./service-worker.js').catch(()=>notice('オフライン起動の準備に失敗しました。'));
