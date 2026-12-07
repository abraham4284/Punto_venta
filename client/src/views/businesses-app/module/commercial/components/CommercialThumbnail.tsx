import { useState } from "react";
import { Package } from "lucide-react";
type Props = {
    imageUrl?: string | null;
    name: string;
    className?: string;
};
const ThumbnailImage = ({ imageUrl, name, className = "size-14" }: Props) => {
    const [failed, setFailed] = useState(false);
    return <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/30 ${className}`}>
 {imageUrl && !failed ? <img src={imageUrl} alt={name} loading="lazy" className="size-full object-contain" onError={() => setFailed(true)}/> : <span role="img" aria-label={`Sin imagen de ${name}`} className="flex flex-col items-center gap-0.5 text-muted-foreground"><Package aria-hidden className="size-5"/><span className="text-[9px]">Sin imagen</span></span>}
 </span>;
};
export const CommercialThumbnail = (props: Props) => <ThumbnailImage key={props.imageUrl ?? "empty"} {...props}/>;
