import { cn } from "@/lib/utils";

// Long logo: "Ready" text with the Q brand icon just next to it (reads "ReadyQ").
// `suffix` renders muted context text after the logo (e.g. Canteen / Admin).
// With `iconOnly`, renders just the Q icon (auth pages).
export default function BrandLogo({
  suffix,
  iconOnly = false,
  className,
  iconClassName = "h-9 w-9",
  textClassName = "text-xl",
}) {
  if (iconOnly) {
    return (
      <img
        src="/brand-icon.svg"
        alt="ReadyQ logo"
        className={cn("object-contain", iconClassName, className)}
      />
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <span className={cn("font-extrabold tracking-tight", textClassName)}>Ready</span>
      <img src="/brand-icon.svg" alt="" aria-hidden="true" className={cn("object-contain", iconClassName)} />
      {suffix && (
        <span className="ml-1 text-sm font-semibold text-muted-foreground">{suffix}</span>
      )}
    </span>
  );
}
