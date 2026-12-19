import { crvaClient } from "@/api/client";
import type { SourceDetails, SourceRequest } from "@domain/sources";

function apiFailure(response: Response, error: unknown): Error {
  const detail = error && typeof error === "object" && "detail" in error ? error.detail : undefined;
  return new Error(
    typeof detail === "string" ? detail : `The request failed (${response.status}). Please try again.`,
  );
}

export function sourcesApi(cityId: string, crvaId: string) {
  const client = crvaClient(cityId);
  const path = { crva_id: crvaId };
  return {
    async documents(signal?: AbortSignal) {
      const { data, error, response } = await client.GET("/crva/{crva_id}/documents", {
        params: { path },
        signal,
      });
      if (!data) throw apiFailure(response, error);
      return data;
    },
    async coverage(signal?: AbortSignal) {
      const { data, error, response } = await client.GET("/crva/{crva_id}/source-coverage", {
        params: { path },
        signal,
      });
      if (!data) throw apiFailure(response, error);
      return data;
    },
    async upload(file: File, details: SourceDetails) {
      const form = new FormData();
      form.append("file", file.type ? file : new File([file], file.name, { type: "application/pdf" }));
      form.append("details", JSON.stringify(details));
      const { data, error, response } = await client.POST("/crva/{crva_id}/documents", {
        params: { path },
        body: { file: file.name, details: JSON.stringify(details) },
        bodySerializer: () => form,
      });
      if (!data) throw apiFailure(response, error);
      return data.document;
    },
    async update(documentId: string, details: SourceDetails) {
      const { data, error, response } = await client.PATCH("/documents/{document_id}", {
        params: { path: { document_id: documentId } },
        body: details,
      });
      if (!data) throw apiFailure(response, error);
      return data;
    },
    async remove(documentId: string) {
      const { error, response } = await client.DELETE("/documents/{document_id}", {
        params: { path: { document_id: documentId } },
      });
      if (!response.ok) throw apiFailure(response, error);
    },
    async validate() {
      const { data, error, response } = await client.POST("/crva/{crva_id}/source-coverage/validate", {
        params: { path },
      });
      if (!data) throw apiFailure(response, error);
      return data;
    },
    async request(body: SourceRequest) {
      const { data, error, response } = await client.POST("/crva/{crva_id}/source-requests", {
        params: { path },
        body,
      });
      if (!data) throw apiFailure(response, error);
      return data;
    },
  };
}
