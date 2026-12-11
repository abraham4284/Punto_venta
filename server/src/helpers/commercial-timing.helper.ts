import {AsyncLocalStorage} from "node:async_hooks";
import {performance} from "node:perf_hooks";
import {randomUUID} from "node:crypto";
import type {PoolConnection} from "mysql2/promise";
import type {RequestHandler,Response} from "express";
type Metrics={id:string;start:number;durations:Map<string,number>;counts:Map<string,number>;replay:boolean};
const context=new AsyncLocalStorage<{metrics:Metrics;stage:string}>();
export const timingCount=(name:string,n=1)=>{const m=context.getStore()?.metrics;if(m)m.counts.set(name,(m.counts.get(name)??0)+n);};
export const timingReplay=(value:boolean)=>{const m=context.getStore()?.metrics;if(m)m.replay=value;};
export async function timed<T>(stage:string,work:()=>Promise<T>|T):Promise<T>{const c=context.getStore();if(!c)return work();const start=performance.now();try{return await context.run({...c,stage},work);}finally{c.metrics.durations.set(stage,(c.metrics.durations.get(stage)??0)+performance.now()-start);}}
export const timingController=()=>{const m=context.getStore()?.metrics;if(m&&!m.durations.has('middleware'))m.durations.set('middleware',performance.now()-m.start);};
export const timingSnapshot=()=>{const m=context.getStore()?.metrics;return m?{requestId:m.id,replay:m.replay,durations:Object.fromEntries(m.durations),counts:Object.fromEntries(m.counts)}:null;};
export function timedConnection(connection:PoolConnection):PoolConnection{
 if(!context.getStore())return connection;
 return new Proxy(connection,{get(target,key){const member=Reflect.get(target,key,target);if(['query','execute','beginTransaction','commit','rollback'].includes(String(key)))return async(...args:unknown[])=>{
  timingCount('sql_in_'+(context.getStore()?.stage??'operation'));const tx=['beginTransaction','commit','rollback'].includes(String(key));timingCount('sql_total');timingCount(tx?'sql_tx':'sql_data');if(!tx&&typeof args[0]==='string'&&/^\s*CALL\b/i.test(args[0]))timingCount('procedure_calls');
  return timed(tx?String(key):'sql_execution',()=>Reflect.apply(member,target,args));
 };return typeof member==='function'?member.bind(target):member;}});
}
/** Fixed route allowlist; no URL queries, business values, SQL text or keys are logged. */
export const commercialTiming:RequestHandler=(req,res,next)=>{
 if(!/^\/api\/(sales\/(commercial|commercial-quote|pos\/(products(?:\/by-barcode)?|bundles))|cash-sessions\/current|bundles\/component-products|public\/catalog\/products)$/.test(req.path))return next();
 const metrics:Metrics={id:randomUUID(),start:performance.now(),durations:new Map(),counts:new Map(),replay:false};
 const json=res.json,send=res.send;let jsonStart:number|null=null;
 res.json=function(this:Response,...args:Parameters<typeof json>){jsonStart=performance.now();return Reflect.apply(json,this,args);};
 res.send=function(this:Response,...args:Parameters<typeof send>){if(jsonStart!=null){metrics.durations.set('serialization',performance.now()-jsonStart);jsonStart=null;}return Reflect.apply(send,this,args);};
 const writeHead=res.writeHead;
 res.writeHead=function(this:Response,...args:Parameters<typeof writeHead>){
  metrics.durations.set('http_backend',performance.now()-metrics.start);
  const existing=res.getHeader('Server-Timing');
  const entries=[...metrics.durations].map(([name,ms])=>`${name};dur=${ms.toFixed(2)}`).concat([...metrics.counts].map(([name,n])=>`${name};desc="${n}"`));
  entries.push(`replay;desc="${metrics.replay?1:0}"`);if(existing)entries.unshift(String(existing));res.setHeader('Server-Timing',entries.join(', '));res.setHeader('X-Operation-Id',metrics.id);
  const origin=res.getHeader('Access-Control-Allow-Origin');if(typeof origin==='string'&&origin!=='*')res.setHeader('Timing-Allow-Origin',origin);
  if(process.env.COMMERCIAL_TIMING_LOGS==='true')console.info({event:'commercial_timing',requestId:metrics.id,route:req.path,replay:metrics.replay,durations:Object.fromEntries(metrics.durations),counts:Object.fromEntries(metrics.counts)});
  return Reflect.apply(writeHead,this,args);
 } as typeof res.writeHead;
 context.run({metrics,stage:'middleware'},next);
};
