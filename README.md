# GuessZi — Chinese Semantic Word Game (WeChat Mini Program)

**[English](README.md)** &nbsp;·&nbsp; [中文](README.zh-CN.md)

> Semantle-style Chinese word-guessing game. WeChat Mini Program version, dev build live since 2026-05-03 ✅

[![status](https://img.shields.io/badge/status-live%20on%20WeChat-success)](https://mp.weixin.qq.com)
[![dict](https://img.shields.io/badge/dict-661%20words-blue)]()
[![model](https://img.shields.io/badge/model-bge--large--zh--v1.5-orange)]()

## What It Is

A WeChat Mini Program. You type a Chinese word, the system returns a similarity score (0–100%) — the higher, the closer to today's secret answer. Unlimited guesses until 100%. Stuck? Tap 💡 hint (3 per game).

**Highlights:**
- ✨ **Per-user random target** (not the same daily word for everyone)
- 💡 **Smart hints** — novelty-aware algorithm avoids handing you three near-synonym candidates
- 🌐 **661-word vocabulary** spanning 60+ categories: food, tech, school, emotions, abstract concepts, internet slang
- 🧠 **BAAI bge-large-zh-v1.5** (1024-dim semantic embeddings) inferred server-side
- 📱 **Full mobile UX**, native WeChat Mini Program

---

## Why Two Topologies for the Same Game

- [**guesszi**](https://github.com/Heatescape/guesszi) — Web version. Runs `bge-small-zh-v1.5` **in the browser** via `transformers.js` (zero backend, zero API cost).
- **guesszi-mp** (this repo) — WeChat Mini Program. Runs `bge-large-zh-v1.5` **server-side** via Flask **because the WeChat runtime doesn't support transformers.js**.

Same product, different deployment topology, decided entirely by platform constraints. The Mini Program version uses the larger model (1024-dim vs 384-dim) since server inference removes the model-size bottleneck.

---

## Repo Structure

```
guesszi-mp/
├── miniprogram/         # WeChat Mini Program frontend (WXML/WXSS/JS)
│   ├── pages/index/
│   ├── utils/api.js     # backend client wrapper
│   ├── app.js / app.json / app.wxss
│   └── project.config.json    ← put your AppID here
├── server/              # Flask backend
│   ├── app.py
│   ├── dictionary.py    # 661-word vocabulary (synced from web version)
│   └── requirements.txt
└── README.md
```

---

## Run the Backend (Local)

```bash
cd server
python -m venv .venv
.venv\Scripts\activate    # Windows;  Mac/Linux: source .venv/bin/activate
pip install -r requirements.txt
python app.py             # http://0.0.0.0:5050
```

First run downloads the bge-large-zh-v1.5 model (~1 GB raw, cached in Hugging Face).

Sanity-check:
```bash
curl http://localhost:5050/api/health
curl http://localhost:5050/api/today
curl -X POST http://localhost:5050/api/score -H "Content-Type: application/json" -d '{"guess": "苹果", "targetIndex": 5}'
```

---

## Expose the Backend (for Dev Testing)

WeChat Mini Programs cannot call `localhost`, but they can call any HTTPS domain. For development, use Cloudflare Tunnel:

```bash
# in another terminal
cloudflared tunnel --url http://localhost:5050
```

You get a `https://xxx-yyy.trycloudflare.com` URL — paste it as `apiBase` in `miniprogram/app.js`.

---

## Mini Program Frontend (Dev Mode)

### 1. Register a WeChat Mini Program account

Go to https://mp.weixin.qq.com → register → choose 「小程序」(Mini Program) account type → personal entity is fine.

After registration: log in → 开发管理 → 开发设置 → copy your **AppID** (format `wx1234abcd...`).

Put the AppID into `miniprogram/project.config.json` (replace `REPLACE_WITH_YOUR_WECHAT_MP_APPID`).

### 2. Install WeChat Developer Tools

Download from https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html

### 3. Import the project

- Open WeChat Developer Tools → 「+」 → Import Project
- Project directory: the `miniprogram/` subfolder of this repo
- AppID auto-loads from `project.config.json`
- Confirm

### 4. Disable domain validation (dev mode only)

In the tool → 详情 → 本地设置 → tick:
- ✅ 不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书 (do not validate domains/TLS)

This lets dev mode hit any HTTPS backend (including the Cloudflare tunnel URL above).

### 5. Run

Click 「编译」(Compile) in the tool. Play GuessZi in the simulator.

### 6. Real-device debugging

Click 「真机调试」(Device Debug) → scan QR with WeChat → play on your phone (still dev mode).

---

## Production Release (later, not urgent)

To publish for all users, you need:

1. **ICP filing for the backend domain** — Tencent Cloud / Aliyun have step-by-step guides; takes 7–20 days
2. **Configure 「服务器域名」 whitelist in MP backend** (mp.weixin.qq.com → 开发设置 → 服务器域名)
3. **Submit code for review** (WeChat Developer Tools → 上传代码 → 提交审核)
4. **Choose category**: 工具类 → 实用工具 (utility tools — GuessZi isn't classified as GenAI, no AIGC tag needed)

---

## Technical Details

- Server uses BAAI/bge-large-zh-v1.5 (1024-dim, L2-normalized output)
- Similarity mapping: sigmoid(cos, center=0.55, k=10) — identical to the web version
- Hint algorithm: novelty-aware, prioritises candidates semantically distant from prior guesses
- 661-word vocabulary kept in sync with the web version (`server/dictionary.py`)

---

## Built By

Built by Friday for [Heatescape](https://github.com/Heatescape) on 2026-05-03 — Tony asked Friday to port the web version to WeChat Mini Program. **Friday wrote all the code + project structure, Tony only handles the WeChat account / AppID / submission steps.**
