/** Bounded, preallocated simulation history. Rewinding discards the future branch. */
export class FlightHistory {
  constructor(width,capacity=1800){this.frames=Array.from({length:capacity},()=>({time:0,data:new Float64Array(width)}));this.capacity=capacity;this.reset();}
  reset(){this.head=-1;this.size=0;this.playhead=0;}
  record(time,write){this.head=(this.head+1)%this.capacity;const frame=this.frames[this.head];frame.time=time;write(frame.data);this.size=Math.min(this.size+1,this.capacity);this.playhead=time;}
  rewind(seconds,read){if(!this.size)return false;this.playhead-=Math.max(0,seconds);while(this.size>1&&this.frames[this.head].time>this.playhead){this.head=(this.head-1+this.capacity)%this.capacity;this.size--;}
    const frame=this.frames[this.head];read(frame.data,frame.time);if(this.size===1)this.playhead=frame.time;return this.size>1;
  }
  get duration(){return this.size>1?this.frames[this.head].time-this.frames[(this.head-this.size+1+this.capacity)%this.capacity].time:0;}
}
