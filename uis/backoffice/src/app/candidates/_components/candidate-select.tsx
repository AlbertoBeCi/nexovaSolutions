import type { ReactNode, SelectHTMLAttributes } from "react";
import { stageLabels, statusLabels } from "../../../types/candidate";
import type { CandidateStage, CandidateStatus } from "../../../types/candidate";
import { FIELD_BASE_CLASS, LABEL_BASE_CLASS } from "../../_components/ui";

export const STATUS_OPTIONS = Object.entries(statusLabels) as [CandidateStatus, string][];
export const STAGE_OPTIONS = Object.entries(stageLabels) as [CandidateStage, string][];

interface CandidateSelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "children"> {
  id: string;
  label: ReactNode;
  options: readonly (readonly [string, string])[];
  emptyLabel?: string;
  hideLabel?: boolean;
}

/** Selector nativo y etiquetado; conserva los códigos de API solo como valores. */
export function CandidateSelect({
  id,
  label,
  options,
  emptyLabel,
  hideLabel = false,
  className = "",
  ...props
}: CandidateSelectProps) {
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? "sr-only" : `${LABEL_BASE_CLASS} mb-1.5`}>
        {label}
      </label>
      <select
        {...props}
        id={id}
        className={`cursor-pointer ${FIELD_BASE_CLASS} ${className}`.trim()}
      >
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}
