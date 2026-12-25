# Speech

Turns a short recording into text, for the mic in the dish search and in Genie.

| Input | Logic | Output |
| --- | --- | --- |
| a recording, up to 4 MB | the first model that isn't at its limit writes it down | `{"text": "Chicken biryani."}` |

```
POST /api/transcribe
Content-Type: audio/webm        (or audio/mp4, audio/ogg, audio/wav)
```

The body is the audio itself. It needs a login and is limited to 20 a minute. Recordings are not stored.
Whisper makes words up for silence ("Thank you."), so the web app only sends a recording in which it heard a voice.

| Refusal | When |
| --- | --- |
| 413 `too_long` | over 4 MB |
| 415 `not_audio` | another content type |
| 503 `speech_busy` | every model failed or is at its limit |
| 503 `speech_offline` | no key is set, or `TWIGGY_GENIE_ENABLED` is false |

## Models

Tried in order: each of `TWIGGY_GROQ_SPEECH_MODELS`, then each of `TWIGGY_OPENAI_SPEECH_MODELS`.

| Model | Why |
| --- | --- |
| `whisper-large-v3` on Groq | the more accurate Whisper |
| `whisper-large-v3-turbo` on Groq | has its own limit, so it helps when the first is used up. Our free account gets 10 requests a minute of each |
| `gpt-transcribe` on OpenAI | paid. OpenAI shuts its own `whisper-1` down on 26 February 2027 and recommends this instead |

The names of the dishes are sent along as a hint, so they are spelled as on the menus.
