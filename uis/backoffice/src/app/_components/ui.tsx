/**
 * NEXOVA SOLUTIONS - _components/ui.tsx
 * Primitivas visuales del sistema "Transatlantic Executive Ledger / Modo Operate".
 * Solo presentación: sin lógica de negocio, llamadas a API ni literales crudos.
 */

import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-55";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-accent-ink hover:bg-accent-strong",
  secondary: "border border-line bg-surface text-ink hover:border-accent hover:bg-accent-soft",
  ghost: "text-muted hover:bg-bg-alt hover:text-ink",
  danger:
    "border border-status-err-line bg-status-err-bg text-status-err-ink hover:brightness-95 dark:hover:brightness-110",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2 text-sm",
};

export function buttonStyles(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className = ""
): string {
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`.trim();
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonStyles(variant, size, className)}
      {...props}
    />
  );
}

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "border-line bg-bg-alt text-muted",
  accent: "border-status-ok-line bg-accent-soft text-accent",
  success: "border-status-ok-line bg-status-ok-bg text-status-ok-ink",
  warning: "border-status-warn-line bg-status-warn-bg text-status-warn-ink",
  danger: "border-status-err-line bg-status-err-bg text-status-err-ink",
  info: "border-status-info-line bg-status-info-bg text-status-info-ink",
};

export function Badge({
  tone = "neutral",
  mono = false,
  className = "",
  children,
}: {
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-0.5 leading-snug font-medium ${
        mono ? "font-mono text-[11px] uppercase tracking-[0.08em]" : "text-xs"
      } ${BADGE_TONES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

export function SectionKicker({
  index,
  className = "",
  children,
}: {
  index?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <p
      className={`flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted ${className}`.trim()}
    >
      {index ? (
        <span className="shrink-0 whitespace-nowrap text-accent tabular-nums" aria-hidden="true">
          {index}
        </span>
      ) : null}
      <span>{children}</span>
    </p>
  );
}

export function PageHeader({
  kicker,
  index,
  title,
  description,
  actions,
  className = "",
}: {
  kicker?: string;
  index?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={`flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between ${className}`.trim()}
    >
      <div className="min-w-0 space-y-1.5">
        {kicker ? <SectionKicker index={index}>{kicker}</SectionKicker> : null}
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.75rem]">
          {title}
        </h1>
        {description ? <p className="max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

const CARD_PADDING = {
  none: "",
  sm: "p-4",
  md: "p-5",
  lg: "p-6 sm:p-8",
} as const;

export function Card({
  padding = "md",
  subtle = false,
  className = "",
  children,
}: {
  padding?: keyof typeof CARD_PADDING;
  subtle?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-md border border-line ${
        subtle ? "bg-bg-alt/60" : "bg-surface"
      } ${CARD_PADDING[padding]} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export function ResponsiveTable({
  captionId,
  caption,
  children,
  className = "",
}: {
  captionId: string;
  caption: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className={`nexova-table-wrapper rounded-md border border-line bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className}`.trim()}
    >
      <table className="nexova-table-stack w-full border-collapse text-left text-sm">
        <caption id={captionId} className="sr-only">
          {caption}
        </caption>
        {children}
      </table>
    </div>
  );
}

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-sm bg-bg-alt ${className}`.trim()}
    />
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 4,
  label = "Cargando datos…",
}: {
  rows?: number;
  columns?: number;
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-md border border-line bg-surface p-4"
    >
      <span className="sr-only">{label}</span>
      <div className="space-y-3">
        <Skeleton className="h-4 w-1/3" />
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="grid gap-3 border-t border-line pt-3"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((__, colIdx) => (
              <Skeleton
                key={colIdx}
                className={colIdx === 0 ? "h-4 w-4/5" : "h-4 w-3/5"}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  kicker = "Sin registros",
  title,
  description,
  action,
  className = "",
}: {
  kicker?: string;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-start gap-3 rounded-md border border-dashed border-line bg-surface p-6 sm:p-8 ${className}`.trim()}
    >
      <SectionKicker>{kicker}</SectionKicker>
      <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
      <p className="max-w-lg text-sm text-muted">{description}</p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "No se pudo completar la operación",
  message,
  onRetry,
  retryLabel = "Reintentar",
  className = "",
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-start gap-3 rounded-md border border-status-err-line bg-status-err-bg p-5 text-status-err-ink sm:flex-row sm:items-center sm:justify-between ${className}`.trim()}
    >
      <div className="space-y-1">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em]">
          Error
        </p>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-sm opacity-90">{message}</p>
      </div>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0">
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function SuccessBanner({
  message,
  className = "",
}: {
  message: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-md border border-status-ok-line bg-status-ok-bg px-4 py-3 text-sm font-medium text-status-ok-ink ${className}`.trim()}
    >
      {message}
    </div>
  );
}

export const FIELD_BASE_CLASS =
  "w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/75 transition-colors duration-150 focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-bg-alt disabled:opacity-70";

export const LABEL_BASE_CLASS =
  "flex flex-col gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted";

export const TABLE_HEAD_CELL_CLASS =
  "border-b border-line bg-bg-alt/75 px-3 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted whitespace-nowrap";

export const TABLE_CELL_CLASS = "border-b border-line px-3 py-3 text-sm text-ink";

export const TABLE_NUM_CELL_CLASS =
  "border-b border-line px-3 py-3 text-right font-mono text-sm text-ink tabular-nums whitespace-nowrap";
