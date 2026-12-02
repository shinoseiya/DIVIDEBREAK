import {choices, divisors, modes} from './config.js';
function pick(items, weight, random) {
  const weights=items.map(weight);
  let draw=random()*weights.reduce((a,b)=>a+b,0);
  for (const [index,item] of items.entries()) {
    draw-=weights[index];
    if (draw<0) return item;
  }
  return items.at(-1);
}
export class Questions {
  previous=0;
  constructor(mode, history, random=Math.random) {
    Object.assign(this,{mode,history,random});
  }
  next() {
    const r=this.random;
    const scheme=()=>{ const n=r(); return n<.5 ? 0 : n<.8 ? 1 : 2; };
    const weight=(d,q,type)=>{
      const row=this.history.get(d,q);
      const age=row.last ? Math.min(2,(Date.now()-row.last)/86400000/14) : 2;
      if (type===1) return 1+5*(row.wrong+row.timeout)/(row.seen+row.wrong+2)+Math.min(5,row.total/Math.max(1,row.samples))+1/(1+row.seen)+age;
      return type===2 ? 1+8/(1+row.seen)+age : 1;
    };
    const first=scheme();
    const d=pick(divisors.filter(n=>n!==this.previous),n=>{
      const preference=this.mode==='easy' && [2,3,5].includes(n) ? 5 : 1;
      return preference*choices.reduce((sum,q)=>sum+weight(n,q,first),0);
    },r);
    this.previous=d;
    const count=2+Math.floor(r()*(modes[this.mode].max-1));
    const remaining=[...choices];
    return Array.from({length:count},(_,i)=>{
      const type=i===0 ? first : scheme();
      const q=pick(remaining,n=>weight(d,n,type),r);
      remaining.splice(remaining.indexOf(q),1);
      return {d,q,value:d*q,kind:Math.floor(r()*6)};
    });
  }
}
