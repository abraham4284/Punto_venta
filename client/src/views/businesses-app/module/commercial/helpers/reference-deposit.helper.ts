import type {DepositResponse} from "../../deposits/types/deposits.types";
export const referenceDeposit=(deposits:DepositResponse[],saved?:number|null)=>{const active=deposits.filter(d=>d.isActive);return active.find(d=>d.idDeposit===saved)??active.find(d=>d.isDefault)??(active.length===1?active[0]:null);};
