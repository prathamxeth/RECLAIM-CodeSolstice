from pydantic import BaseModel, Field


class VoiceTranscribeResponse(BaseModel):
    """Speech-to-text transcription response."""

    transcript: str
    detected_language: str


class VoiceSynthesizeRequest(BaseModel):
    """Text-to-speech synthesis payload."""

    text: str = Field(min_length=1, max_length=10000)
    language_code: str = Field(default="hi-IN", min_length=2, max_length=16)
