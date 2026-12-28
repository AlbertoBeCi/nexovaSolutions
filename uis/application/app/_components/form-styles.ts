/**
 * NEXOVA SOLUTIONS - app/_components/form-styles.ts
 * Clases compartidas por los formularios de auth y operaciones usando tokens canónicos.
 */

export const FIELD_CLASS =
  "rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/75 transition-colors duration-150 focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-bg-alt disabled:opacity-70";

export const LABEL_CLASS =
  "flex flex-col gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted";

export const PRIMARY_BUTTON_CLASS =
  "inline-flex items-center justify-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors duration-150 hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60";

export const ERROR_CLASS =
  "rounded-md border border-status-err-line bg-status-err-bg px-4 py-3 text-sm text-status-err-ink";

export const SUCCESS_CLASS =
  "rounded-md border border-status-ok-line bg-status-ok-bg px-4 py-3 text-sm text-status-ok-ink";
