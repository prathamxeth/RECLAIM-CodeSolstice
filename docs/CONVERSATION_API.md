# RECLAIM Internal Conversational AI Contract

## Endpoint
`POST /converse` (authenticated via `Authorization: Bearer <AI_SERVICE_API_KEY>`)

## Request (`ConverseRequest`)
- `situation` (`string`, required, 1–4000 chars): Original reported situation.
- `latest_message` (`string`, required, 1–2000 chars): Latest user turn.
- `history` (`list[{role, content}]`, optional): Ordered prior turns (oldest → newest).
- `current_plan` (`object | null`, optional): Current recovery plan summary/actions.
- `completed_actions` (`list[string]`, optional): Completed milestone titles.
- `blocked_actions` (`list[string]`, optional): Blocked milestone titles.
- `constraints` (`list[string]`, optional): User-confirmed constraints.
- `language` (`string`, default `"en"`, 2–16 chars): Preferred interface/response language.

## Response
- `acknowledgment` (`string`)
- `response` (`string`)
- `clarification_question` (`string | null`)
- `suggested_next_action` (`string | null`)
- `citations` (`list[{title, url, excerpt}]`)
- `needs_replan` (`boolean`)
- `needs_resolution_confirmation` (`boolean`)
- `category` (`string`)
- `urgency` (`string`)
- `safety_concern` (`boolean`)
- `language` (`string`)
