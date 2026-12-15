import {budgetMath} from "./purchase-math.helper";
import {formatCurrency} from "@/helpers/formatCurrency";
export const approveBudget=(budget:string,total:number,required=true)=>{const b=budgetMath(budget,total);if(b.budget===null){if(required)throw Error('Definí un presupuesto positivo válido antes de emitir o transferir.');return true;}return b.excess===0||window.confirm(`Presupuesto: ${formatCurrency(b.budget)}. Total: ${formatCurrency(total)}. Exceso: ${formatCurrency(b.excess)}. ¿Autorizás continuar con estos importes?`);};
