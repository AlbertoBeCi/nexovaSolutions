/**
 * NEXOVA SOLUTIONS - candidates/_components/candidate-fields.tsx
 * Formulario reutilizable de datos de candidato, compartido por alta y edición.
 */

"use client";

import type { ChangeEvent } from "react";
import type { CandidateInput } from "../../../services/api";
import { FIELD_BASE_CLASS, LABEL_BASE_CLASS } from "../../_components/ui";

export interface CandidateFieldsValue {
  name: string;
  email: string;
  phone: string;
  position: string;
  linkedinUrl: string;
  resumeUrl: string;
  yearsOfExperience: string;
}

export const EMPTY_CANDIDATE_FIELDS: CandidateFieldsValue = {
  name: "",
  email: "",
  phone: "",
  position: "",
  linkedinUrl: "",
  resumeUrl: "",
  yearsOfExperience: "",
};

export function toCandidateInput(fields: CandidateFieldsValue): CandidateInput {
  return {
    name: fields.name.trim(),
    email: fields.email.trim(),
    phone: fields.phone.trim(),
    position: fields.position.trim(),
    linkedinUrl: fields.linkedinUrl.trim() === "" ? null : fields.linkedinUrl.trim(),
    resumeUrl: fields.resumeUrl.trim() === "" ? null : fields.resumeUrl.trim(),
    yearsOfExperience: Number(fields.yearsOfExperience),
  };
}

interface CandidateFieldsProps {
  value: CandidateFieldsValue;
  onChange: (value: CandidateFieldsValue) => void;
  disabled?: boolean;
}

export function CandidateFields({ value, onChange, disabled = false }: CandidateFieldsProps) {
  function handleChange(field: keyof CandidateFieldsValue) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      onChange({ ...value, [field]: event.target.value });
    };
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="candidate-name" className={`${LABEL_BASE_CLASS} mb-1.5`}>
          Nombre completo
        </label>
        <input
          id="candidate-name"
          type="text"
          value={value.name}
          onChange={handleChange("name")}
          required
          disabled={disabled}
          className={FIELD_BASE_CLASS}
        />
      </div>

      <div>
        <label htmlFor="candidate-email" className={`${LABEL_BASE_CLASS} mb-1.5`}>
          Email
        </label>
        <input
          id="candidate-email"
          type="email"
          value={value.email}
          onChange={handleChange("email")}
          required
          disabled={disabled}
          className={FIELD_BASE_CLASS}
        />
      </div>

      <div>
        <label htmlFor="candidate-phone" className={`${LABEL_BASE_CLASS} mb-1.5`}>
          Teléfono
        </label>
        <input
          id="candidate-phone"
          type="tel"
          value={value.phone}
          onChange={handleChange("phone")}
          required
          disabled={disabled}
          className={`${FIELD_BASE_CLASS} font-mono tabular-nums`}
        />
      </div>

      <div>
        <label htmlFor="candidate-position" className={`${LABEL_BASE_CLASS} mb-1.5`}>
          Puesto
        </label>
        <input
          id="candidate-position"
          type="text"
          value={value.position}
          onChange={handleChange("position")}
          required
          disabled={disabled}
          className={FIELD_BASE_CLASS}
        />
      </div>

      <div>
        <label htmlFor="candidate-linkedinUrl" className={`${LABEL_BASE_CLASS} mb-1.5`}>
          LinkedIn
        </label>
        <input
          id="candidate-linkedinUrl"
          type="url"
          value={value.linkedinUrl}
          onChange={handleChange("linkedinUrl")}
          placeholder="https://linkedin.com/in/..."
          disabled={disabled}
          className={FIELD_BASE_CLASS}
        />
      </div>

      <div>
        <label htmlFor="candidate-resumeUrl" className={`${LABEL_BASE_CLASS} mb-1.5`}>
          CV (URL)
        </label>
        <input
          id="candidate-resumeUrl"
          type="url"
          value={value.resumeUrl}
          onChange={handleChange("resumeUrl")}
          placeholder="https://..."
          disabled={disabled}
          className={FIELD_BASE_CLASS}
        />
      </div>

      <div>
        <label htmlFor="candidate-yearsOfExperience" className={`${LABEL_BASE_CLASS} mb-1.5`}>
          Años de experiencia
        </label>
        <input
          id="candidate-yearsOfExperience"
          type="number"
          min={0}
          step={1}
          value={value.yearsOfExperience}
          onChange={handleChange("yearsOfExperience")}
          required
          disabled={disabled}
          className={`${FIELD_BASE_CLASS} font-mono tabular-nums`}
        />
      </div>
    </div>
  );
}
