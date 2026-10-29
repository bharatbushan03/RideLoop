# Voice translator

The ride translator is turn-based. It is not full-duplex and it does not translate both people at the same time.

Each spoken phrase uses three Murf calls with the same server-side API key:

1. Speech to Text, India region, beta WebSocket. A turn ends only when the server sends `Finalize`. There is no batch transcription URL.
2. Text translation, `POST https://api.murf.ai/v1/text/translate`. Murf detects the source language. The request sends `targetLanguage` and `texts`.
3. Falcon 2.1 HTTP speech stream, raw PCM, 16 kHz, mono.

A status check does not call those providers and does not prove that a live response succeeded. Missing credentials fail closed. The app does not invent a transcript, translation, or audio file.

## Languages

Offered pairs are the languages Murf documents for recognition, translation, and Falcon speech: English (India), Hindi, Bengali, and Tamil, in either direction.

Punjabi, Gujarati, Kannada, Malayalam, Marathi, and Telugu can be spoken by Murf, but they are not in Murf's translation language list, so they are not offered. Dogri and Urdu are absent from all three Murf stages.

## Setup

Set these on the API only. Leave them empty to keep translation locked with a configuration message. Do not put them in the mobile app.

```
MURF_API_KEY=
```

The chatbot's Azure OpenAI settings are separate and are not read by this feature. Translation spends Murf credits. A status check does not make that call.

Murf speech recognition is opened from the API to `wss://in.api.murf.ai/v1/transcription/stream-input`. The runtime WebSocket client cannot set handshake headers, so the documented `api_key` query parameter is used. That URL is not logged or returned to the phone. Speech synthesis uses `POST https://global.api.murf.ai/v1/speech/stream` with an `api-key` header.

## Ride gate

The translator stays locked until `ride_translator_access` says the signed-in user is the driver or the rider, pickup was confirmed by the assigned driver, and the ride is `in_progress`. Acceptance, approach, cancellation, and completion stay locked. The phone cannot unlock it with a local flag. Cancellation or completion stops capture, playback, and the server session.

## Limits

Recording starts only after the participant presses Start on an eligible ride. Mute, Stop, leaving the app, cancellation, and completion release the microphone. Audio is not saved. Speech recognition must be paced and then finalized, so a phrase is not translated while it is still being spoken.
