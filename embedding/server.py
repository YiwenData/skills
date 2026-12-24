"""CPU-only embedding endpoint on the private quickstart network. No remote model loader."""
import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

ort.disable_telemetry_events()
MODEL = "bge-small-zh-v1.5"
DIM = 512
tokenizer = Tokenizer.from_file("tokenizer.json")
tokenizer.enable_truncation(max_length=512)
options = ort.SessionOptions()
options.intra_op_num_threads = 1
options.inter_op_num_threads = 1
options.add_session_config_entry("session.intra_op.allow_spinning", "0")
session = ort.InferenceSession(
    "model_int8.onnx", sess_options=options, providers=["CPUExecutionProvider"]
)


def vector(text):
    # Infer one text at a time to bound peak memory even for long definitions.
    tokens = tokenizer.encode(text)
    inputs = {
        "input_ids": np.array([tokens.ids], dtype=np.int64),
        "attention_mask": np.array([tokens.attention_mask], dtype=np.int64),
        "token_type_ids": np.array([tokens.type_ids], dtype=np.int64),
    }
    # BGE uses the final CLS representation, normalized for cosine search.
    hidden = session.run(["last_hidden_state"], inputs)[0][0, 0]
    norm = np.linalg.norm(hidden)
    if hidden.shape != (DIM,) or not np.isfinite(norm) or norm <= 0:
        raise RuntimeError("Invalid embedding output")
    return (hidden / norm).tolist(), len(tokens.ids)


def embed(body):
    if not isinstance(body, dict) or body.get("model") != MODEL:
        raise ValueError("Unsupported model")
    if body.get("dimensions", DIM) != DIM or body.get("encoding_format", "float") != "float":
        raise ValueError("Expected 512 float dimensions")
    texts = body.get("input")
    if isinstance(texts, str):
        texts = [texts]
    if not isinstance(texts, list) or not 1 <= len(texts) <= 32 or not all(
        isinstance(t, str) and 0 < len(t) <= 65536 for t in texts
    ):
        raise ValueError("Expected 1–32 nonempty texts")
    data, total = [], 0
    for i, text in enumerate(texts):
        values, count = vector(text)
        total += count
        data.append({"object": "embedding", "index": i, "embedding": values})
    return {"object": "list", "model": MODEL, "data": data,
            "usage": {"prompt_tokens": total, "total_tokens": total}}


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *args):
        # Neither input nor paths belong in the logs.
        pass

    def reply(self, status, obj):
        payload = json.dumps(obj, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path == "/health":
            self.reply(200, {"model": MODEL, "dimensions": DIM})
        elif self.path == "/v1/models":
            self.reply(200, {"object": "list", "data": [{"id": MODEL, "object": "model"}]})
        else:
            self.reply(404, {})

    def do_POST(self):
        if self.path != "/v1/embeddings":
            return self.reply(404, {})
        if self.headers.get_content_type() != "application/json":
            return self.reply(415, {})
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 1048576:
                return self.reply(413, {})
            response = embed(json.loads(self.rfile.read(length)))
        except (ValueError, RecursionError):
            return self.reply(400, {"error": {"message": "Invalid embedding request"}})
        except Exception:
            print("Local embedding inference failed", file=sys.stderr)
            return self.reply(500, {"error": {"message": "Local inference failed"}})
        self.reply(200, response)


if __name__ == "__main__":
    vector("业务概念")
    if sys.argv[1:] != ["--check"]:
        print("Local embedding ready:", MODEL, DIM)
        HTTPServer(("0.0.0.0", 8080), Handler).serve_forever()
