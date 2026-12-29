import Image from "next/image";

/** Brand mark (intertwined hearts) — used in headers, loading, favicon contexts. */
export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <Image
      src="/assets/brand/mark.svg"
      alt="LUVIA"
      width={size}
      height={size}
      priority
    />
  );
}

/** Full horizontal wordmark for headers and auth screens. */
export function BrandWordmark({ className = "" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG wordmark with live text
    <img
      src="/assets/brand/logo.svg"
      alt="LUVIA — a little world for two"
      className={className}
    />
  );
}
