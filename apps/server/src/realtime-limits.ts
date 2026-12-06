/** Bound work across connections of the same campaign principal.
 * Monotonic time avoids wall-clock jumps. Idle buckets expire; disconnecting
 * does not reset a command allowance. */
import {performance} from "node:perf_hooks";
type Bucket={start:number;count:number;inflight:number;last:number};
export class RealtimeLimits{
 private buckets=new Map<string,Bucket>();
 private swept=0;
 constructor(private now:()=>number=()=>performance.now(),private rate=20,private parallel=4,private capacity=10000){}
 begin(key:string):(()=>void)|null{
  const time=this.now();
  if(time-this.swept>=1000){this.swept=time;for(const [k,b] of this.buckets)if(!b.inflight&&time-b.last>=60000)this.buckets.delete(k)}
  let b=this.buckets.get(key);
  if(!b){if(this.buckets.size>=this.capacity)return null;b={start:time,count:0,inflight:0,last:time};this.buckets.set(key,b)}
  b.last=time;
  if(time-b.start>=1000){b.start=time;b.count=0}
  if(b.count>=this.rate||b.inflight>=this.parallel)return null;
  b.count++;b.inflight++;
  let ended=false;
  return()=>{if(!ended){ended=true;b.inflight--;b.last=this.now()}};
 }
}
