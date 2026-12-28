export interface HealthResponse {
  status: string;
  service: string;
  environment: string;
}

export interface ApiErrorPayload {
  detail?: string;
  code?: string;
  message?: string;
}
