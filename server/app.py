"""GuessZi mini-program backend.

Provides two endpoints:
    GET  /api/today           -> returns the daily target index (no word leak)
    POST /api/score           -> body: { guess: str, targetIndex: int }
                                  -> { word, similarity, cosine, solved }
    POST /api/hint            -> body: { targetIndex, alreadyGuessed: [str], bestPct: float }
                                  -> { word, similarity }

Embeddings: BAAI bge-large-zh-v1.5 via sentence-transformers.
Similarity mapping: sigmoid centered at 0.55, k=10 (matches the web client).

Run locally:
    python -m venv .venv && source .venv/bin/activate  (or .venv\\Scripts\\activate on Windows)
    pip install -r requirements.txt
    python app.py     # serves on http://0.0.0.0:5050
"""

import math
import hashlib
import datetime as dt
from typing import List, Optional, Tuple

import numpy as np
from flask import Flask, request, jsonify
from flask_cors import CORS
from sentence_transformers import SentenceTransformer

from dictionary import DICTIONARY

MODEL_NAME = "BAAI/bge-large-zh-v1.5"
PORT = 5050

app = Flask(__name__)
CORS(app)

print(f"Loading model {MODEL_NAME} ...")
model = SentenceTransformer(MODEL_NAME)
print("Model loaded.")


_EMBED_CACHE: dict[str, np.ndarray] = {}


def warmup_dictionary() -> None:
    """Embed every dictionary word once so /api/hint stays under WeChat's
    60-second request timeout. ~661 words × ~50-100ms each = 30-60s."""
    print(f"Pre-warming embeddings for {len(DICTIONARY)} dictionary words...")
    import time
    t0 = time.time()
    # Batch encode is ~10x faster than one-by-one
    BATCH = 64
    for i in range(0, len(DICTIONARY), BATCH):
        chunk = DICTIONARY[i : i + BATCH]
        vecs = model.encode(chunk, normalize_embeddings=True, show_progress_bar=False)
        for w, v in zip(chunk, vecs):
            _EMBED_CACHE[w.strip()] = v
    print(f"Warmed {len(_EMBED_CACHE)} embeddings in {time.time() - t0:.1f}s.")


warmup_dictionary()


def get_embedding(word: str) -> np.ndarray:
    key = word.strip()
    if key in _EMBED_CACHE:
        return _EMBED_CACHE[key]
    vec = model.encode([key], normalize_embeddings=True)[0]
    _EMBED_CACHE[key] = vec
    return vec


def cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.dot(a, b))


def sim_to_pct(cos: float) -> float:
    """Sigmoid centered at 0.55, k=10. Matches the web client."""
    if cos <= 0.30:
        return 0.0
    if cos >= 0.999:
        return 100.0
    sigmoid = 1 / (1 + math.exp(-10 * (cos - 0.55)))
    pct = max(0.0, min(100.0, sigmoid * 100))
    return round(pct * 100) / 100  # 2-decimal precision


def target_index_for_date(d: Optional[dt.date] = None) -> int:
    if d is None:
        d = dt.date.today()
    day_key = d.isoformat()
    h = 0
    for ch in day_key:
        h = ((h << 5) - h + ord(ch)) & 0xFFFFFFFF
        if h & 0x80000000:
            h = h - 0x100000000
    return abs(h) % len(DICTIONARY)


@app.route("/api/today", methods=["GET"])
def today():
    """Return today's target index. The actual word is never sent to client."""
    idx = target_index_for_date()
    return jsonify({"targetIndex": idx, "dictSize": len(DICTIONARY)})


@app.route("/api/random_index", methods=["POST"])
def random_index():
    """Pick a random target index, optionally avoiding the current one."""
    body = request.get_json(silent=True) or {}
    avoid = body.get("avoid")
    import random
    if len(DICTIONARY) <= 1:
        return jsonify({"targetIndex": 0})
    while True:
        idx = random.randrange(len(DICTIONARY))
        if avoid is None or idx != avoid:
            return jsonify({"targetIndex": idx})


@app.route("/api/score", methods=["POST"])
def score():
    """Score a single guess against the target index."""
    body = request.get_json(silent=True) or {}
    guess = (body.get("guess") or "").strip()
    target_idx = body.get("targetIndex")

    if not guess:
        return jsonify({"error": "guess is required"}), 400
    if not isinstance(target_idx, int) or target_idx < 0 or target_idx >= len(DICTIONARY):
        return jsonify({"error": "invalid targetIndex"}), 400
    if len(guess) > 12:
        return jsonify({"error": "guess too long"}), 400

    target_word = DICTIONARY[target_idx]
    if guess == target_word:
        return jsonify({"word": guess, "similarity": 100.0, "cosine": 1.0, "solved": True})

    target_emb = get_embedding(target_word)
    guess_emb = get_embedding(guess)
    cos = cosine_sim(target_emb, guess_emb)
    pct = sim_to_pct(cos)
    return jsonify({"word": guess, "similarity": pct, "cosine": cos, "solved": False})


@app.route("/api/hint", methods=["POST"])
def hint():
    """Return a hint word: warmer than bestPct, semantically novel vs existing guesses."""
    body = request.get_json(silent=True) or {}
    target_idx = body.get("targetIndex")
    already = list(body.get("alreadyGuessed") or [])
    best_pct = float(body.get("bestPct") or 0)

    if not isinstance(target_idx, int) or target_idx < 0 or target_idx >= len(DICTIONARY):
        return jsonify({"error": "invalid targetIndex"}), 400

    target_word = DICTIONARY[target_idx]
    target_emb = get_embedding(target_word)
    guessed_set = set(already)

    # Score every dictionary word, exclude already-guessed and the target itself
    pool: List[Tuple[str, float, np.ndarray]] = []
    for i, word in enumerate(DICTIONARY):
        if word in guessed_set or i == target_idx:
            continue
        emb = get_embedding(word)
        cos = cosine_sim(target_emb, emb)
        pct = sim_to_pct(cos)
        pool.append((word, pct, emb))

    if not pool:
        return jsonify({"error": "no candidates"}), 404

    # Compute novelty: 1 - max cos similarity to existing guess embeddings
    guess_embs = [get_embedding(w) for w in already]
    enriched = []
    for word, pct, emb in pool:
        if guess_embs:
            max_sim = max(cosine_sim(emb, g) for g in guess_embs)
            novelty = max(0.0, min(1.0, 1 - max(0.0, (max_sim - 0.30) / 0.70)))
        else:
            novelty = 1.0
        enriched.append((word, pct, novelty))

    # Prefer warmer than bestPct + 1.5; pick most novel
    min_warmth = best_pct + 1.5
    warm = [(w, p, n) for (w, p, n) in enriched if p >= min_warmth]
    if warm:
        # Sort by novelty desc, then closest to bestPct + 4
        ideal = best_pct + 4
        warm.sort(key=lambda x: (-x[2] - 0.05 * (1 if abs(x[1] - ideal) < 4 else 0), abs(x[1] - ideal)))
        pick = warm[0]
    else:
        # Fallback: warmest available
        enriched.sort(key=lambda x: -x[1])
        pick = enriched[0]

    return jsonify({"word": pick[0], "similarity": pick[1]})


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"ok": True, "model": MODEL_NAME, "dict_size": len(DICTIONARY)})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=PORT, debug=False)
