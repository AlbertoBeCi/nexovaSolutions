/**
 * NEXOVA SOLUTIONS - services/api.ts
 * Cliente HTTP contra la API pública de 4Geek Tracker. Traduce entre el DTO
 * de la API (snake_case, campos "record"/"content") y el modelo de la UI
 * (camelCase, tipos en types/candidate.ts) en ambas direcciones.
 */

import { Candidate, CandidateNote, CandidateStatus, CandidateStage } from "../types/candidate";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "https://playground.4geeks.com/tracker/api/v1";
const DEFAULT_LIST_LIMIT = 100;

/** Mismas URLs para precarga y lectura: evita descubrir los datos tras hidratar. */
export function getCandidateResourceUrls(id: string) {
  const safeId = encodeURIComponent(id);
  const candidate = `${API_BASE_URL}/records/${safeId}`;
  return { candidate, notes: `${candidate}/notes` };
}

export interface CandidateFilters {
  search?: string;
  status?: CandidateStatus;
  stage?: CandidateStage;
}

export type CandidateInput = Omit<
  Candidate,
  "id" | "status" | "stage" | "notesCount" | "createdAt" | "updatedAt"
>;

export interface CandidateStatusStageInput {
  status?: CandidateStatus;
  stage?: CandidateStage;
}

// ─── DTOs de la API (snake_case) ────────────────────────────────────

interface RecordDto {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  position: string;
  linkedin_url: string | null;
  cv_url: string | null;
  status: string;
  stage: string;
  experience_years: number;
  notes_count: number;
  applied_at: string;
  updated_at: string;
}

interface RecordListResponseDto {
  total: number;
  page: number;
  limit: number;
  data: RecordDto[];
}

interface NoteDto {
  id: string;
  record_id: string;
  content: string;
  created_at: string;
}

interface NoteListResponseDto {
  data: NoteDto[];
  meta: { total: number };
}

// ─── Mappers DTO ↔ modelo de UI ─────────────────────────────────────

/** DTO de la API → modelo de la UI (snake_case → camelCase, fechas a Date). */
function toCandidate(dto: RecordDto): Candidate {
  return {
    id: dto.id,
    name: dto.full_name,
    email: dto.email,
    phone: dto.phone,
    position: dto.position,
    linkedinUrl: dto.linkedin_url,
    resumeUrl: dto.cv_url,
    yearsOfExperience: dto.experience_years,
    status: dto.status as CandidateStatus,
    stage: dto.stage as CandidateStage,
    notesCount: dto.notes_count,
    createdAt: new Date(dto.applied_at),
    updatedAt: new Date(dto.updated_at),
  };
}

/** DTO de nota de la API → modelo de la UI. */
function toCandidateNote(dto: NoteDto): CandidateNote {
  return {
    id: dto.id,
    candidateId: dto.record_id,
    text: dto.content,
    date: new Date(dto.created_at),
  };
}

/** Modelo de la UI (camelCase) → payload de escritura de la API (snake_case).
 *  Solo incluye los campos que la API acepta al crear/actualizar un registro. */
function toRecordPayload(data: CandidateInput) {
  return {
    full_name: data.name,
    email: data.email,
    phone: data.phone,
    position: data.position,
    linkedin_url: data.linkedinUrl,
    cv_url: data.resumeUrl,
    experience_years: data.yearsOfExperience,
  };
}

// ─── Manejo de errores y respuestas ─────────────────────────────────

/** fetch envuelto: si la petición falla por red (sin conexión, CORS,
 *  timeout — más probable aquí que en services/api.ts propio de Nexova,
 *  porque este cliente llama a la API pública externa de 4Geek Tracker),
 *  lanza un Error con mensaje en español en vez de dejar escapar el
 *  `TypeError` nativo del navegador ("Failed to fetch", en inglés) hasta la
 *  UI (ver auditoría de manejo de errores). */
async function safeFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new Error("No se pudo conectar con el servidor. Comprueba tu conexión a internet.");
  }
}

/** Extrae un mensaje legible del cuerpo de error de la API (formato de
 *  validación FastAPI, o `error`/`message` genéricos); si no reconoce el
 *  formato, o el cuerpo no es JSON, cae al mensaje por defecto. */
async function extractErrorMessage(response: Response, fallbackMessage: string): Promise<string> {
  try {
    const body = await response.json();

    if (Array.isArray(body?.detail)) {
      const messages = body.detail
        .map((issue: { msg?: unknown }) => issue.msg)
        .filter((msg: unknown): msg is string => typeof msg === "string");
      if (messages.length > 0) return messages.join(" ");
    }

    if (typeof body?.error === "string") return body.error;
    if (typeof body?.message === "string") return body.message;
  } catch {
    // el cuerpo de la respuesta no es JSON o esta vacio, se usa el mensaje por defecto
  }
  return fallbackMessage;
}

/** Parsea la respuesta como JSON, o lanza con el mensaje extraído del error si no fue ok. */
async function parseJsonResponse<T>(response: Response, fallbackMessage: string): Promise<T> {
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, fallbackMessage));
  }
  return response.json() as Promise<T>;
}

// ─── Endpoints: candidatos ───────────────────────────────────────────

/** Lista candidatos aplicando los filtros opcionales de búsqueda/estado/etapa. */
export async function getCandidates(filters: CandidateFilters = {}): Promise<Candidate[]> {
  const params = new URLSearchParams();

  if (filters.search) {
    params.set("search", filters.search);
  }
  if (filters.status) {
    params.set("status", filters.status);
  }
  if (filters.stage) {
    params.set("stage", filters.stage);
  }
  params.set("limit", String(DEFAULT_LIST_LIMIT));

  const response = await safeFetch(`${API_BASE_URL}/records?${params.toString()}`);
  const result = await parseJsonResponse<RecordListResponseDto>(
    response,
    "No se pudo obtener la lista de candidatos"
  );

  return result.data.map(toCandidate);
}

/** Obtiene un candidato por id, o `null` si la API responde 404 (no existe). */
export async function getCandidateById(id: string): Promise<Candidate | null> {
  const response = await safeFetch(getCandidateResourceUrls(id).candidate);

  if (response.status === 404) {
    return null;
  }

  const dto = await parseJsonResponse<RecordDto>(response, `No se pudo obtener el candidato ${id}`);
  return toCandidate(dto);
}

/** Crea un candidato. La API asigna status/stage por defecto (no aceptados en el payload). */
export async function createCandidate(data: CandidateInput): Promise<Candidate> {
  const response = await safeFetch(`${API_BASE_URL}/records`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toRecordPayload(data)),
  });

  const dto = await parseJsonResponse<RecordDto>(response, "No se pudo guardar el candidato");
  return toCandidate(dto);
}

/** Reemplaza los datos personales/profesionales del candidato (no toca status/stage). */
export async function updateCandidate(id: string, data: CandidateInput): Promise<Candidate> {
  const response = await safeFetch(`${API_BASE_URL}/records/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toRecordPayload(data)),
  });

  const dto = await parseJsonResponse<RecordDto>(response, `No se pudo actualizar el candidato ${id}`);
  return toCandidate(dto);
}

/** Actualiza status y/o stage sin tocar el resto de los datos del candidato. */
export async function updateCandidateStatusStage(
  id: string,
  data: CandidateStatusStageInput
): Promise<Candidate> {
  const response = await safeFetch(`${API_BASE_URL}/records/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  const dto = await parseJsonResponse<RecordDto>(
    response,
    `No se pudo actualizar el estado o etapa del candidato ${id}`
  );
  return toCandidate(dto);
}

// ─── Endpoints: notas ─────────────────────────────────────────────

/** Lista las notas internas de un candidato. */
export async function getCandidateNotes(candidateId: string): Promise<CandidateNote[]> {
  const response = await safeFetch(getCandidateResourceUrls(candidateId).notes);
  const result = await parseJsonResponse<NoteListResponseDto>(
    response,
    `No se pudieron obtener las notas del candidato ${candidateId}`
  );

  return result.data.map(toCandidateNote);
}

/** Añade una nota interna al candidato. */
export async function addCandidateNote(candidateId: string, text: string): Promise<CandidateNote> {
  const response = await safeFetch(`${API_BASE_URL}/records/${encodeURIComponent(candidateId)}/notes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: text }),
  });

  const dto = await parseJsonResponse<NoteDto>(
    response,
    `No se pudo agregar la nota al candidato ${candidateId}`
  );
  return toCandidateNote(dto);
}

/** Borra una nota interna del candidato. */
export async function deleteCandidateNote(candidateId: string, noteId: string): Promise<void> {
  const response = await safeFetch(
    `${API_BASE_URL}/records/${encodeURIComponent(candidateId)}/notes/${encodeURIComponent(noteId)}`,
    {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, `No se pudo borrar la nota ${noteId}`));
  }
}
