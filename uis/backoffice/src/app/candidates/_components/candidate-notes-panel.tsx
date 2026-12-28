"use client";

import { useEffect, useState, type FormEvent } from "react";

import { addCandidateNote, deleteCandidateNote, getCandidateNotes } from "../../../services/api";
import type { CandidateNote } from "../../../types/candidate";
import {
  buttonStyles,
  Card,
  EmptyState,
  ErrorState,
  FIELD_BASE_CLASS,
  SectionKicker,
  Skeleton,
} from "../../_components/ui";

type NotesResult = {
  candidateId: string;
  reloadToken: number;
  status: "success" | "error";
  notes: CandidateNote[];
  errorMessage: string | null;
};

function formatNoteDate(date: Date): string {
  return date.toLocaleDateString("es-ES", { year: "numeric", month: "long", day: "numeric" });
}

function sortNotesByDateDesc(notes: CandidateNote[]): CandidateNote[] {
  return [...notes].sort((a, b) => b.date.getTime() - a.date.getTime());
}

export function CandidateNotesPanel({ candidateId }: { candidateId: string }) {
  const [result, setResult] = useState<NotesResult | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [noteText, setNoteText] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const loading =
    result === null || result.candidateId !== candidateId || result.reloadToken !== reloadToken;
  const notes = !loading && result.status === "success" ? result.notes : [];
  const loadError = !loading && result.status === "error" ? result.errorMessage : null;

  useEffect(() => {
    let cancelled = false;
    getCandidateNotes(candidateId)
      .then((data) => {
        if (!cancelled) {
          setResult({
            candidateId,
            reloadToken,
            status: "success",
            notes: sortNotesByDateDesc(data),
            errorMessage: null,
          });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setResult({
            candidateId,
            reloadToken,
            status: "error",
            notes: [],
            errorMessage: error instanceof Error ? error.message : "No se pudieron cargar las notas.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [candidateId, reloadToken]);

  async function handleAddNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedText = noteText.trim();
    if (trimmedText === "") return;

    setSaving(true);
    setActionError(null);
    try {
      const newNote = await addCandidateNote(candidateId, trimmedText);
      setResult((previous) =>
        previous?.status === "success" && previous.candidateId === candidateId
          ? { ...previous, notes: [newNote, ...previous.notes] }
          : previous
      );
      setNoteText("");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "No se pudo agregar la nota.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteNote(noteId: string) {
    setDeletingNoteId(noteId);
    setActionError(null);
    try {
      await deleteCandidateNote(candidateId, noteId);
      setResult((previous) =>
        previous?.status === "success" && previous.candidateId === candidateId
          ? { ...previous, notes: previous.notes.filter((note) => note.id !== noteId) }
          : previous
      );
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "No se pudo borrar la nota.");
    } finally {
      setDeletingNoteId(null);
    }
  }

  return (
    <Card padding="md" className="mt-4">
      <section id="candidate-notes-panel" aria-labelledby="candidate-notes-title" className="space-y-4">
        <div className="border-b border-line pb-3">
          <SectionKicker>Registro interno</SectionKicker>
          <h2 id="candidate-notes-title" className="mt-1 font-display text-lg font-bold text-ink">
            Notas internas
          </h2>
        </div>

        {loading ? (
          <div role="status" aria-live="polite" className="space-y-2.5">
            <span className="sr-only">Cargando notas…</span>
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-4/5" />
          </div>
        ) : null}

        {loadError ? (
          <ErrorState
            title="No se pudieron cargar las notas"
            message={loadError}
            onRetry={() => setReloadToken((value) => value + 1)}
          />
        ) : null}

        {!loading && !loadError ? (
          <>
            {actionError ? (
              <ErrorState title="Error al guardar la nota" message={actionError} />
            ) : null}

            <form onSubmit={handleAddNote} className="flex flex-col gap-2.5">
              <label htmlFor="candidate-internal-note" className="sr-only">
                Escribe una nota interna sobre este candidato
              </label>
              <textarea
                id="candidate-internal-note"
                value={noteText}
                onChange={(event) => setNoteText(event.target.value)}
                placeholder="Escribe una nota interna sobre este candidato…"
                rows={3}
                className={FIELD_BASE_CLASS}
              />
              <button
                type="submit"
                disabled={saving || noteText.trim() === ""}
                className={buttonStyles("primary", "sm", "w-fit")}
              >
                {saving ? "Añadiendo…" : "Añadir nota"}
              </button>
            </form>

            {notes.length === 0 ? (
              <EmptyState
                kicker="Sin anotaciones"
                title="Este candidato todavía no tiene notas."
                description="Añade observaciones de entrevistas o próximos pasos para el equipo."
              />
            ) : (
              <ul className="flex flex-col gap-2.5">
                {notes.map((note) => (
                  <li
                    key={note.id}
                    className="flex items-start justify-between gap-4 rounded-md border border-line bg-bg/60 px-4 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm leading-relaxed text-ink">{note.text}</p>
                      <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted tabular-nums">
                        {formatNoteDate(note.date)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      disabled={deletingNoteId === note.id}
                      className="shrink-0 rounded-sm text-xs font-medium text-status-err-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {deletingNoteId === note.id ? "Borrando…" : "Eliminar"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}
      </section>
    </Card>
  );
}
