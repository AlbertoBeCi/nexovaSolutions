/**
 * NEXOVA SOLUTIONS - website/_components/talent-form.tsx
 * Formulario editorial de registro de talento en 3 pasos.
 * Los mensajes de error y de éxito son LITERALES de CONTEXT.md.
 * Solo presentación: mantiene la validación y lógica de pasos intactas.
 */

"use client";

import { useMemo, useRef, useState } from "react";
import type { ChangeEvent, FocusEvent } from "react";
import {
  AVAILABILITY_OPTIONS,
  COMMENTS_MAX,
  COUNTRY_OPTIONS,
  EMPTY_TALENT_VALUES,
  ENGLISH_OPTIONS,
  SECTOR_OPTIONS,
  STEP_FIELDS,
  STEP_LABELS,
  validateTalent,
  type TalentErrors,
  type TalentField,
  type TalentValues,
} from "@/lib/talent-validation";
import { buttonStyles, FIELD_BASE_CLASS, LABEL_BASE_CLASS } from "./ui";

const ERROR_INPUT_CLASS =
  "border-status-err-line focus-visible:border-status-err-ink focus-visible:outline-status-err-ink";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="status" className="mt-1.5 text-xs font-medium text-status-err-ink">
      {message}
    </p>
  );
}

export function TalentForm() {
  const [values, setValues] = useState<TalentValues>({ ...EMPTY_TALENT_VALUES });
  const [touched, setTouched] = useState<Set<TalentField>>(new Set());
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [step, setStep] = useState(0);

  const formRef = useRef<HTMLFormElement>(null);
  const successRef = useRef<HTMLDivElement>(null);

  const errors: TalentErrors = useMemo(() => validateTalent(values), [values]);

  const visibleFields: TalentField[] = submitAttempted
    ? (Object.keys(EMPTY_TALENT_VALUES) as TalentField[])
    : (Object.keys(EMPTY_TALENT_VALUES) as TalentField[]).filter((f) => touched.has(f));
  const summaryMessages = visibleFields.map((f) => errors[f]).filter(Boolean) as string[];

  function shownError(field: TalentField): string | undefined {
    return touched.has(field) || submitAttempted ? errors[field] : undefined;
  }

  function focusField(field: TalentField) {
    const el = formRef.current?.querySelector<HTMLElement>(`[name="${field}"]`);
    el?.focus();
  }

  function setValue(field: TalentField, value: string | boolean) {
    setValues((prev) => ({ ...prev, [field]: value }));
  }

  function markTouched(field: TalentField) {
    setTouched((prev) => (prev.has(field) ? prev : new Set(prev).add(field)));
  }

  function handleChange(
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const target = e.target;
    const field = target.name as TalentField;
    const value =
      target instanceof HTMLInputElement && target.type === "checkbox"
        ? target.checked
        : target.value;
    setValue(field, value);

    const discrete =
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLInputElement &&
        (target.type === "checkbox" || target.type === "radio"));
    if (discrete) markTouched(field);
  }

  function handleBlur(e: FocusEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    markTouched(e.target.name as TalentField);
  }

  function goToStep(index: number) {
    const clamped = Math.max(0, Math.min(index, STEP_FIELDS.length - 1));
    setStep(clamped);
  }

  function handleNext() {
    const fields = STEP_FIELDS[step];
    setTouched((prev) => {
      const next = new Set(prev);
      fields.forEach((f) => next.add(f));
      return next;
    });
    const firstInvalid = fields.find((f) => errors[f]);
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }
    goToStep(step + 1);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitAttempted(true);
    const allFields = Object.keys(EMPTY_TALENT_VALUES) as TalentField[];
    setTouched(new Set(allFields));

    const firstInvalid = allFields.find((f) => errors[f]);
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }
    setSubmitted(true);
    requestAnimationFrame(() => successRef.current?.focus());
  }

  function handleClear() {
    setValues({ ...EMPTY_TALENT_VALUES });
    setTouched(new Set());
    setSubmitAttempted(false);
    setStep(0);
  }

  if (submitted) {
    return (
      <div
        ref={successRef}
        role="status"
        tabIndex={-1}
        className="grid gap-4 rounded-md border border-status-ok-line bg-status-ok-bg p-6 text-status-ok-ink sm:p-8"
      >
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em]">
          Solicitud registrada
        </p>
        <p className="m-0 font-display text-xl font-bold">¡Gracias por tu interés en Nexova!</p>
        <p className="m-0 text-sm leading-relaxed opacity-95">
          Hemos recibido tu información. Nuestro equipo de selección la revisará y te contactaremos
          en caso de que tu perfil encaje con alguna de nuestras oportunidades actuales o futuras.
        </p>
        <p className="m-0 text-sm leading-relaxed opacity-95">
          Mientras tanto, síguenos en{" "}
          <a
            href="https://linkedin.com/company/nexova"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline underline-offset-4 hover:opacity-80"
          >
            LinkedIn
          </a>{" "}
          para estar al día de nuestras vacantes y contenido sobre desarrollo profesional.
        </p>
        <button
          type="button"
          onClick={() => {
            handleClear();
            setSubmitted(false);
          }}
          className={buttonStyles("secondary", "sm", "mt-1 justify-self-start")}
        >
          Enviar otra solicitud
        </button>
      </div>
    );
  }

  const isLastStep = step === STEP_FIELDS.length - 1;
  const commentsCount = values.comments.length;

  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface">
      {/* Indicador editorial de progreso en 3 pasos */}
      <div className="border-b border-line bg-bg-alt/55 px-5 py-5 sm:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-ink">Solicitud de candidatura</h2>
          <span
            className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-accent tabular-nums"
            aria-live="polite"
          >
            Paso {step + 1} de {STEP_FIELDS.length}
          </span>
        </div>

        <ol className="mt-4 grid grid-cols-3 gap-2 sm:gap-3" aria-label="Progreso del formulario">
          {STEP_FIELDS.map((_, i) => {
            const active = i === step;
            const completed = i < step;
            return (
              <li key={i} className="min-w-0">
                <div
                  className={`mb-2 h-1 rounded-full transition-colors duration-150 ${
                    completed || active ? "bg-accent" : "bg-line"
                  }`}
                  aria-hidden="true"
                />
                {completed ? (
                  <button
                    type="button"
                    onClick={() => goToStep(i)}
                    className="flex w-full min-w-0 items-baseline gap-1.5 text-left transition-colors duration-150 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <span className="font-mono text-[10px] font-semibold text-accent tabular-nums">
                      0{i + 1}
                    </span>
                    <span className="truncate text-xs font-medium text-ink">{STEP_LABELS[i]}</span>
                  </button>
                ) : (
                  <div className="flex min-w-0 items-baseline gap-1.5">
                    <span
                      className={`font-mono text-[10px] font-semibold tabular-nums ${
                        active ? "text-accent" : "text-muted"
                      }`}
                    >
                      0{i + 1}
                    </span>
                    <span
                      className={`truncate text-xs ${
                        active ? "font-semibold text-ink" : "text-muted"
                      }`}
                    >
                      {STEP_LABELS[i]}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="px-5 py-7 sm:px-8">
        {summaryMessages.length > 0 && (
          <div
            className="mb-6 rounded-md border border-status-err-line bg-status-err-bg p-4 text-sm text-status-err-ink"
            role="alert"
            aria-live="assertive"
          >
            <p className="font-semibold">Por favor, corrige los errores antes de continuar:</p>
            <ul className="mt-2 list-inside list-disc space-y-1 text-xs opacity-95">
              {summaryMessages.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        <form ref={formRef} onSubmit={handleSubmit} noValidate>
          {/* Paso 1 */}
          <div className={step === 0 ? "space-y-5" : "hidden"}>
            <div className="border-b border-line pb-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent tabular-nums">
                01
              </p>
              <h3 className="mt-0.5 font-display text-lg font-bold text-ink">Datos de contacto</h3>
            </div>

            <div>
              <label htmlFor="fullName" className={LABEL_BASE_CLASS}>
                <span>
                  Nombre completo <span className="text-status-err-ink">*</span>
                </span>
              </label>
              <input
                type="text"
                id="fullName"
                name="fullName"
                value={values.fullName}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-required="true"
                aria-invalid={Boolean(shownError("fullName"))}
                aria-describedby="fullNameError"
                placeholder="Ej. Carlos Mendoza"
                className={`mt-1.5 ${FIELD_BASE_CLASS} ${
                  shownError("fullName") ? ERROR_INPUT_CLASS : ""
                }`}
              />
              <FieldError id="fullNameError" message={shownError("fullName")} />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="email" className={LABEL_BASE_CLASS}>
                  <span>
                    Correo electrónico <span className="text-status-err-ink">*</span>
                  </span>
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={values.email}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-required="true"
                  aria-invalid={Boolean(shownError("email"))}
                  aria-describedby="emailError"
                  placeholder="nombre@empresa.com"
                  className={`mt-1.5 ${FIELD_BASE_CLASS} ${
                    shownError("email") ? ERROR_INPUT_CLASS : ""
                  }`}
                />
                <FieldError id="emailError" message={shownError("email")} />
              </div>

              <div>
                <label htmlFor="phone" className={LABEL_BASE_CLASS}>
                  <span>
                    Teléfono <span className="text-status-err-ink">*</span>
                  </span>
                </label>
                <input
                  type="tel"
                  id="phone"
                  name="phone"
                  value={values.phone}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-required="true"
                  aria-invalid={Boolean(shownError("phone"))}
                  aria-describedby="phoneError"
                  placeholder="+34 612 345 678"
                  className={`mt-1.5 ${FIELD_BASE_CLASS} font-mono tabular-nums ${
                    shownError("phone") ? ERROR_INPUT_CLASS : ""
                  }`}
                />
                <FieldError id="phoneError" message={shownError("phone")} />
              </div>
            </div>

            <div>
              <label htmlFor="country" className={LABEL_BASE_CLASS}>
                <span>
                  País de residencia <span className="text-status-err-ink">*</span>
                </span>
              </label>
              <select
                id="country"
                name="country"
                value={values.country}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-required="true"
                aria-invalid={Boolean(shownError("country"))}
                aria-describedby="countryError"
                className={`mt-1.5 cursor-pointer ${FIELD_BASE_CLASS} ${
                  shownError("country") ? ERROR_INPUT_CLASS : ""
                }`}
              >
                <option value="" disabled hidden>
                  Seleccione su país...
                </option>
                {COUNTRY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <FieldError id="countryError" message={shownError("country")} />
            </div>
          </div>

          {/* Paso 2 */}
          <div className={step === 1 ? "space-y-5" : "hidden"}>
            <div className="border-b border-line pb-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent tabular-nums">
                02
              </p>
              <h3 className="mt-0.5 font-display text-lg font-bold text-ink">Perfil profesional</h3>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="yearsExperience" className={LABEL_BASE_CLASS}>
                  <span>
                    Años de experiencia <span className="text-status-err-ink">*</span>
                  </span>
                </label>
                <input
                  type="number"
                  id="yearsExperience"
                  name="yearsExperience"
                  min={0}
                  max={50}
                  value={values.yearsExperience}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-required="true"
                  aria-invalid={Boolean(shownError("yearsExperience"))}
                  aria-describedby="yearsExperienceError"
                  placeholder="Ej. 5"
                  className={`mt-1.5 ${FIELD_BASE_CLASS} font-mono tabular-nums ${
                    shownError("yearsExperience") ? ERROR_INPUT_CLASS : ""
                  }`}
                />
                <FieldError id="yearsExperienceError" message={shownError("yearsExperience")} />
              </div>

              <div>
                <label htmlFor="englishLevel" className={LABEL_BASE_CLASS}>
                  <span>
                    Nivel de inglés <span className="text-status-err-ink">*</span>
                  </span>
                </label>
                <select
                  id="englishLevel"
                  name="englishLevel"
                  value={values.englishLevel}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-required="true"
                  aria-invalid={Boolean(shownError("englishLevel"))}
                  aria-describedby="englishLevelError"
                  className={`mt-1.5 cursor-pointer ${FIELD_BASE_CLASS} ${
                    shownError("englishLevel") ? ERROR_INPUT_CLASS : ""
                  }`}
                >
                  <option value="" disabled hidden>
                    Seleccione su nivel...
                  </option>
                  {ENGLISH_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <FieldError id="englishLevelError" message={shownError("englishLevel")} />
              </div>
            </div>

            <div>
              <label htmlFor="sector" className={LABEL_BASE_CLASS}>
                <span>
                  Sector de interés <span className="text-status-err-ink">*</span>
                </span>
              </label>
              <select
                id="sector"
                name="sector"
                value={values.sector}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-required="true"
                aria-invalid={Boolean(shownError("sector"))}
                aria-describedby="sectorError"
                className={`mt-1.5 cursor-pointer ${FIELD_BASE_CLASS} ${
                  shownError("sector") ? ERROR_INPUT_CLASS : ""
                }`}
              >
                <option value="" disabled hidden>
                  Seleccione un sector...
                </option>
                {SECTOR_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <FieldError id="sectorError" message={shownError("sector")} />
            </div>

            <div>
              <fieldset
                className={`rounded-md border px-4 py-3.5 ${
                  shownError("availability") ? "border-status-err-line" : "border-line"
                }`}
                aria-describedby="availabilityError"
              >
                <legend className="px-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
                  Disponibilidad <span className="text-status-err-ink">*</span>
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {AVAILABILITY_OPTIONS.map((o) => {
                    const checked = values.availability === o.value;
                    return (
                      <label
                        key={o.value}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors duration-150 ${
                          checked
                            ? "border-accent bg-accent-soft font-medium text-ink"
                            : "border-line bg-bg text-ink hover:border-accent/60"
                        }`}
                      >
                        <input
                          type="radio"
                          name="availability"
                          value={o.value}
                          checked={checked}
                          onChange={handleChange}
                          className="cursor-pointer accent-accent"
                        />
                        {o.label}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <FieldError id="availabilityError" message={shownError("availability")} />
            </div>

            <div>
              <label htmlFor="linkedin" className={LABEL_BASE_CLASS}>
                <span>LinkedIn (URL del perfil)</span>
              </label>
              <input
                type="url"
                id="linkedin"
                name="linkedin"
                value={values.linkedin}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-invalid={Boolean(shownError("linkedin"))}
                aria-describedby="linkedinError"
                placeholder="https://www.linkedin.com/in/tu-perfil"
                className={`mt-1.5 ${FIELD_BASE_CLASS} ${
                  shownError("linkedin") ? ERROR_INPUT_CLASS : ""
                }`}
              />
              <FieldError id="linkedinError" message={shownError("linkedin")} />
            </div>
          </div>

          {/* Paso 3 */}
          <div className={step === 2 ? "space-y-5" : "hidden"}>
            <div className="border-b border-line pb-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent tabular-nums">
                03
              </p>
              <h3 className="mt-0.5 font-display text-lg font-bold text-ink">
                Confirmación y envío
              </h3>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="comments" className={LABEL_BASE_CLASS}>
                  <span>Comentarios adicionales</span>
                </label>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    commentsCount >= COMMENTS_MAX - 50 ? "font-semibold text-status-warn-ink" : "text-muted"
                  }`}
                  aria-live="polite"
                >
                  {commentsCount}/{COMMENTS_MAX}
                </span>
              </div>
              <textarea
                id="comments"
                name="comments"
                rows={4}
                maxLength={COMMENTS_MAX}
                value={values.comments}
                onChange={handleChange}
                onBlur={handleBlur}
                aria-describedby="commentsError"
                placeholder="Cuéntanos algo más sobre tu perfil (máx. 500 caracteres)..."
                className={`${FIELD_BASE_CLASS} resize-y ${
                  shownError("comments") ? ERROR_INPUT_CLASS : ""
                }`}
              />
              <FieldError id="commentsError" message={shownError("comments")} />
            </div>

            <div className="rounded-md border border-line bg-bg-alt/55 p-4">
              <div className="flex items-start gap-3">
                <input
                  id="terms"
                  name="terms"
                  type="checkbox"
                  checked={values.terms}
                  onChange={handleChange}
                  aria-required="true"
                  aria-invalid={Boolean(shownError("terms"))}
                  aria-describedby="termsError"
                  className="mt-0.5 h-4 w-4 cursor-pointer accent-accent"
                />
                <div className="text-sm">
                  <label htmlFor="terms" className="cursor-pointer leading-relaxed text-ink">
                    Acepto política de datos para la evaluación operativa entre las sedes de
                    Valencia y Miami. <span className="text-status-err-ink">*</span>
                  </label>
                  <FieldError id="termsError" message={shownError("terms")} />
                </div>
              </div>
            </div>
          </div>

          {/* Navegación */}
          <div className="mt-8 flex flex-col gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={handleClear}
              className="self-start rounded-sm text-xs font-medium text-muted underline underline-offset-4 transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:self-auto"
            >
              Limpiar formulario
            </button>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => goToStep(step - 1)}
                  className={buttonStyles("secondary", "md", "px-5 py-2.5")}
                >
                  Atrás
                </button>
              )}
              {!isLastStep && (
                <button
                  type="button"
                  onClick={handleNext}
                  className={buttonStyles("primary", "md", "px-6 py-2.5")}
                >
                  Siguiente
                </button>
              )}
              {isLastStep && (
                <button
                  type="submit"
                  className={buttonStyles("primary", "md", "px-6 py-2.5")}
                >
                  Enviar solicitud
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
