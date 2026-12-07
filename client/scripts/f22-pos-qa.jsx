import {ProductSelectionModal} from '../src/views/businesses-app/module/sales/components/modal/ProductSelectionModal';
// Authenticated QA entry point; never imported by the application router.
import React from 'react';
import toast from 'react-hot-toast';
window.f22QA={dismiss:()=>toast.dismiss()};
import {createRoot} from 'react-dom/client';
import {HelmetProvider} from 'react-helmet-async';
import {BrowserRouter} from 'react-router-dom';
import '../src/index.css';
import axios from '../src/api/axios.config';
import {useAuthStore} from '../src/views/businesses-app/module/auth/store/auth.store';
import {useCommercialQuote} from '../src/views/businesses-app/module/sales/hooks/useCommercialQuote';
import {CommercialAdminPage} from '../src/views/businesses-app/module/commercial/page/CommercialAdminPage';
import {CreateSalePage} from '../src/views/businesses-app/module/sales/page/CreateSalePage';
axios.defaults.baseURL='/api';
const selectorQA=new URLSearchParams(location.search).has('selector');
if(!selectorQA){const response=await axios.get('/me');useAuthStore.setState({user:response.data.data.user,status:'authenticated'});}
const Baseline=()=>{const [quantity,setQuantity]=React.useState(1);const input=React.useMemo(()=>({idDeposit:window.f22Context.deposit,idCustomer:null,pricingType:'RETAIL',items:[{kind:'PRODUCT',id:window.f22Context.product,quantity,mode:'AUTO',discount:0}],deliveryFee:0}),[quantity]);const q=useCommercialQuote(input,'f21-baseline',false);return <main><input id="baseline-quantity" type="number" value={quantity} onChange={e=>setQuantity(Number(e.target.value))}/><output id="baseline-total">{q.quote?.total??''}</output></main>;};
const SelectorQA=()=>{const [done,setDone]=React.useState(false);const products=Array.from({length:100},(_,i)=>({idProduct:i+1,name:'Producto QA '+i,barcode:'QA'+i,imageUrl:null,unitType:'UNIT',isActive:true,stockQuantity:100,priceSale:20,priceWholesale:15}));const data={items:products,pagination:{page:1,limit:100,totalRecords:150,totalPages:2},asOf:new Date().toISOString(),nextPriceChangeAt:null};return <>{done?<p>Selección confirmada</p>:<ProductSelectionModal isOpen products={products} priceType='SALE' loading={false} onSearch={()=>{}} searchResults={new Map([['producto:1',{data,pending:false,error:null,expires:performance.now()+60000}]])} onClose={()=>setDone(true)} onConfirm={()=>setDone(true)}/>}</>;};
createRoot(document.getElementById('root')).render(<HelmetProvider><BrowserRouter>{selectorQA?<SelectorQA/>:new URLSearchParams(location.search).has('baseline')?<Baseline/>:new URLSearchParams(location.search).has('admin')?<CommercialAdminPage kind='bundles'/>:<CreateSalePage/>}</BrowserRouter></HelmetProvider>);
