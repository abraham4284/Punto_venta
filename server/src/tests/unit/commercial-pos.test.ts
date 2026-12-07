import {describe,it,expect} from "vitest";
import {resolve} from "@/modules/businesses-app/commercial/helpers/pricing.js";
import {posTier} from "@/modules/businesses-app/commercial/helpers/pos-pricing.js";
import {quoteSchema} from "@/modules/businesses-app/commercial/validations/commercial.validations.js";
import type {Product,Promotion} from "@/modules/businesses-app/commercial/types/index.js";
const p:Product={idProduct:1,name:'Test',slug:'test',imageUrl:null,retail:17000,wholesale:14000,cost:1000,unitType:'UNIT',saleMode:'STOCK',active:true,categoryActive:true};
const line={kind:'PRODUCT' as const,id:1,quantity:1,mode:'AUTO' as const,discount:0};
const now=new Date('2026-12-06T20:00:00Z');
const offer:Promotion={idPromotion:1,idProduct:1,tier:'RETAIL',mode:'FIXED_PRICE',value:9000,revision:1,enabled:true,published:false,startsAt:null,endsAt:null,showCountdown:false};
describe('F2.2 economics',()=>{
 it('global is applied to net after explicit line percent',()=>{const q=resolve([line],new Map([[1,p]]),[],new Map(),'RETAIL',now,{percentages:[10],globalPercent:10});expect(q).toMatchObject({subtotal:17000,discountTotal:3230,total:13770});expect(q.breakdown?.[0]).toMatchObject({lineDiscountAmount:1700,globalDiscountAmount:1530});});
 it('internal promotion permits explicit extra percent but excludes global',()=>{const q=resolve([line],new Map([[1,{...p,retail:10000}]]),[offer],new Map(),'RETAIL',now,{percentages:[5],globalPercent:10});expect(q).toMatchObject({subtotal:9000,discountTotal:450,total:8550});expect(q.lines[0].commercialSnapshot.origin).toBe('PROMOTION');expect(q.breakdown?.[0].promotionSavings).toBe(1000);});
 it('v1 still rejects promotion stacking',()=>expect(()=>resolve([{...line,discount:1}],new Map([[1,p]]),[offer],new Map(),'RETAIL',now)).toThrow('DISCOUNT_STACKING_FORBIDDEN'));
 it('manual stays explicit even equal to master',()=>{const q=resolve([{...line,mode:'MANUAL',manualUnitPrice:17000}],new Map([[1,p]]),[offer],new Map(),'RETAIL',now,{percentages:[10],globalPercent:10});expect(q.total).toBe(13770);expect(q.lines[0].commercialSnapshot.origin).toBe('MANUAL');});
 it('rounds each fractional physical gross independently',()=>{const q=resolve([{...line,quantity:0.03},{...line,id:2,quantity:0.03}],new Map([[1,{...p,unitType:'KG',retail:0.5}],[2,{...p,idProduct:2,unitType:'KG',retail:0.5}]]),[],new Map(),'RETAIL',now,{percentages:[0,0],globalPercent:0});expect(q.subtotal).toBe(0.04);expect(q.lines.map(l=>l.total)).toEqual([0.02,0.02]);});
 it.each([-1,100.01,Infinity,NaN,0.001])('rejects invalid percentage %s',value=>expect(quoteSchema.safeParse({pricingVersion:2,idDeposit:1,globalDiscountPercent:value,items:[{kind:'PRODUCT',id:1,quantity:1}]}).success).toBe(false));
 it('v2 rejects monetary v1 discount and bundle extra percent',()=>{for(const item of [{kind:'PRODUCT',id:1,quantity:1,discount:3},{kind:'BUNDLE',id:1,quantity:1,lineDiscountPercent:1}])expect(quoteSchema.safeParse({pricingVersion:2,idDeposit:1,items:[item]}).success).toBe(false);});
 it.each([null,{tier:'RETAIL' as const,active:true}])('resolves physical quantity policy authoritatively %j',customer=>expect(posTier({enabled:true,type:'QUANTITY',minimumAmount:null,minimumQuantity:3},customer,[{idProduct:1,quantity:3}],new Map([[1,p]]))).toBe(customer?'WHOLESALE':'RETAIL'));
 it('AMOUNT uses master and includes all physical demand',()=>expect(posTier({enabled:true,type:'AMOUNT',minimumAmount:42000,minimumQuantity:null},{tier:'RETAIL',active:true},[{idProduct:1,quantity:3}],new Map([[1,p]]))).toBe('WHOLESALE'));
 it('v2 rejects duplicate intents without changing v1',()=>{const items=[{kind:'PRODUCT',id:1,quantity:1},{kind:'PRODUCT',id:1,quantity:1}];expect(quoteSchema.safeParse({pricingVersion:2,idDeposit:1,items}).success).toBe(false);expect(quoteSchema.safeParse({idDeposit:1,items}).success).toBe(true);});

});
