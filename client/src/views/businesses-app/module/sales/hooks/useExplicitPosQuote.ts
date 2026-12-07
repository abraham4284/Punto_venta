import {useCallback,useLayoutEffect,useRef,useState} from "react";
import {posEconomicIdentity} from "../helpers/pos-pricing.helper";
import {quoteCommercialRequest} from "../api/commercial-sales.api";
import {commercialSaleFailure} from "../helpers/commercial-sale.helpers";
import type {CommercialQuote,CommercialQuoteInput} from "../types/commercial";
/** Only checkout invokes refresh. Editing invalidates synchronously and never issues HTTP. */
export function useExplicitPosQuote(input:CommercialQuoteInput|null,scope:string,local:CommercialQuote|null){
 const key=input?scope+JSON.stringify(input)+(local?posEconomicIdentity(local):''):'',current=useRef({key,input}),abort=useRef<AbortController|null>(null);
 const [state,setState]=useState<{key:string;quote:CommercialQuote|null;loading:boolean;error:string|null}>({key:'',quote:null,loading:false,error:null});
 const accepted=useRef('');
 const [acceptance,setAcceptance]=useState('');
 useLayoutEffect(()=>{current.current={key,input};abort.current?.abort();accepted.current='';return()=>abort.current?.abort();},[key,input]);
 const refresh=useCallback(async()=>{const snapshot=current.current;if(!snapshot.input)return null;abort.current?.abort();const controller=new AbortController();abort.current=controller;setState({key:snapshot.key,quote:null,loading:true,error:null});try{const r=await quoteCommercialRequest(snapshot.input,controller.signal);if(controller.signal.aborted||current.current.key!==snapshot.key)return null;setState({key:snapshot.key,quote:r.data.data,loading:false,error:null});return r.data.data;}catch(e){if(!controller.signal.aborted&&current.current.key===snapshot.key)setState({key:snapshot.key,quote:null,loading:false,error:commercialSaleFailure(e).message});return null;}},[]);
 const server=state.key===key?state.quote:null;
 return {quote:server??local,serverQuote:server,previousQuote:server?local:null,lastVerified:null,loading:state.key===key&&state.loading,error:state.key===key?state.error:null,refresh,
 accepted:!!(server??local)&&acceptance===`${key}:${server?.signature??'local'}`,accept:(signature?:string)=>{if(!(server??local)||signature!==(server??local)?.signature||current.current.key!==key)return false;accepted.current=`${key}:${server?.signature??'local'}`;setAcceptance(accepted.current);return true;},isAccepted:(q:CommercialQuote|null)=>!!q&&accepted.current===`${current.current.key}:${q.signature||'local'}`,invalidate:()=>{abort.current?.abort();accepted.current='';setAcceptance('');setState({key:'',quote:null,loading:false,error:null});}};
}
