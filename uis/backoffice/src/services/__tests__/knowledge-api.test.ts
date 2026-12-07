import { queryKnowledgeBase } from "../knowledge-api";
import { setToken } from "../../lib/auth-storage";
import { jsonResponse, mockFetch, sentJson, sentUrl } from "../../lib/__tests__/helpers";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  setToken("cookie");
});

afterEach(() => jest.restoreAllMocks());

describe("knowledge-api", () => {
  it("envia la pregunta a POST /knowledge/query con credentials include y devuelve answer", async () => {
    const fetchMock = mockFetch(
      jsonResponse(200, { answer: "El programa de 8 semanas parte desde 6.200 USD." })
    );

    const answer = await queryKnowledgeBase("  ¿Cuánto cuesta un programa de formación de 8 semanas?  ");

    expect(sentUrl(fetchMock).pathname).toBe("/knowledge/query");
    expect(fetchMock.mock.calls[0][1].credentials).toBe("include");
    expect(sentJson(fetchMock)).toEqual({
      question: "¿Cuánto cuesta un programa de formación de 8 semanas?",
    });
    expect(answer).toBe("El programa de 8 semanas parte desde 6.200 USD.");
  });

  it("propaga el error del servidor sin simular una respuesta vacia", async () => {
    mockFetch(jsonResponse(503, { detail: "El asistente de conocimiento no esta disponible." }));

    await expect(queryKnowledgeBase("¿Qué incluye outsourcing?")).rejects.toThrow(
      "El asistente de conocimiento no esta disponible."
    );
  });
});
