/**
 * NEXOVA SOLUTIONS - incidencias/_components/csv-uploader.tsx
 * Zona editorial drag & drop para subir un CSV de tickets (máx. 5 MB).
 */

"use client";

import { useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { ErrorState } from "../../_components/ui";

interface CsvUploaderProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
}

export function CsvUploader({ onFileSelected, disabled = false }: CsvUploaderProps) {
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const MAX_CSV_BYTES = 5 * 1024 * 1024;

  function handleFile(file: File | undefined) {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setLocalError("El archivo debe tener extensión .csv.");
      return;
    }
    if (file.size === 0) {
      setLocalError("El archivo está vacío.");
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      setLocalError("El archivo supera el límite máximo de 5 MB.");
      return;
    }

    setLocalError(null);
    onFileSelected(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingOver(false);
    if (disabled) return;
    handleFile(event.dataTransfer.files?.[0]);
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    handleFile(event.target.files?.[0]);
    event.target.value = "";
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(event) => {
          if (!disabled && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed px-6 py-11 text-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
          disabled ? "cursor-not-allowed opacity-60" : ""
        } ${
          isDraggingOver
            ? "border-accent bg-accent-soft"
            : "border-line bg-surface hover:border-accent hover:bg-bg-alt/50"
        }`}
      >
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-line bg-bg-alt font-mono text-xs font-semibold text-accent">
          CSV
        </span>
        <p className="mt-1 text-sm font-semibold text-ink">
          Arrastra aquí tu archivo CSV de tickets de soporte
        </p>
        <p className="text-xs text-muted">
          o haz clic para seleccionarlo desde tu equipo · Límite <span className="font-mono tabular-nums">5 MB</span>
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          disabled={disabled}
          onChange={handleInputChange}
          className="hidden"
          aria-label="Seleccionar archivo CSV de tickets de soporte"
        />
      </div>

      {localError ? <ErrorState title="Archivo no válido" message={localError} /> : null}
    </div>
  );
}
