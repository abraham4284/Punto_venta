import {useLayoutEffect,useRef,useState} from "react";
import {createScanQueue} from "../helpers/scan-queue.helper";
export const useScanQueue=<T,>(options:{context:string;enabled:boolean;lookup:(code:string,signal:AbortSignal)=>Promise<T>;apply:(value:T,code:string)=>void;onError:(error:unknown,code:string)=>void;onDiscard:(count:number)=>void})=>{
 const latest=useRef(options);useLayoutEffect(()=>{latest.current=options;});
 const [pending,setPending]=useState(0);
 const queue=useRef<ReturnType<typeof createScanQueue<T>>|null>(null);
 useLayoutEffect(()=>{
  const next=createScanQueue<T>({lookup:(code,signal)=>latest.current.lookup(code,signal),apply:(value,code)=>latest.current.apply(value,code),onError:(error,code)=>latest.current.onError(error,code),onDiscard:count=>latest.current.onDiscard(count),onPending:setPending,limit:32});queue.current=next;
  return()=>{next.cancel();queue.current=null;};
 },[options.context,options.enabled]);
 return {pending,hasPending:()=>!!queue.current?.pending(),enqueue:(code:string)=>options.enabled&&queue.current?queue.current.enqueue(code):'BLOCKED' as const,cancel:()=>queue.current?.cancel()};
};
