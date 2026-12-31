export const UPSTREAM_PROXY_TIMEOUT_MS = 55_000;

export interface ProxyErrorPayload {
  status: number;
  code: "client_cancelled" | "upstream_timeout" | "upstream_unreachable";
  message: string;
}

export interface NormalizedUpstreamBody {
  normalized: boolean;
  contentType: string;
  body: string;
}

export function createUpstreamSignal(
  clientSignal: AbortSignal | undefined,
  timeoutMs: number = UPSTREAM_PROXY_TIMEOUT_MS
): {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const onClientAbort = () => {
    controller.abort(clientSignal?.reason);
  };

  if (clientSignal) {
    if (clientSignal.aborted) {
      controller.abort(clientSignal.reason);
    } else {
      clientSignal.addEventListener("abort", onClientAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("Upstream proxy timeout", "TimeoutError"));
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (clientSignal) {
        clientSignal.removeEventListener("abort", onClientAbort);
      }
    },
  };
}

export function classifyProxyFetchError(
  err: unknown,
  clientAborted: boolean,
  timedOut: boolean
): ProxyErrorPayload {
  if (clientAborted) {
    return {
      status: 499,
      code: "client_cancelled",
      message: "Request cancelled by client.",
    };
  }
  const errName =
    err && typeof err === "object" && "name" in err
      ? String((err as { name?: unknown }).name)
      : "";
  if (timedOut || errName === "TimeoutError") {
    return {
      status: 504,
      code: "upstream_timeout",
      message: "Backend request timed out.",
    };
  }
  return {
    status: 502,
    code: "upstream_unreachable",
    message: "Unable to reach backend service.",
  };
}

export function normalizeUpstreamErrorBody(
  status: number,
  contentType: string | null,
  rawBody: string
): NormalizedUpstreamBody {
  const resolvedType = (contentType || "").toLowerCase();
  const isJson = resolvedType.includes("application/json");
  if (status >= 500 && !isJson) {
    const code = status === 504 ? "upstream_timeout" : "upstream_bad_gateway";
    return {
      normalized: true,
      contentType: "application/json",
      body: JSON.stringify({
        detail: {
          code,
          message: "Backend service is temporarily unavailable.",
        },
      }),
    };
  }
  return {
    normalized: false,
    contentType: contentType || "application/json",
    body: rawBody,
  };
}
