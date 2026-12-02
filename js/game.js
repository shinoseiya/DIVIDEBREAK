import { modes,rules,multiplier } from './config.js';
import { Questions } from './question-generator.js';
export class Game {
  constructor(mode,learning,signal=()=>{},random=Math.random) {
    Object.assign(this,{mode,learning,signal,settings:modes[mode],questions:new Questions(mode,learning,random),
      groups:[],time:0,score:0,combo:0,bestCombo:0,level:1,lives:rules.lives,kills:0,correct:0,wrong:0,
      samples:0,total:0,lockUntil:0,queue:[],shot:null,state:'playing'});
    this.fill(-rules.entryMargin);
  }
  fill(bottom=this.groups.at(-1)?.top ?? 0) {
    while(bottom> -rules.height) {
      const enemies=this.questions.next();
      const height=enemies.length*this.settings.gap;
      this.groups.push({d:enemies[0].d,height,top:bottom-height,enemies});
      bottom-=height;
    }
  }
  position(group,index) { return group.top+group.height-(index+.5)*this.settings.gap; }
  target() {
    for (const group of this.groups) {
      const index=group.enemies.findIndex((e,i)=>!e.removed && this.position(group,i)>=33 && this.position(group,i)<rules.line);
      if(index>=0) return {enemy:group.enemies[index],y:this.position(group,index)};
    }
    return null;
  }
  record(enemy,event,time) {
    if (!this.learning.record(enemy,event,time)) this.signal('storage');
  }
  activate() {
    const target=this.target();
    if(target && target.enemy.active===undefined) {
      target.enemy.active=this.time;
      this.record(target.enemy,'seen');
    }
    return target;
  }
  input(n) {
    if(this.state!=='playing'||this.time<this.lockUntil||!this.target()||this.queue.length>=3) return false;
    if(this.shot) this.queue.push({n,at:this.time});
    else this.fire(n,this.time);
    return true;
  }
  fire(n, at) {
    const target=this.activate();
    if(!target) return;
    const e=target.enemy;
    if(e.reaction===undefined) e.reaction=Math.max(0,at-e.active);
    this.shot={n,enemy:e,y:rules.spawn};
    this.signal('fire',{n});
  }
  collide(target) {
    const {n,enemy}=this.shot;
    this.shot=null;
    if(n*enemy.d===enemy.value) {
      enemy.removed=true;
      this.correct++;
      this.kills++;
      this.combo++;
      this.bestCombo=Math.max(this.bestCombo,this.combo);
      const points=100*multiplier(this.combo);
      this.score+=points;
      this.record(enemy,'correct',this.takeReaction(enemy));
      this.signal('hit',{y:target.y,points,combo:this.combo,d:enemy.d});
      if(this.kills%rules.levelEvery===0) {
        this.level++;
        this.signal('level',{level:this.level});
      }
      if(this.activate() && this.queue.length) {
        const next=this.queue.shift();
        this.fire(next.n,next.at);
      } else this.queue.length=0;
    } else {
      this.wrong++;
      this.combo=0;
      this.lockUntil=this.time+rules.penalty;
      this.queue.length=0;
      this.record(enemy,'wrong',this.takeReaction(enemy));
      this.signal('wrong',{y:target.y,n});
    }
  }
  takeReaction(enemy) {
    if(enemy.logged || enemy.reaction===undefined) return undefined;
    enemy.logged=true;
    this.samples++;
    this.total+=enemy.reaction;
    return enemy.reaction;
  }
  step(dt) {
    if(this.state!=='playing') return;
    this.time+=dt;
    const target=this.target();
    const speed=this.settings.speed*(1+Math.min(this.level-1,24)*.13);
    let movement=dt*speed;
    if(!target) {
      const approachSpeed=this.groups[0].enemies[0].active===undefined ? rules.entrySpeed : 470;
      let next=-Infinity;
      for(const group of this.groups) group.enemies.forEach((e,i)=>{
        const y=this.position(group,i);
        if(!e.removed && y<33) next=Math.max(next,y);
      });
      movement=Math.min(dt*Math.max(approachSpeed,speed),Math.max(movement,33-next+.01));
    }
    for(const group of this.groups) group.top+=movement;
    if(this.shot && target?.enemy===this.shot.enemy) {
      const fraction=Math.max(0,(this.shot.y-target.y-24)/(dt*rules.bulletSpeed+movement));
      this.shot.y-=dt*rules.bulletSpeed;
      if(fraction<=1 && target.y+movement*fraction<rules.line) this.collide({...target,y:target.y+movement*fraction});
    }
    for(const group of this.groups) {
      for(const [i,e] of group.enemies.entries()) {
        if(e.removed || this.position(group,i)<rules.line) continue;
        if(e.active===undefined) this.record(e,'seen');
        if(this.shot?.enemy===e) {this.shot=null;this.queue.length=0;}
        e.removed=true;
        this.record(e,'timeout',this.takeReaction(e));
        this.combo=0;
        this.lives--;
        this.signal('breach',{lives:this.lives});
        if(!this.lives) {
          this.state='ended';
          this.signal('end');
          return;
        }
      }
    }
    while(this.groups[0]?.top>rules.height) this.groups.shift();
    this.fill();
    this.activate();
  }
}
