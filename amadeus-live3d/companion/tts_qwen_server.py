"""Local Qwen3-TTS service shared by the Live2D and Live3D companions.

The service binds its localhost port before loading weights so the second companion
reuses the same process instead of allocating a second copy of the model on the GPU.
"""
from __future__ import annotations

import io
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RUNTIME = Path(os.environ.get("AMADEUS_RUNTIME", r"W:\amadeus-runtime"))
os.environ.setdefault("HF_HOME", str(RUNTIME / "models" / "qwen3-tts" / "cache"))
MODEL_ID = "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice"
LOCAL_MODEL = RUNTIME / "models" / "qwen3-tts" / "Qwen3-TTS-12Hz-1.7B-CustomVoice"
MODEL_SOURCE = str(LOCAL_MODEL) if (LOCAL_MODEL / "config.json").is_file() else MODEL_ID
PORT = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 58325
SPEAKERS = ("Serena", "Vivian", "Ono_Anna", "Sohee", "Uncle_Fu", "Dylan", "Eric", "Ryan", "Aiden")
READY_MARKER = RUNTIME / "models" / "qwen3-tts" / "customvoice-1.7b.ready"
DEFAULT_INSTRUCT = "Говори живо, не монотонно. Эмоцию выбирай по смыслу: радость — тепло; грусть/сочувствие — мягко, тише и медленнее; удивление/вопрос — с любопытством и подъёмом интонации; объяснение — уверенно и ясно, с паузами по смыслу. Естественно, без переигрывания."

_model = None
_error = ""
_state = "starting"
_state_lock = threading.Lock()
_synthesis_lock = threading.Lock()
_ready_at = 0.0


def load_model() -> None:
    global _model, _error, _state, _ready_at
    try:
        import torch
        from qwen_tts import Qwen3TTSModel

        if torch.cuda.is_available():
            dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
            loaded = Qwen3TTSModel.from_pretrained(
                MODEL_SOURCE, device_map="cuda:0", dtype=dtype, attn_implementation="sdpa"
            )
        else:
            loaded = Qwen3TTSModel.from_pretrained(
                MODEL_SOURCE, device_map="cpu", dtype=torch.float32, attn_implementation="sdpa"
            )
        supported = {str(name).casefold() for name in (loaded.get_supported_speakers() or [])}
        if not supported.intersection(name.casefold() for name in SPEAKERS):
            raise RuntimeError("Модель Qwen не вернула список встроенных голосов.")
        _model = loaded
        _state = "ready"
        _ready_at = time.monotonic()
        READY_MARKER.parent.mkdir(parents=True, exist_ok=True)
        READY_MARKER.write_text(MODEL_ID + "\n", encoding="utf-8")
    except Exception as exc:
        _error = f"{type(exc).__name__}: {exc}"[:500]
        _state = "error"
        print(f"[qwen-tts] load failed: {_error}", file=sys.stderr, flush=True)


class Handler(BaseHTTPRequestHandler):
    server_version = "amadeus-qwen-tts/1"

    def log_message(self, *_args):
        pass

    def send_json(self, status: int, value: dict) -> None:
        payload = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def forbidden_page(self) -> bool:
        if self.headers.get("Origin") or self.headers.get("Sec-Fetch-Site") in ("cross-site", "same-site"):
            self.send_json(403, {"error": "forbidden"})
            return True
        return False

    def do_GET(self) -> None:
        if self.forbidden_page():
            return
        if self.path == "/health":
            self.send_json(200, {"ok": True, "ready": _state == "ready", "state": _state, "error": _error})
        elif self.path == "/voices":
            self.send_json(200, {"voices": list(SPEAKERS), "default": "Serena", "ready": _state == "ready", "error": _error})
        else:
            self.send_json(404, {"error": "not found"})

    def do_POST(self) -> None:
        if self.forbidden_page():
            return
        if self.path not in ("/synthesize", "/acquire", "/release"):
            self.send_json(404, {"error": "not found"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0") or 0)
            if size < 1 or size > 65536:
                raise ValueError("Запрос должен содержать не более 64 КБ текста.")
            data = json.loads(self.rfile.read(size).decode("utf-8"))
            if self.path in ("/acquire", "/release"):
                client = str(data.get("client") or "")
                if not client.isdigit() or len(client) > 10:
                    raise ValueError("Некорректный id клиента.")
                with self.server.clients_lock:
                    if self.path == "/acquire":
                        self.server.clients.add(client)
                    else:
                        self.server.clients.discard(client)
                    empty = not self.server.clients
                self.send_json(200, {"ok": True, "clients": len(self.server.clients)})
                if self.path == "/release" and empty:
                    def shutdown_if_unused() -> None:
                        time.sleep(2)
                        with self.server.clients_lock:
                            still_empty = not self.server.clients
                        if still_empty:
                            self.server.shutdown()
                    threading.Thread(target=shutdown_if_unused, daemon=True).start()
                return
            if self.path != "/synthesize":
                self.send_json(404, {"error": "not found"})
                return
            text = str(data.get("text") or "").strip()
            speaker = str(data.get("speaker") or "Serena")
            instruct = str(data.get("instruct") or DEFAULT_INSTRUCT).strip()[:300]
            if not text or len(text) > 2400:
                raise ValueError("Текст пустой или слишком длинный (максимум 2400 символов).")
            if speaker not in SPEAKERS:
                speaker = "Serena"
            deadline = time.monotonic() + 180
            while _state == "starting" and time.monotonic() < deadline:
                time.sleep(0.1)
            if _state != "ready" or _model is None:
                self.send_json(503, {"error": _error or "Модель Qwen ещё загружается."})
                return
            with _synthesis_lock:
                clips, sample_rate = _model.generate_custom_voice(
                    text=text, language="Russian", speaker=speaker, instruct=instruct
                )
            import soundfile as sf

            output = io.BytesIO()
            sf.write(output, clips[0], sample_rate, format="WAV", subtype="PCM_16")
            payload = output.getvalue()
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except Exception as exc:
            self.send_json(500, {"error": f"{type(exc).__name__}: {exc}"[:500]})


def main() -> None:
    if "--download" in sys.argv:
        load_model()
        if _state != "ready":
            raise SystemExit(_error or "Не удалось загрузить модель Qwen.")
        if "--smoke" in sys.argv:
            import soundfile as sf

            clips, sample_rate = _model.generate_custom_voice(
                text="Привет! Это проверка русского голоса Qwen.", language="Russian", speaker="Serena",
                instruct=DEFAULT_INSTRUCT
            )
            if not len(clips) or len(clips[0]) < sample_rate // 4:
                raise SystemExit("Qwen вернул слишком короткий аудиофайл.")
            sample = RUNTIME / "models" / "qwen3-tts" / "qwen-serena-check.wav"
            sample.parent.mkdir(parents=True, exist_ok=True)
            sf.write(sample, clips[0], sample_rate, subtype="PCM_16")
            print(f"Russian synthesis verified: {sample}", flush=True)
        print(f"Qwen ready: {MODEL_ID}", flush=True)
        return
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    server.allow_reuse_address = False
    server.daemon_threads = True
    server.clients = set()
    server.clients_lock = threading.Lock()
    started_at = time.monotonic()
    threading.Thread(target=load_model, name="qwen-model-loader", daemon=True).start()
    def reap_idle_service() -> None:
        while True:
            time.sleep(20)
            with server.clients_lock:
                for client in tuple(server.clients):
                    try:
                        os.kill(int(client), 0)
                    except (OSError, ValueError):
                        server.clients.discard(client)
                empty = not server.clients
            elapsed = time.monotonic() - started_at
            if _state == "starting" and elapsed > 300:
                server.shutdown()
                return
            if empty and _state in ("ready", "error") and time.monotonic() - _ready_at > 90:
                server.shutdown()
                return
    threading.Thread(target=reap_idle_service, name="qwen-client-reaper", daemon=True).start()
    print(f"[qwen-tts] server on 127.0.0.1:{PORT}; state=starting", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
