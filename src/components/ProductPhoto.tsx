import { Package } from "lucide-react";
import { cn } from "@/lib/utils";

/** A foto do produto, ou um ícone quando ele ainda não tem foto. */
export function ProductPhoto({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  if (src)
    return <img src={src} alt={alt} loading="lazy" className={cn("object-cover", className)} />;
  return (
    <span
      role="img"
      aria-label={`${alt} sem foto`}
      className={cn("grid place-items-center bg-muted", className)}
    >
      <Package className="h-8 w-8 text-muted-foreground" />
    </span>
  );
}
