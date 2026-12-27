import Image from "next/image";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: number;
  className?: string;
  priority?: boolean;
}

/**
 * Renders the Foundry anvil + spark brand mark.
 */
export function BrandLogo({ size = 36, className, priority = false }: BrandLogoProps) {
  return (
    <Image
      src="/logo.png"
      alt="Foundry"
      width={size}
      height={size}
      priority={priority}
      unoptimized
      className={cn(
        "shrink-0 object-cover border border-white/10 shadow-md",
        className
      )}
    />
  );
}
