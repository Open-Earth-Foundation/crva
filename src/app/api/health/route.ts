/** Liveness and readiness probe for Kubernetes. */
export function GET(): Response {
  return Response.json({ status: "ok" });
}
