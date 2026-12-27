/** Suit-conducted / helmet audio, synthesized locally and muted until a user gesture. */
export class SuitAudio {
  constructor(){this.enabled=false;this.lastAge=-1;}
  async toggle(){
    if(!this.context){const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Audio)return false;const c=this.context=new Audio();this.gain=c.createGain();this.gain.gain.value=.07;const limiter=c.createDynamicsCompressor();limiter.threshold.value=-18;limiter.ratio.value=8;this.gain.connect(limiter).connect(c.destination);
      const buffer=c.createBuffer(1,c.sampleRate*2,c.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      const noise=c.createBufferSource();noise.buffer=buffer;noise.loop=true;const filter=c.createBiquadFilter();filter.type='bandpass';filter.frequency.value=650;filter.Q.value=.6;this.breath=c.createGain();noise.connect(filter).connect(this.breath).connect(this.gain);noise.start();
    }
    this.enabled=!this.enabled;if(this.enabled)await this.context.resume();else await this.context.suspend();return this.enabled;
  }
  tone(frequency,seconds,gain=.15){const c=this.context;if(!this.enabled)return;const o=c.createOscillator(),g=c.createGain();o.type=frequency<100?'sine':'triangle';o.frequency.setValueAtTime(frequency,c.currentTime);o.frequency.exponentialRampToValueAtTime(frequency*.6,c.currentTime+seconds);g.gain.setValueAtTime(gain,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+seconds);o.connect(g).connect(this.gain);o.start();o.stop(c.currentTime+seconds);}
  update(time,age,rate,paused){if(!this.enabled){this.lastAge=age;return;}this.breath.gain.setTargetAtTime(paused?0:.12*Math.pow(.5+.5*Math.sin(time*1.7),3),this.context.currentTime,.04);
    if(rate>0&&!paused){if(age>=0&&age<5.2&&Math.floor(age*2)!==Math.floor(this.lastAge*2))this.tone(720,.09,.1);if(this.lastAge<5.2&&age>=5.2){this.tone(48,.7,.8);this.tone(27,1,.4);}}
    this.lastAge=age;
  }
}
