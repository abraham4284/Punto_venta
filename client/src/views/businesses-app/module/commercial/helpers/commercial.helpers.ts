import Decimal from "decimal.js";
import { z } from "zod";
import { BUSINESS_TIME_ZONE,businessLocalInputToIso,formatCivilDate } from "@/helpers/businessDate";
import { parseMoneyDecimal } from "../../products/helpers/product-pricing.helper";
import type { CommercialDefinition,CommercialFailure,CommercialKind,CommercialState,DefinitionDraft,DefinitionInput,ProductOption } from "../types";
// This provisional delivery intentionally has no commercial POS/activation path.

export const stateLabels:Record<CommercialState,string>={DISABLED:"Borrador / deshabilitado",SCHEDULED:"Programado",ACTIVE:"Vigente",EXPIRED:"Vencido"};
export const modeLabels:Record<string,string>={AUTO_RETAIL:"Suma minorista",AUTO_WHOLESALE:"Suma mayorista",FIXED_PRICE:"Precio fijo",PERCENTAGE:"Porcentaje"};
export const definitionId = (d:CommercialDefinition) => "idBundle" in d?d.idBundle:d.idPromotion;
export const windowState = (d:Pick<CommercialDefinition,"enabled"|"startsAt"|"endsAt">,now=new Date()):CommercialState => !d.enabled?"DISABLED":d.startsAt&&Date.parse(d.startsAt)>now.getTime()?"SCHEDULED":d.endsAt&&Date.parse(d.endsAt)<=now.getTime()?"EXPIRED":"ACTIVE";
export const businessInputFromIso = (value:string|null):string => {
 if(!value)return "";if(formatCivilDate(value.slice(0,10))==="—"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)||Number(value.slice(11,13))>23||Number(value.slice(14,16))>59||Number(value.slice(17,19).replace(/[^0-9].*/,""))>59||!Number.isFinite(Date.parse(value)))throw new Error("Fecha UTC inválida");
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:BUSINESS_TIME_ZONE,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date(value));
 const p=(key:string)=>parts.find(x=>x.type===key)!.value;
 return `${p("year")}-${p("month")}-${p("day")}T${p("hour")}:${p("minute")}:${p("second")}`;
};
export const inclusiveDayEnd = (day:string):string => {if(formatCivilDate(day)==="—")throw new Error("Día calendario inválido");const date=new Date(day+"T00:00:00Z");date.setUTCDate(date.getUTCDate()+1);return businessLocalInputToIso(date.toISOString().slice(0,10)+"T00:00:00");};
export const slugSuggestion = (name:string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,160);
export const draftDefinition = (kind:CommercialKind,definition:CommercialDefinition|null):DefinitionDraft => ({name:definition&&"name" in definition?definition.name:"",slug:definition&&"slug" in definition?definition.slug:"",description:definition&&"description" in definition?definition.description??"":"",imageUrl:definition&&"imageUrl" in definition?definition.imageUrl??"":"",mode:definition?.mode??"FIXED_PRICE",fixedPrice:definition&&"fixedPrice" in definition&&definition.fixedPrice!=null?String(definition.fixedPrice):"",idProduct:definition&&"idProduct" in definition?String(definition.idProduct):"",tier:definition&&"tier" in definition?definition.tier:"RETAIL",value:definition&&"value" in definition?String(definition.value):"",enabled:definition?.enabled??false,published:definition?.published??false,startLocal:businessInputFromIso(definition?.startsAt??null),endLocal:businessInputFromIso(definition?.endsAt??null),inclusiveDay:"",showCountdown:definition?.showCountdown??false,confirmBelowCost:false,components:definition&&"components" in definition?definition.components.map(c=>({...c})):[],...(kind==="product-promotions"&&definition==null?{mode:"FIXED_PRICE" as const}:{})});
const money=z.number().finite().positive("Ingresá un importe mayor a cero").max(9000000000000).multipleOf(0.01,"Usá hasta dos decimales");
const id=z.number().int().positive().max(2147483647);
const window={enabled:z.boolean(),published:z.boolean(),startsAt:z.string().datetime().nullable(),endsAt:z.string().datetime().nullable(),showCountdown:z.boolean(),confirmBelowCost:z.boolean()};
export const bundleInputSchema=z.object({...window,name:z.string().trim().min(2,"Nombre: mínimo 2 caracteres").max(160),slug:z.string().min(1).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/,"Slug: usá minúsculas, números y guiones"),description:z.string().max(2000).nullable(),imageUrl:z.url().max(2048).refine(v=>/^https?:\/\//.test(v),"La imagen debe ser HTTP o HTTPS").nullable(),mode:z.enum(["AUTO_RETAIL","AUTO_WHOLESALE","FIXED_PRICE"]),fixedPrice:money.nullable(),components:z.array(z.object({idProduct:id,quantity:z.number().int().min(1).max(1000000)}).strict()).min(1,"Agregá al menos un componente").max(30)}).strict().superRefine((d,ctx)=>{if((d.mode==="FIXED_PRICE")!==(d.fixedPrice!=null))ctx.addIssue({code:"custom",path:["fixedPrice"],message:"El precio fijo solo corresponde al modo fijo"});if(new Set(d.components.map(c=>c.idProduct)).size!==d.components.length)ctx.addIssue({code:"custom",path:["components"],message:"No repitas componentes"});});
export const promotionInputSchema=z.object({...window,idProduct:id,tier:z.enum(["RETAIL","WHOLESALE"]),mode:z.enum(["FIXED_PRICE","PERCENTAGE"]),value:money}).strict().superRefine((d,ctx)=>{if(d.mode==="PERCENTAGE"&&d.value>=100)ctx.addIssue({code:"custom",path:["value"],message:"El porcentaje debe ser menor a 100"});});
export const buildDefinitionInput = (kind:CommercialKind,d:DefinitionDraft):DefinitionInput => {
 const startsAt=d.startLocal?businessLocalInputToIso(d.startLocal):null,endsAt=d.inclusiveDay?inclusiveDayEnd(d.inclusiveDay):d.endLocal?businessLocalInputToIso(d.endLocal):null;
 if(startsAt&&endsAt&&endsAt<=startsAt)throw new Error("El fin exclusivo debe ser posterior al inicio");if(d.showCountdown&&!endsAt)throw new Error("La cuenta regresiva requiere fecha final");
 const shared={enabled:d.enabled,published:d.published,startsAt,endsAt,showCountdown:d.showCountdown,confirmBelowCost:d.confirmBelowCost};
 const amount=(value:string)=>parseMoneyDecimal(value)?.toNumber()??NaN;
 return kind==="bundles"?bundleInputSchema.parse({...shared,name:d.name,slug:d.slug,description:d.description.trim()||null,imageUrl:d.imageUrl.trim()||null,mode:d.mode,fixedPrice:d.mode==="FIXED_PRICE"?amount(d.fixedPrice):null,components:d.components}):promotionInputSchema.parse({...shared,idProduct:Number(d.idProduct),tier:d.tier,mode:d.mode,value:amount(d.value)});
};
export const commercialFailure = (error:unknown):CommercialFailure => {
 const e=(typeof error==="object"&&error!==null?error:{}) as {response?:{status?:number;data?:{code?:string;errors?:{field:string;message:string}[]}};issues?:{path:PropertyKey[];message:string}[];message?:string};
 const code=e.response?.data?.code??(e.response?.status===403?"FORBIDDEN":"");
 const labels:Record<string,string>={WHOLESALE_REQUIRED:"Este combo requiere condición mayorista. Seleccioná Mayorista para consultar.",DEPOSIT_UNAVAILABLE:"El depósito no está activo o no está disponible para tu negocio.",PRODUCT_UNAVAILABLE:"El producto no está disponible.",FORBIDDEN:"Tu usuario no tiene permiso para esta operación.",PROMOTION_OVERLAP:"Hay otra promoción habilitada para ese producto, condición e intervalo.",BELOW_COST_CONFIRMATION_REQUIRED:"El servidor advierte que la definición queda bajo costo. Revisá y confirmá explícitamente.",PROMOTION_NOT_A_DISCOUNT:"El precio no mejora el maestro vigente de esa condición.",BASE_PRICE_MISSING:"Falta un precio maestro válido para la condición elegida.",BUNDLE_COMPONENT_UNAVAILABLE:"Hay componentes inactivos o incompatibles: solo unidad y venta con stock.",BUNDLE_PRICE_NOT_REPRESENTABLE:"El precio del combo no se puede repartir en importes positivos exactos.",COMMERCIAL_UNIQUE_CONFLICT:"El slug u otra referencia ya está en uso.",NOT_FOUND:"No se encontró la definición.",COMMERCIAL_RETRY_REQUIRED:"Hubo un cambio concurrente. Revisá y reintentá la operación."};
 return {code,message:labels[code]??(e.issues?.length?"Revisá los campos indicados.":!e.response&&error instanceof Error?error.message:"No se pudo completar la operación. Reintentá."),fields:Object.fromEntries(e.issues?e.issues.map(i=>[i.path.join("."),i.message]):(e.response?.data?.errors??[]).map(i=>[i.field,i.message]))};
};
export const estimateDefinition = (kind:CommercialKind,d:DefinitionDraft,products:Map<number,ProductOption>,canCost:boolean,deposit:number|null) => {
 let cost:Decimal|null=null,retail:Decimal|null=null,wholesale:Decimal|null=null,effective:Decimal|null=null,capacity:number|null=null;
 if(kind==="bundles"){
  const entries=d.components.map(c=>({quantity:c.quantity,product:products.get(c.idProduct)}));
  if(entries.length&&entries.every(c=>Number.isSafeInteger(c.quantity)&&c.quantity>0&&c.quantity<=1000000&&c.product?.isActive&&c.product.unitType==="UNIT"&&c.product.saleMode==="stock")){
   retail=entries.reduce((sum,c)=>sum.plus(new Decimal(c.product!.retail).mul(c.quantity)),new Decimal(0));
   if(entries.every(c=>c.product!.wholesale!=null&&c.product!.wholesale!>0))wholesale=entries.reduce((sum,c)=>sum.plus(new Decimal(c.product!.wholesale!).mul(c.quantity)),new Decimal(0));
   if(canCost&&entries.every(c=>c.product!.cost!=null))cost=entries.reduce((sum,c)=>sum.plus(new Decimal(c.product!.cost!).mul(c.quantity)),new Decimal(0));
   if(deposit!=null&&entries.every(c=>c.product!.depositId===deposit&&c.product!.stock!=null))capacity=Math.min(...entries.map(c=>new Decimal(Math.max(0,c.product!.stock!)).div(c.quantity).floor().toNumber()));
  }
  effective=d.mode==="AUTO_RETAIL"?retail:d.mode==="AUTO_WHOLESALE"?wholesale:parseMoneyDecimal(d.fixedPrice);
 }else{
  const p=products.get(Number(d.idProduct));if(p){retail=new Decimal(p.retail);wholesale=p.wholesale==null?null:new Decimal(p.wholesale);if(canCost&&p.cost!=null)cost=new Decimal(p.cost);const base=d.tier==="RETAIL"?retail:wholesale,value=parseMoneyDecimal(d.value);if(base?.gt(0)&&value?.gt(0))effective=d.mode==="PERCENTAGE"&&value.lt(100)?base.mul(new Decimal(100).minus(value)).div(100).toDecimalPlaces(2,Decimal.ROUND_HALF_UP):d.mode==="FIXED_PRICE"?value:null;}
 }
 const n=(v:Decimal|null)=>v?.isFinite()?v.toDecimalPlaces(2,Decimal.ROUND_HALF_UP).toNumber()??null:null;
 const invalidOffer=kind==="product-promotions"&&effective!=null&&(!(d.tier==="RETAIL"?retail:wholesale)||effective.lte(0)||effective.gte((d.tier==="RETAIL"?retail:wholesale)!));
 const profit=!invalidOffer&&effective?.gt(0)&&cost!=null?effective.minus(cost):null;
 const base=kind==="product-promotions"?(d.tier==="RETAIL"?retail:wholesale):null;
 return {retail:n(retail),wholesale:n(wholesale),effective:n(effective),capacity,cost:canCost?n(cost):null,profit:canCost?n(profit):null,margin:canCost&&profit&&effective?.gt(0)?n(profit.div(effective).mul(100)):null,markup:canCost&&profit&&cost?.gt(0)?n(profit.div(cost).mul(100)):null,discountPercentage:base?.gt(0)&&effective?.gt(0)&&effective.lt(base)?n(base.minus(effective).div(base).mul(100)):null,invalidOffer:kind==="product-promotions"&&effective!=null&&(!base||effective.lte(0)||effective.gte(base)),belowCost:canCost&&profit!=null&&profit.lt(0)};
};

export const formatCommercialPercentage = (value:number|null):string => value==null||!Number.isFinite(value)?"No disponible":`${new Intl.NumberFormat("es-AR",{maximumFractionDigits:2}).format(value)}%`;
