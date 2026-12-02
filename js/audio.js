export class Sound {
  context=null;
  music=null;
  beat=0;
  async unlock() {
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context) return;
    try {
      this.context??=new Context();
      if(this.context.state!=='running') await this.context.resume();
    } catch { /* Audio can be unavailable in private or embedded browsers. */ }
  }
  tone(hz, length, volume, type='sine', offset=0) {
    const ctx=this.context;
    if(ctx?.state!=='running') return;
    const t=ctx.currentTime+offset;
    const osc=ctx.createOscillator(), gain=ctx.createGain();
    osc.type=type;osc.frequency.value=hz;
    gain.gain.setValueAtTime(.001,t);
    gain.gain.exponentialRampToValueAtTime(volume,t+.012);
    gain.gain.exponentialRampToValueAtTime(.001,t+length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);osc.stop(t+length);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  effect(event,settings) {
    const tones={fire:[440],hit:[660,880],wrong:[170,110],breach:[95,72],level:[392,523,659,784]};
    if(settings.sfx) tones[event]?.forEach((hz,i)=>this.tone(hz,.11,.055,'triangle',i*.064));
    if(settings.vibration && ['hit','wrong','breach'].includes(event)) navigator.vibrate?.(event==='hit'?14:55);
  }
  setMusic(active) {
    if(!active) {clearInterval(this.music);this.music=null;return;}
    if(this.music!==null) return;
    const riff=[130.81,261.63,196,311.13,116.54,233.08,174.61,293.66];
    this.music=setInterval(()=>this.tone(riff[this.beat++%riff.length],.21,.024,'triangle'),235);
  }
}
