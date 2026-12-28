/**
 * Shared TypeScript API contracts aligned with Sumit's FastAPI schemas
 * (backend/app/schemas/auth.py and backend/app/schemas/recovery.py).
 */

export type ScenarioId =
  | 'laptop-crash'
  | 'job-loss'
  | 'lost-phone'
  | 'missed-transport'
  | 'something-else';

export type SituationStatus = 'intake' | 'assessed' | 'active' | 'resolved';
export type FocusMode = 'practical' | 'emotional' | 'balanced';
export type ActionPriority = 'urgent' | 'next' | 'later';
export type ActionStatus = 'pending' | 'in_progress' | 'done' | 'skipped';

// --- Health ---

export interface HealthResponse {
  status: string;
  service: string;
  environment: string;
}

// --- Auth & Users ---

export interface UserRegisterRequest {
  email: string;
  password: string;
  full_name: string;
}

export interface UserLoginRequest {
  email: string;
  password: string;
}

export interface UserUpdateRequest {
  full_name?: string;
  email?: string;
}

export interface UserRead {
  id: string;
  email: string;
  full_name: string;
  is_demo: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  refresh_token?: string;
  user: UserRead;
}

export interface RefreshTokenRequest {
  refresh_token: string;
}

// --- Situations & Assessment ---

export interface ContextualQuestion {
  id: string;
  question: string;
  hint?: string | null;
}

export interface SituationCreateRequest {
  scenario: ScenarioId;
  title?: string | null;
  description: string;
  available_resources?: string;
}

export interface SituationUpdateRequest {
  title?: string | null;
  status?: SituationStatus | null;
  available_resources?: string | null;
}

export interface SituationContextRequest {
  answers: Record<string, string>;
  available_resources?: string;
}

export interface AssessSituationRequest {
  answers: Record<string, string>;
  focus_mode?: FocusMode | null;
}

export interface ReplanSituationRequest {
  reason: string;
  new_context?: string;
  focus_mode?: FocusMode | null;
}

export interface GeneratePlanRequest {
  focus_mode?: FocusMode | null;
}

// --- Actions & Recovery Plans ---

export interface ActionItemCreateRequest {
  title: string;
  description?: string;
  priority?: ActionPriority;
}

export interface ActionItemUpdateRequest {
  status?: ActionStatus | null;
  priority?: ActionPriority | null;
  notes?: string | null;
}

export interface ActionItemRead {
  id: string;
  plan_id: string;
  title: string;
  description: string;
  priority: ActionPriority | string;
  order_index: number;
  status: ActionStatus | string;
  notes: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecoveryPlanRead {
  id: string;
  situation_id: string;
  version: number;
  focus_mode: FocusMode | string;
  summary: string;
  replan_reason: string | null;
  is_active: boolean;
  created_at: string;
  actions: ActionItemRead[];
}

// --- Check-ins & Sources ---

export interface CheckInCreateRequest {
  mood_score: number;
  feeling_label: string;
  what_helped?: string | null;
  reflection?: string | null;
}

export interface CheckInRead {
  id: string;
  situation_id: string;
  user_id: string;
  mood_score: number;
  feeling_label: string;
  what_helped: string | null;
  reflection: string | null;
  created_at: string;
}

export interface SourceReferenceRead {
  id: string;
  situation_id: string;
  plan_id: string | null;
  title: string;
  source_name: string;
  url_or_ref: string;
  excerpt: string;
  relevance_score: number;
  created_at: string;
}

export interface SituationSummary {
  id: string;
  scenario: ScenarioId | string;
  title: string;
  description: string;
  status: SituationStatus | string;
  created_at: string;
  updated_at: string;
}

export interface SituationDetail {
  id: string;
  user_id: string;
  scenario: ScenarioId | string;
  title: string;
  description: string;
  available_resources: string;
  status: SituationStatus | string;
  assessment_summary: string | null;
  practical_concerns: string[];
  potential_consequences: string[];
  contextual_questions: ContextualQuestion[];
  contextual_answers: Record<string, string>;
  safety_disclaimer: string;
  created_at: string;
  updated_at: string;
  active_plan: RecoveryPlanRead | null;
  plans: RecoveryPlanRead[];
  checkins: CheckInRead[];
  sources: SourceReferenceRead[];
}

export interface DashboardResponse {
  active_situations: SituationSummary[];
  recent_situations: SituationSummary[];
  total_situations: number;
  resolved_situations: number;
  latest_checkin: CheckInRead | null;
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
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'SERVER_ERROR'
  | 'INVALID_PAYLOAD'
  | 'ENDPOINT_UNAVAILABLE'
  | 'UNKNOWN_ERROR';

export interface ApiErrorPayload {
  detail?: string | Array<{ loc?: Array<string | number>; msg?: string }>;
  message?: string;
  code?: string;
}
