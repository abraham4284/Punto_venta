import { useState } from "react";
import { Package } from "lucide-react";

export const RestockPhoto = ({ imageUrl }: { imageUrl: string | null; }) => {
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid size-14 shrink-0 place-content-center overflow-hidden rounded border bg-white">
      {imageUrl && !failed ? (
        <img src={imageUrl} alt="" className="size-14 object-contain" onError={() => setFailed(true)} />
      ) : <Package aria-hidden="true" className="size-6 text-muted-foreground" />}
    </div>
  );
};
