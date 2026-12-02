import {rules,colors} from './config.js';
const paths=[
  'M-39 18Q-47 9-34-6Q-26-18-15-20Q0-42 16-20Q33-17 39 2Q48 17 29 25H-26Q-36 25-39 18Z',
  'M-33-28H-17L-11-35H13L20-27H34L43-15 39 17 25 25H-25L-40 17-44-15Z',
  'M-25-11L-44-26-41 7-34 14-30 24H30L37 13 43 6 45-26 24-11 22-31 11-21H-11L-22-31Z',
  'M-38 25Q-31 14-34 3Q-36-30 0-34Q36-30 34 3Q31 14 38 25L22 17 11 26 0 17-11 26-22 17Z',
  'M-28-29H-7L-2-39H2L7-29H28L35-21V-12H44V14H35V23H-35V14H-44V-12H-35V-21Z',
  'M-34-19L-19-11-26-29-19-35-9-23H9L19-35 26-29 19-11 34-19 43-10 35-2 46 6 38 15 26 12 22 22H-22L-26 12-38 15-46 6-35-2-43-10Z'
].map(d=>new Path2D(d));
const monsterColors=['#78f6a6','#fcb976','#ff7796','#c6adff','#6deaff','#f2db6b'];
export class Field {
  effects=[];
  clock=0;
  constructor(canvas) {this.canvas=canvas;this.ctx=canvas.getContext('2d');}
  effect(event, details={}) {
    if(!['hit','wrong','breach','level'].includes(event)) return;
    const particles=Array.from({length:12},(_,i)=>({a:i*Math.PI/6,v:32+Math.random()*88}));
    this.effects.push({event,...details,t:0,particles});
  }
  paint(game,dt) {
    this.clock+=dt;
    const {canvas,ctx:c}=this;
    const bounds=canvas.getBoundingClientRect();
    const w=Math.round(bounds.width*devicePixelRatio),h=Math.round(bounds.height*devicePixelRatio);
    if(!w||!h) return;
    if(canvas.width!==w||canvas.height!==h) {canvas.width=w;canvas.height=h;}
    c.setTransform(w/360,0,0,h/470,0,0);
    c.fillStyle='#091421';c.fillRect(0,0,360,470);
    if(!game) return;
    const target=game.target()?.enemy;
    for(const group of game.groups) {
      if(group.top>441||group.top+group.height<0) continue;
      const color=colors[group.d];
      c.save();
      c.beginPath();c.rect(0,0,360,440);c.clip();
      const gradient=c.createLinearGradient(0,0,360,0);
      gradient.addColorStop(0,color+'20');gradient.addColorStop(1,color+'48');
      c.fillStyle=gradient;c.fillRect(0,group.top,360,group.height);
      c.fillStyle=color+'85';c.fillRect(0,group.top,360,1);c.fillRect(0,group.top,3,group.height);
      const visibleTop=Math.max(group.top,0),visibleBottom=Math.min(group.top+group.height,440);
      const y=(visibleTop+visibleBottom)/2;
      c.save();c.beginPath();c.rect(0,visibleTop,360,visibleBottom-visibleTop);c.clip();
      this.label('÷'+group.d,275,y,Math.min(58,Math.max(22,(visibleBottom-visibleTop)*.8)),color);
      c.restore();
      group.enemies.forEach((e,i)=>{
        const y=game.position(group,i);
        if(!e.removed&&y>-40&&y<480) this.monster(e,y,e===target);
      });
      c.restore();
    }
    c.strokeStyle='#7af1e0';c.setLineDash([7,6]);c.beginPath();c.moveTo(0,440);c.lineTo(360,440);c.stroke();c.setLineDash([]);
    c.fillStyle='#0e2333';c.fillRect(0,441,360,29);
    this.label('防衛ライン',277,455,11,'#99c0ca');
    c.fillStyle='#72f4de';c.beginPath();c.moveTo(82,464);c.lineTo(96,452);c.lineTo(100,452);c.lineTo(100,441);c.lineTo(118,441);c.lineTo(118,452);c.lineTo(122,452);c.lineTo(136,464);c.fill();
    if(game.shot) this.bullet(game.shot.n,109,game.shot.y);
    for(const fx of this.effects) {
      fx.t+=dt;
      c.globalAlpha=Math.max(0,1-fx.t/(fx.event==='level'?1.25:.48));
      if(fx.event==='hit') {
        c.fillStyle=colors[fx.d];
        for(const p of fx.particles) c.fillRect(109+Math.cos(p.a)*p.v*fx.t,fx.y+Math.sin(p.a)*p.v*fx.t,4,4);
        this.label('+'+fx.points,177,fx.y-50*fx.t,19,'#fff4ad');
      }
      if(fx.event==='wrong') this.bullet(fx.n,109+115*fx.t,fx.y+175*fx.t,'#ff7796');
      if(fx.event==='breach') {c.fillStyle='#ff52734d';c.fillRect(0,407,360,33);}
      if(fx.event==='level') {
        c.fillStyle='#091421ed';c.fillRect(143,8,213,36);
        this.label('LEVEL '+fx.level+'  UP!',249,26,19,'#fff4ad');
      }
      c.globalAlpha=1;
    }
    this.effects=this.effects.filter(fx=>fx.t<(fx.event==='level'?1.25:.48));
  }
  label(text,x,y,size,color) {
    const c=this.ctx;
    c.font='900 '+size+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle=color;c.fillText(text,x,y);
  }
  monster(e,y,target) {
    const c=this.ctx;
    c.save();c.translate(rules.lane,y+Math.sin(this.clock*4+e.value)*2);
    if(target) {
      c.strokeStyle='#ffffffd0';c.lineWidth=1.5;c.beginPath();c.roundRect(-52,-43,104,77,13);c.stroke();
      c.fillStyle='#fff';c.beginPath();c.moveTo(-61,-6);c.lineTo(-69,-11);c.lineTo(-69,-1);c.fill();
    }
    c.fillStyle=monsterColors[e.kind];c.strokeStyle='#091421';c.lineWidth=2.5;c.fill(paths[e.kind]);c.stroke(paths[e.kind]);
    c.fillStyle='#132338';c.beginPath();c.roundRect(-28,-8,56,31,9);c.fill();
    this.label(e.value,0,8,28,'#ffffff');
    const blink=Math.sin(this.clock*2+e.value)>.98;
    c.fillStyle='#18243b';c.fillRect(-14,-19,6,blink?2:6);c.fillRect(8,-19,6,blink?2:6);
    c.restore();
  }
  bullet(n,x,y,color='#9bfff3') {
    const c=this.ctx;
    const trail=c.createLinearGradient(0,y,0,y+34);
    trail.addColorStop(0,color);trail.addColorStop(1,color+'00');
    c.fillStyle=trail;c.fillRect(x-4,y,8,34);
    c.shadowColor=color;c.shadowBlur=12;c.fillStyle=color;c.beginPath();c.arc(x,y,12,0,Math.PI*2);c.fill();c.shadowBlur=0;
    this.label(n,x,y,17,'#09212b');
  }
}
