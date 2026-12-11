/** Every accepted entry is an intention; lookup caching must never dedupe additions. */
export const createScanQueue=<T,>(options:{lookup:(code:string,signal:AbortSignal)=>Promise<T>;apply:(value:T,code:string)=>void;onError:(error:unknown,code:string)=>void;onPending:(count:number)=>void;onDiscard:(count:number)=>void;limit?:number})=>{
 const limit=options.limit??32;let entries:string[]=[],running=false,epoch=0,controller:AbortController|null=null;
 const count=()=>entries.length+(running?1:0);
 const drain=async()=>{
  if(running||!entries.length)return;
  running=true;const version=epoch,code=entries.shift()!;controller=new AbortController();const signal=controller.signal;options.onPending(count());
  try{const result=await options.lookup(code,signal);if(version===epoch&&!signal.aborted)options.apply(result,code);}
  catch(error){if(version===epoch&&!signal.aborted)options.onError(error,code);}
  finally{if(version===epoch){running=false;controller=null;options.onPending(count());void drain();}}
 };
 return {pending:count,enqueue:(code:string)=>{if(!code.trim()||code.trim().length>100)return 'INVALID' as const;if(count()>=limit)return 'FULL' as const;entries.push(code.trim());options.onPending(count());void drain();return 'ACCEPTED' as const;},cancel:(announce=true)=>{const discarded=count();++epoch;controller?.abort();controller=null;entries=[];running=false;options.onPending(0);if(announce&&discarded)options.onDiscard(discarded);}};
};
export const posFreshUntil=(data:{asOf:string;nextPriceChangeAt:string|null},received=performance.now())=>{
 const asOf=Date.parse(data.asOf),boundary=data.nextPriceChangeAt?Date.parse(data.nextPriceChangeAt):null;
 return received+Math.max(0,Math.min(30000,Number.isFinite(asOf)&&(boundary==null||Number.isFinite(boundary))?(boundary==null?30000:boundary-asOf):0));
};
