/**
 * NEXOVA SOLUTIONS - services/knowledge-api.ts
 * Cliente HTTP para consultar el asistente RAG comercial (POST /knowledge/query).
 */

import { apiRequest, genericTranslateIssue, jsonInit, type ValidationIssue } from "../lib/api-client";

interface KnowledgeQueryDto {
  answer: string;
}

function translateIssue(issue: ValidationIssue): string {
  const field = issue.loc?.[issue.loc.length - 1];
  if (field === "question" && issue.type === "string_too_short") {
    return "Escribe una pregunta de al menos 2 caracteres.";
  }
  if (field === "question" && issue.type === "string_too_long") {
    return "La pregunta no puede superar los 1.000 caracteres.";
  }
  if (field === "question" && issue.type === "missing") {
    return "Escribe una pregunta para el asistente.";
  }
  return genericTranslateIssue(issue);
}

export async function queryKnowledgeBase(question: string): Promise<string> {
  const response = await apiRequest(
    "/knowledge/query",
    jsonInit("POST", { question: question.trim() }),
    "No se pudo consultar la base de conocimiento.",
    translateIssue
  );
  const data = (await response.json()) as KnowledgeQueryDto;
  return data.answer;
}
