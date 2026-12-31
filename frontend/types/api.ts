/**
 * Shared TypeScript API contracts aligned with Sumit's FastAPI schemas
 * (backend/app/schemas/auth.py and backend/app/schemas/recovery.py).
 */

export type SituationStatus = 'active' | 'resolved' | 'archived';
export type ActionStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'blocked'
  | 'skipped'
  | 'failed';

// --- Health ---

export interface HealthResponse {
  status: string;
  service: string;
  environment: string;
}

// --- Auth & Users ---

export interface UserRegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface UserLoginRequest {
  email: string;
  password: string;
}

export interface UserUpdateRequest {
  name?: string | null;
  onboarding_completed?: boolean | null;
}

export interface UserRead {
  id: string;
  name: string;
  email: string;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: UserRead;
}

export type TokenResponse = AuthTokenResponse;

export interface RefreshTokenRequest {
  refresh_token: string;
}

export interface LogoutRequest {
  refresh_token?: string | null;
}

// --- Situations & Context ---

export interface SituationCreateRequest {
  title: string;
  description: string;
  category: string;
  urgency: string;
}

export type ResolutionOutcome =
  | 'resolved'
  | 'partially_resolved'
  | 'unresolved';

export interface SituationUpdateRequest {
  title?: string | null;
  description?: string | null;
  category?: string | null;
  urgency?: string | null;
  status?: SituationStatus | null;
  helpfulness_rating?: number | null;
  resolution_outcome?: ResolutionOutcome | string | null;
  resolution_feedback?: string | null;
  resolution_mood?: string | null;
}

export interface SituationResolveRequest {
  helpfulness_rating?: number | null;
  resolution_outcome?: ResolutionOutcome | string | null;
  resolution_feedback?: string | null;
  resolution_mood?: string | null;
  skip_feedback?: boolean;
  confirmed?: boolean;
  continue_recovery?: boolean;
}

export interface SituationContextUpsertRequest {
  available_resources?: string[] | string;
  constraints?: string[] | string;
  clarification_answers?: Record<string, unknown>;
  deadline?: string | null;
}

export interface SituationContextRead {
  id: string;
  situation_id: string;
  available_resources: unknown;
  constraints: unknown;
  clarification_answers: Record<string, unknown>;
  deadline: string | null;
}

// --- Actions & Recovery Plans ---

export interface ActionItemCreateRequest {
  title: string;
  description?: string;
  priority?: string;
  position?: number | null;
}

export interface ActionItemUpdateRequest {
  title?: string | null;
  description?: string | null;
  priority?: string | null;
  status?: ActionStatus | null;
  position?: number | null;
  blocked_reason?: string | null;
  was_helpful?: boolean | null;
  outcome_note?: string | null;
}

export interface ActionEventRead {
  id: string;
  action_id: string;
  previous_status: string;
  new_status: string;
  created_at: string;
}

export interface ActionSourceRead {
  id?: string;
  source_id?: string | null;
  title: string;
  url?: string | null;
  snippet?: string | null;
  excerpt?: string | null;
  publisher?: string | null;
  provenance?: string | null;
}

export type SourceReference = ActionSourceRead;

export interface ActionItemRead {
  id: string;
  plan_id: string;
  title: string;
  description: string;
  priority: string;
  status: ActionStatus | string;
  position: number;
  blocked_reason: string | null;
  was_helpful?: boolean | null;
  outcome_note?: string | null;
  sources?: ActionSourceRead[];
  completed_at: string | null;
  created_at: string;
  events: ActionEventRead[];
}

export interface PlanGenerateRequest {
  additional_notes?: string | null;
}

export interface ReplanSituationRequest {
  reason?: string;
  user_feedback?: string | null;
  new_constraints?: string[] | string;
  additional_notes?: string | null;
}

export interface FollowUpRequest {
  question: string;
}

export interface FollowUpResponse {
  answer: string;
  sources: ActionSourceRead[];
}

export type ConversationRole = 'user' | 'assistant';

export interface ConversationMessagesQuery {
  limit?: number;
  after?: string;
  before?: string;
}

export interface ConversationMessageCreateRequest {
  content: string;
  language_code?: string | null;
  milestone_action_id?: string | null;
  idempotency_key?: string | null;
  client_turn_id?: string | null;
}

export interface ConversationMessageRead {
  id: string;
  situation_id: string;
  role: ConversationRole;
  content: string;
  language_code: string | null;
  sources: ActionSourceRead[];
  milestone_action_id: string | null;
  plan_id: string | null;
  clarification: string | null;
  suggested_next_milestone: string | null;
  plan_update_recommended: boolean;
  resolution_confirmation_requested: boolean;
  created_at: string;
}

export interface ConversationTurnResponse {
  user_message: ConversationMessageRead;
  assistant_message: ConversationMessageRead;
  idempotent_replay: boolean;
}

export interface RecoveryPlanRead {
  id: string;
  situation_id: string;
  version: number;
  title?: string | null;
  summary: string;
  explanation?: string | null;
  sources?: ActionSourceRead[];
  created_at: string;
  actions: ActionItemRead[];
}

// --- Check-ins ---

export interface CheckInCreateRequest {
  mood: string;
  optional_feedback?: string | null;
}

export interface CheckInRead {
  id: string;
  situation_id: string;
  mood: string;
  optional_feedback: string | null;
  created_at: string;
}

// --- Situations & Dashboard ---

export interface SituationSummary {
  id: string;
  title: string;
  category: string;
  urgency: string;
  status: SituationStatus | string;
  helpfulness_rating?: number | null;
  resolution_outcome?: string | null;
  resolution_feedback?: string | null;
  resolution_mood?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SituationDetail {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  urgency: string;
  status: SituationStatus | string;
  helpfulness_rating?: number | null;
  resolution_outcome?: string | null;
  resolution_feedback?: string | null;
  resolution_mood?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
  context: SituationContextRead | null;
  latest_plan: RecoveryPlanRead | null;
  plans: RecoveryPlanRead[];
  check_ins: CheckInRead[];
}

export interface DashboardSituationProgress {
  id: string;
  title: string;
  category: string;
  urgency: string;
  status: SituationStatus | string;
  latest_plan_version: number | null;
  total_actions: number;
  completed_actions: number;
  progress_percentage: number;
  latest_mood: string | null;
  updated_at: string;
}

export interface DashboardResponse {
  total_situations: number;
  active_situations: number;
  resolved_situations: number;
  archived_situations: number;
  total_actions: number;
  completed_actions: number;
  in_progress_actions: number;
  pending_actions: number;
  blocked_actions: number;
  skipped_actions: number;
  overall_progress_percentage: number;
  recovery_history: DashboardSituationProgress[];
}

// --- Errors ---

export type ApiErrorCode =
  | 'OFFLINE'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'SERVER_ERROR'
  | 'INVALID_PAYLOAD'
  | 'ENDPOINT_UNAVAILABLE'
  | 'UNKNOWN_ERROR';

export interface NestedErrorDetail {
  code?: string;
  message?: string;
  request_id?: string;
}

export interface ApiErrorPayload {
  detail?:
    | string
    | NestedErrorDetail
    | Array<{ loc?: Array<string | number>; msg?: string }>;
  message?: string;
  code?: string;
}
