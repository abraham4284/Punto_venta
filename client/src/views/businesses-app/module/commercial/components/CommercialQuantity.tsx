import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
type Props = {
    id: string;
    name: string;
    value: number;
    onChange: (value: number) => void;
    disabled?: boolean;
    min?: number;
    max?: number;
    step?: number;
};
export const CommercialQuantity = ({ id, name, value, onChange, disabled, min = 1, max = 1000000, step = 1 }: Props) => <div className="grid gap-1.5"><Label htmlFor={id} className="text-xs">Cantidad</Label><div className="flex w-fit max-w-full items-center gap-1"><Button type="button" variant="outline" size="icon" aria-label={`Restar cantidad de ${name}`} disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, Number((value - step).toFixed(2))))}><Minus className="size-3.5"/></Button><Input id={id} aria-label={`Cantidad de ${name}`} className="w-20 min-w-0 text-center" type="number" min={min} max={max} step={step} value={value} disabled={disabled} onChange={e => onChange(Number(e.target.value))}/><Button type="button" variant="outline" size="icon" aria-label={`Sumar cantidad de ${name}`} disabled={disabled || value >= max} onClick={() => onChange(Math.min(max, Number((value + step).toFixed(2))))}><Plus className="size-3.5"/></Button></div></div>;
