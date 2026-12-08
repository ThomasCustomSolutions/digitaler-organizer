import type { ComponentProps, ReactNode } from "react";

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonStyles: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-text hover:opacity-90",
  secondary: "bg-surface border border-border text-text hover:bg-surface-2",
  ghost: "text-text hover:bg-surface-2",
  danger: "bg-danger-soft text-danger hover:opacity-80",
};

export function buttonClass(variant: ButtonVariant = "primary", size: "sm" | "md" = "md") {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:opacity-50 disabled:pointer-events-none",
    size === "md" ? "h-10 px-4 text-sm" : "h-8 px-3 text-sm",
    buttonStyles[variant],
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: "sm" | "md" }) {
  return <button className={cn(buttonClass(variant, size), className)} {...props} />;
}

// Fokus als Umriss (outline) statt Schatten-Ring: Der Ring hinterließ bei krummen
// Zoomstufen Streifen an den Feldrändern, wenn man mit Tab weitergesprungen ist.
const fieldClass =
  "w-full rounded-lg border border-border bg-surface px-3 text-text placeholder:text-muted outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent focus:border-accent";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldClass, "h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(fieldClass, "py-2 min-h-24", className)} {...props} />;
}

/** Eigene Darstellung (appearance-none): Native Auswahllisten wurden beim Hover eckig und zeigten Artefakte. */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(fieldClass, "select-field h-10 appearance-none pr-8", className)} {...props} />;
}

export function Field({
  label,
  hint,
  children,
  className,
  extra,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
  /** Zusatz rechts neben der Beschriftung (eigenes Bedienelement, liegt außerhalb des <label>) */
  extra?: ReactNode;
}) {
  const field = (
    <label className={cn("flex flex-col gap-1.5", !extra && className)}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
  if (!extra) return field;
  return (
    <div className={cn("relative", className)}>
      {field}
      <div className="absolute top-0 right-0">{extra}</div>
    </div>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("rounded-xl border border-border bg-surface", className)} {...props} />
  );
}

export function CardHeader({
  title,
  action,
  icon,
}: {
  title: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
      <h2 className="flex items-center gap-2 font-semibold">
        {icon}
        {title}
      </h2>
      {action}
    </div>
  );
}

/**
 * Einheitlicher Seitenkopf: Titel und Beschreibung links, rechts weitere Aktionen
 * und ganz außen der Hauptknopf („Neu …“). So steht „Neu“ auf jeder Seite an derselben Stelle.
 */
export function PageHeader({
  title,
  description,
  action,
  primary,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  primary?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start gap-x-3 gap-y-2">
      {/* Titel nie schmaler als 18rem: viele Aktionsknöpfe rutschen sonst nicht unter den Titel, sondern quetschen ihn */}
      <div className="min-w-[min(100%,18rem)] flex-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {/* Handy: „Neu …“ bleibt rechts neben dem Titel, weitere Aktionen rutschen darunter */}
      {primary && <div className="order-2 shrink-0 sm:order-3">{primary}</div>}
      {action && (
        <div className="order-3 flex w-full flex-wrap items-center gap-2 sm:order-2 sm:w-auto sm:justify-end">
          {action}
        </div>
      )}
    </div>
  );
}

type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

const badgeTones: Record<BadgeTone, string> = {
  neutral: "bg-surface-2 text-muted",
  accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      {icon && <div className="text-muted">{icon}</div>}
      <p className="font-medium">{title}</p>
      {text && <p className="max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
      {children}
    </p>
  );
}
