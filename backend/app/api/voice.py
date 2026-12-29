from fastapi import APIRouter, Depends, File, Form, Header, Response, UploadFile

from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.voice import VoiceSynthesizeRequest, VoiceTranscribeResponse
from app.services.voice_service import (
    VoiceProvider,
    get_voice_provider,
    synthesize_speech,
    transcribe_audio,
)

router = APIRouter(prefix="/api/v1/voice", tags=["voice"])


@router.post("/transcribe", response_model=VoiceTranscribeResponse)
async def transcribe_endpoint(
    audio: UploadFile = File(...),
    language_code: str = Form("auto"),
    transcription_mode: str = Form("transcribe"),
    duration_seconds: float | None = Form(default=None),
    x_audio_duration_seconds: float | None = Header(default=None),
    current_user: User = Depends(get_current_user),
    provider: VoiceProvider = Depends(get_voice_provider),
) -> VoiceTranscribeResponse:
    """Transcribe uploaded audio in memory via the configured voice provider."""
    effective_duration = (
        duration_seconds if duration_seconds is not None else x_audio_duration_seconds
    )
    result = await transcribe_audio(
        user_id=current_user.id,
        upload=audio,
        language_code=language_code,
        transcription_mode=transcription_mode,
        duration_seconds=effective_duration,
        provider=provider,
    )
    return VoiceTranscribeResponse(
        transcript=result.transcript,
        detected_language=result.detected_language,
    )


@router.post("/synthesize")
async def synthesize_endpoint(
    payload: VoiceSynthesizeRequest,
    current_user: User = Depends(get_current_user),
    provider: VoiceProvider = Depends(get_voice_provider),
) -> Response:
    """Synthesize speech audio bytes via the configured voice provider."""
    result = await synthesize_speech(
        user_id=current_user.id,
        text=payload.text,
        language_code=payload.language_code,
        provider=provider,
    )
    return Response(content=result.audio_bytes, media_type=result.content_type)
