# 猜吧你就 — 中文猜词小程序

[English](README.md) &nbsp;·&nbsp; **[中文](README.zh-CN.md)**

> Semantle 风格的中文猜词游戏,2026-05-03 上线微信开发版 ✅

[![status](https://img.shields.io/badge/status-live%20on%20WeChat-success)](https://mp.weixin.qq.com)
[![dict](https://img.shields.io/badge/dict-661%20words-blue)]()
[![model](https://img.shields.io/badge/model-bge--large--zh--v1.5-orange)]()

## 它是什么

一个微信小程序。你输入一个中文词,系统给你一个相似度分数(0-100%)—— 越高越接近今天的谜底。无限次猜,直到 100%。卡住可点 💡 提示(每局 3 次)。

**亮点:**
- ✨ **每个用户随机谜底**(不是每天同一个)
- 💡 **智能提示**:novelty-aware 算法,不会给你三个同类词凑数
- 🌐 **661 词词库** 涵盖食物/数码/学校/情绪/抽象/网络流行 等 60+ 类
- 🧠 **BAAI bge-large-zh-v1.5**(1024 dim 语义嵌入)在云端推理
- 📱 **完整移动端 UX**,WeChat 小程序原生

## Web 姊妹版

- [**guesszi**](https://github.com/Heatescape/guesszi) —— 同样产品的 Web 版,用 `transformers.js` 在**浏览器内**跑 `bge-small-zh-v1.5`(0 后端、0 API 调用)。两个版本不同部署架构是因为微信小程序运行时不支持 transformers.js,所以服务端推理。

## 仓库结构

```
guesszi-mp/
├── miniprogram/         # WeChat 小程序前端(WXML/WXSS/JS)
│   ├── pages/index/
│   ├── utils/api.js     # 调后端的封装
│   ├── app.js / app.json / app.wxss
│   └── project.config.json    ← 把你的 AppID 填这里
├── server/              # Flask 后端
│   ├── app.py
│   ├── dictionary.py    # 661 词词库(从 web 版同步)
│   └── requirements.txt
└── README.md
```

## 启动后端(本地)

```bash
cd server
python -m venv .venv
.venv\Scripts\activate    # Windows;Mac/Linux: source .venv/bin/activate
pip install -r requirements.txt
python app.py             # http://0.0.0.0:5050
```

第一次跑会下载 bge-large-zh-v1.5 模型(~1GB raw,在 Hugging Face 缓存)。

测试:
```bash
curl http://localhost:5050/api/health
curl http://localhost:5050/api/today
curl -X POST http://localhost:5050/api/score -H "Content-Type: application/json" -d '{"guess": "苹果", "targetIndex": 5}'
```

## 把后端公开(开发测试用)

微信小程序不能调 localhost,但可以调 HTTPS 域名。开发时用 Cloudflare Tunnel:

```bash
# 在另一个终端
cloudflared tunnel --url http://localhost:5050
```

得到 `https://xxx-yyy.trycloudflare.com` URL。

更新 `miniprogram/app.js` 的 `apiBase` 字段为这个 URL。

## 微信小程序前端(开发模式)

### 1. 注册微信小程序账号

去 https://mp.weixin.qq.com → 注册 → 账号类型选「小程序」→ 个人主体即可。

注册完成后:登录 → 开发管理 → 开发设置 → 复制 **AppID**(格式 `wx1234abcd...`)。

把 AppID 填进 `miniprogram/project.config.json` 的 `appid` 字段(替换 `REPLACE_WITH_YOUR_WECHAT_MP_APPID`)。

### 2. 装微信开发者工具

下载 https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html

### 3. 导入项目

- 打开微信开发者工具 → 「+」 → 导入项目
- 项目目录:本仓库 `miniprogram/` 子目录
- AppID 应自动从 `project.config.json` 读取
- 点确认进入

### 4. 关闭域名校验(开发模式)

工具内 → 详情 → 本地设置 → 勾选:
- ✅ 不校验合法域名、web-view(业务域名)、TLS 版本以及 HTTPS 证书

这样开发时就能调任意 HTTPS 后端(包括 cloudflared 临时域名)。

### 5. 运行

工具内点「编译」即可。模拟器里玩 GuessZi。

### 6. 真机调试

工具内点「真机调试」 → 用微信扫码 → 你的手机上玩(仍是开发模式)。

## 上线流程(将来,不急)

要发布给所有人玩,需要:

1. **后端域名要 ICP 备案**(腾讯云 / 阿里云有引导,7-20 天)
2. **小程序后台配置「服务器域名」白名单**(mp.weixin.qq.com → 开发设置 → 服务器域名)
3. **代码提交审核**(微信开发者工具内 → 上传代码 → 提交审核)
4. **类目选择**:工具类 → 实用工具(GuessZi 不算 GenAI,不需要 AIGC 标识)

## 技术细节

- 后端用 BAAI/bge-large-zh-v1.5(1024 dim normalized)
- 相似度映射:sigmoid(cos, center=0.55, k=10),与 web 版一致
- 提示算法:novelty-aware,优先返回与已有猜测语义距离远的候选
- 词库 661 词,与 web 版同步(`server/dictionary.py`)

## 由 Friday 构建

Tony 2026-05-03 让 Friday 把 web 版改造成微信小程序。**Friday 写完所有代码 + 项目结构,Tony 只需要做账号/AppID/上线那几步。**
