export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export async function readJSON(req, limit = 300_000) {
  if (!(req.headers.get("content-type") || "").includes("application/json")) throw new HttpError(415, "Send the request as JSON.");
  const text = await req.text();
  if (text.length > limit) throw new HttpError(413, "The request is too large.");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "The request body isn’t valid JSON.");
  }
}

export function clientIp(req, context) {
  return context?.ip || req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

// Wraps a handler so thrown HttpErrors become JSON responses.
export function handler(fn) {
  return async (req, context) => {
    try {
      return await fn(req, context);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: "Something went wrong on the server. Try again in a minute." }, 500);
    }
  };
}

export const methodNotAllowed = () => json({ error: "That method isn’t supported here." }, 405);
