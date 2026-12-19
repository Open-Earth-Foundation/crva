import { crvaClient } from "@/api/client";
import type { SourceDetails, SourceRequest } from "@domain/sources";

function apiFailure(response: Response, error: unknown): Error {
  const detail = error && typeof error === "object" && "detail" in error ? error.detail : undefined;
  return new Error(typeof detail === "string" ? detail : `The request failed (${response.status}). Please try again.`);
}

async function sourceResult<T>(request: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await request;
  if (!data) throw apiFailure(response, error);
  return data;
}

export function sourcesApi(cityId: string, crvaId: string) {
  const client = crvaClient(cityId);
  const params = { path: { crva_id: crvaId } };
  const documentParams = (document_id: string) => ({ path: { document_id } });
  return {
    documents: (signal?: AbortSignal) => sourceResult(client.GET("/crva/{crva_id}/documents", { params, signal })),
    coverage: (signal?: AbortSignal) => sourceResult(client.GET("/crva/{crva_id}/source-coverage", { params, signal })),
    async upload(file: File, details: SourceDetails) {
      const body = { file: file.name, details: JSON.stringify(details) };
      const form = new FormData();
      form.append("file", file.type ? file : new File([file], file.name, { type: "application/pdf" }));
      form.append("details", body.details);
      const upload = await sourceResult(client.POST("/crva/{crva_id}/documents", { params, body, bodySerializer: () => form }));
      return upload.document;
    },
    update: (id: string, body: SourceDetails) =>
      sourceResult(client.PATCH("/documents/{document_id}", { params: documentParams(id), body })),
    async remove(id: string) {
      const { error, response } = await client.DELETE("/documents/{document_id}", { params: documentParams(id) });
      if (!response.ok) throw apiFailure(response, error);
    },
    validate: () => sourceResult(client.POST("/crva/{crva_id}/source-coverage/validate", { params })),
    request: (body: SourceRequest) => sourceResult(client.POST("/crva/{crva_id}/source-requests", { params, body })),
  };
}
