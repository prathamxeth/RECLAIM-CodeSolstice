import { AI_REQUEST_TIMEOUT_MS, API_ENDPOINTS } from '../constants/api';
import type {
  ConversationMessageCreateRequest,
  ConversationMessageRead,
  ConversationMessagesQuery,
  ConversationTurnResponse,
} from '../types/api';
import { ApiError, apiRequest } from './api';

const CANONICAL_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const pendingConversationTurns = new Map<string, Promise<ConversationTurnResponse>>();

export interface LogicalTurnState {
  trimmedContent: string;
  idempotencyKey: string;
}

export function isCanonicalSituationUuid(value: string): boolean {
  return CANONICAL_UUID_RE.test(value.trim());
}

function assertCanonicalSituationId(situationId: string): void {
  if (!isCanonicalSituationUuid(situationId)) {
    throw new ApiError('Invalid situation identifier.', {
      code: 'VALIDATION_ERROR',
      status: 422,
      retryable: false,
    });
  }
}

/**
 * Generates a stable client UUID for a single logical conversation turn.
 * Callers must reuse the same key across retries of that same turn.
 */
export function createConversationIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `turn-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

/**
 * Reuses the existing idempotency key only when trimmed message content is unchanged.
 * Editing the message creates a new logical submission with a fresh key.
 */
export function resolveLogicalTurnState(
  previous: LogicalTurnState | null,
  rawContent: string
): LogicalTurnState {
  const trimmedContent = rawContent.trim();
  if (previous && previous.trimmedContent === trimmedContent) {
    return previous;
  }
  return {
    trimmedContent,
    idempotencyKey: createConversationIdempotencyKey(),
  };
}

/**
 * Retrieves authoritative chronological conversation history for a situation.
 */
export async function listConversationMessages(
  situationId: string,
  query: ConversationMessagesQuery = {},
  signal?: AbortSignal
): Promise<ConversationMessageRead[]> {
  assertCanonicalSituationId(situationId);
  const params = new URLSearchParams();
  if (query.limit !== undefined) {
    const bounded = Math.min(100, Math.max(1, Math.trunc(query.limit)));
    params.set('limit', String(bounded));
  }
  if (query.after) {
    params.set('after', query.after);
  }
  if (query.before) {
    params.set('before', query.before);
  }
  const qs = params.toString();
  const path = `${API_ENDPOINTS.situations.messages(situationId)}${qs ? `?${qs}` : ''}`;
  return apiRequest<ConversationMessageRead[]>(path, {
    method: 'GET',
    signal,
  });
}

/**
 * Submits a user conversational turn (text or voice transcript) with idempotency protection.
 * Deduplicates concurrent in-flight submissions using the same (situationId, idempotency_key, trimmedContent).
 */
export function sendConversationMessage(
  situationId: string,
  payload: ConversationMessageCreateRequest,
  signal?: AbortSignal
): Promise<ConversationTurnResponse> {
  assertCanonicalSituationId(situationId);
  const trimmedContent = payload.content.trim();
  if (!trimmedContent) {
    return Promise.reject(
      new ApiError('Message content must not be blank.', {
        code: 'VALIDATION_ERROR',
        status: 422,
        retryable: false,
      })
    );
  }

  const stableKey = payload.idempotency_key?.trim() || createConversationIdempotencyKey();
  const body: ConversationMessageCreateRequest = {
    ...payload,
    content: trimmedContent,
    idempotency_key: stableKey,
  };

  const pendingKey = `${situationId}::${stableKey}::${trimmedContent}`;
  const existing = pendingConversationTurns.get(pendingKey);
  if (existing) {
    return existing;
  }

  const requestPromise = apiRequest<ConversationTurnResponse, ConversationMessageCreateRequest>(
    API_ENDPOINTS.situations.messages(situationId),
    {
      method: 'POST',
      body,
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
      signal,
    }
  ).finally(() => {
    if (pendingConversationTurns.get(pendingKey) === requestPromise) {
      pendingConversationTurns.delete(pendingKey);
    }
  });

  pendingConversationTurns.set(pendingKey, requestPromise);
  return requestPromise;
}
