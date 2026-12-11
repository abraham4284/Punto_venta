import {HelmetProvider} from 'react-helmet-async';
import {BrowserRouter} from 'react-router-dom';
import {CreateSalePage} from '../src/views/businesses-app/module/sales/page/CreateSalePage';
// Isolated browser QA: real client hooks/components, synthetic Axios only; no backend or DB.
import React,{useState,useEffect,useLayoutEffect,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import '../src/index.css';
import axios from '../src/api/axios.config';
import {useAuthStore} from '../src/views/businesses-app/module/auth/store/auth.store';
import {useSales} from '../src/views/businesses-app/module/sales/hooks/useSales';
import {useScanQueue} from '../src/views/businesses-app/module/sales/hooks/useScanQueue';
import {ProductSelectionModal} from '../src/views/businesses-app/module/sales/components/modal/ProductSelectionModal';
import {CommercialPOSPanel} from '../src/views/businesses-app/module/sales/components/create/CommercialPOSPanel';
import {ProductEntrySection} from '../src/views/businesses-app/module/sales/components/create/ProductEntrySection';
const requests=[],errors=[],discarded=[];
const fixture=Array.from({length:65},(_,i)=>({idProduct:i+1,name:i===0?'Auricular Bluetooth Stratech F9':'Producto QA con nombre largo y detalle comercial '+i,barcode:i===0?'000AB-01':'QA'+i,imageUrl:null,unitType:'UNIT',saleMode:'STOCK',isActive:true,idDeposit:1,stockQuantity:i===1?0:8,priceSale:1199900,priceWholesale:1030000,prices:{retail:{basePrice:1199900,effectivePrice:1199900,offer:null,reason:null},wholesale:{basePrice:1030000,effectivePrice:1030000,offer:null,reason:null}}}));
const metadata=()=>({asOf:new Date().toISOString(),nextPriceChangeAt:window.f26Settings.boundary?new Date(Date.now()+window.f26Settings.boundary).toISOString():null});
const product=(p,deposit)=>({...p,idDeposit:deposit,...metadata()});
window.f26Settings={delay:80,bundleDelay:0,boundary:0,fail:false};
axios.defaults.adapter=async config=>{
 const entry={url:config.url,params:config.params,method:config.method,start:performance.now()};requests.push(entry);
 const ms=config.url.includes('/bundles')?window.f26Settings.bundleDelay:window.f26Settings.delay;await new Promise(r=>setTimeout(r,ms));
 if(config.signal?.aborted)throw new Error('canceled');
 if(window.f26Settings.fail){const e=new Error('Network Error');e.name='AxiosError';throw e;}
 const params=config.params??{},deposit=params.idDeposit??1;let data;
 if(config.url.endsWith('/by-barcode')){
  if(params.barcode==='AMBIGUOUS'){const e=new Error('Conflict');e.response={status:409,data:{code:'BARCODE_AMBIGUOUS'}};throw e;}
  const found=fixture.find(p=>p.barcode===params.barcode);data={...metadata(),found:!!found,product:found?product(found,deposit):null};
 }else if(config.url.includes('/bundles'))data={...metadata(),items:[],hasActiveBundles:false,pagination:{page:1,limit:50,totalRecords:0,totalPages:1}};
 else if(config.url==='/sales/pos/products'){
  const all=params.ids?fixture.filter(p=>params.ids.split(',').map(Number).includes(p.idProduct)):fixture.filter(p=>!params.search||p.name.toLowerCase().includes(params.search.toLowerCase())||p.barcode.toLowerCase()===params.search.toLowerCase()),page=params.page??1,limit=params.limit??100;
  data={...metadata(),items:all.slice((page-1)*limit,page*limit).map(p=>product(p,deposit)),pagination:{page,limit,totalRecords:all.length,totalPages:Math.max(1,Math.ceil(all.length/limit))}};
 }else if(config.url==='/businesses')data={idBusiness:1,name:'Negocio QA',wholesaleEnabled:false,wholesaleQualificationType:'AMOUNT',wholesaleMinimumAmount:null,wholesaleMinimumQuantity:null};
 else if(config.url==='/deposits')data=[{idDeposit:1,name:'Principal',isActive:true,isDefault:true},{idDeposit:2,name:'Secundario',isActive:true,isDefault:false}];
 else if(config.url==='/customers'||config.url==='/sales/delivery-users')data=[];
 else if(config.url==='/payment-methods')data=[{idPaymentMethod:1,name:'Efectivo',type:'CASH',isActive:true,isDefault:true,isCash:true}];
 else if(config.url==='/cash-sessions/current')data={idCashSession:1,idCashRegister:1,cashRegisterName:'Caja QA',status:'OPEN',openedAt:new Date().toISOString(),openingAmount:0};
 else throw Error('Unexpected QA transport '+config.url);
 entry.end=performance.now();entry.bytes=new TextEncoder().encode(JSON.stringify({status:true,data})).length;return {data:{status:true,data},status:200,statusText:'OK',headers:{},config};
};
useAuthStore.setState({user:{idBusiness:1,idUser:1,role:'OWNER',permissions:[]},status:'authenticated'});
const QA=()=>{
 const [open,setOpen]=useState(false),[barcode,setBarcode]=useState(''),[cash,setCash]=useState(1),[blocked,setBlocked]=useState(false);const ref=useRef(null);
 const sales=useSales({business:null,customers:[]});
 const scanner=useScanQueue({context:`${sales.header.idDeposit}:${cash}:${sales.draftEpoch}`,enabled:!!sales.header.idDeposit&&!blocked,lookup:sales.catalog.lookupBarcode,apply:p=>{if(!p)throw Error('NOT_FOUND');let error;flushSync(()=>{error=sales.addScannedProduct(p);});if(error)throw Error(error);},onError:(e,code)=>errors.push({code,message:e.message,status:e.response?.status}),onDiscard:count=>discarded.push(count)});
 useLayoutEffect(()=>{window.f26QA={requests,errors,discarded,sales,scanner,fixture,setCash,setBlocked,setOpen};});
 useEffect(()=>{sales.updateHeaderField('idDeposit',1);void sales.catalog.load(1);},[]);
 const submit=()=>{const code=ref.current?.value??barcode;const result=scanner.enqueue(code);if(result==='ACCEPTED'){setBarcode('');ref.current.value='';}else errors.push({message:result});};
 return <main className="min-w-0 p-4"><div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]"><section className="min-w-0 space-y-4"><ProductEntrySection barcode={barcode} pricingType={sales.pricing.effectivePricingType} pricing={sales.pricing} business={null} customer={null} disabled={blocked||!sales.header.idDeposit} loadingProducts={sales.loadingProducts} inputRef={ref} onBarcodeChange={setBarcode} onBarcodeSubmit={submit} onOpenProductSearch={()=>setOpen(true)} scannerStatus={scanner.pending?`${scanner.pending} lecturas pendientes`:undefined}/><CommercialPOSPanel sales={sales} disabled={blocked}/></section><aside data-checkout className="min-w-0 rounded border p-4"><h2>Checkout QA</h2><p>Total: {sales.totals.total}</p><button id="qa-confirm" disabled={blocked||scanner.pending>0} onClick={()=>{if(scanner.hasPending())throw Error('Pending confirmation');}}>Confirmar fixture</button></aside></div><ProductSelectionModal isOpen={open} key={sales.catalog.contextKey} products={sales.products} remainingStock={sales.remainingStock} priceType="SALE" loading={false} onSearch={sales.catalog.searchProducts} searchResults={sales.catalog.productResults} onCancelSearch={sales.catalog.cancelProductSearch} onClose={()=>setOpen(false)} onConfirm={items=>{sales.addToCart(items);setOpen(false);}}/></main>;
};
window.f26FullQA={requests,fixture};
createRoot(document.getElementById('root')).render(new URLSearchParams(location.search).has('full')?<HelmetProvider><BrowserRouter><CreateSalePage/></BrowserRouter></HelmetProvider>:<QA/>);
