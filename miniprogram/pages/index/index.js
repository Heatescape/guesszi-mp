const api = require("../../utils/api.js");

const STORAGE_KEY = "guesszi_state_v1";
const MAX_HINTS_PER_GAME = 3;

function todayKey() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function loadState() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY);
    if (!raw) return null;
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (parsed.date !== todayKey()) return null;
    return parsed;
  } catch (e) {
    return null;
  }
}

function saveState(state) {
  wx.setStorageSync(STORAGE_KEY, state);
}

function genId() {
  return Date.now() + "-" + Math.random().toString(36).slice(2, 6);
}

Page({
  data: {
    loading: true,
    error: "",
    submitting: false,
    hintLoading: false,
    solved: false,
    targetIndex: null,
    dictSize: 0,
    guesses: [],
    sortedGuesses: [],
    currentInput: "",
    latestId: null,
    bestPctDisplay: "0.00",
    hintCount: 0,
    hintsRemaining: 3,
    hintsExhausted: false
  },

  async onLoad() {
    const saved = loadState();
    let targetIndex;
    let guesses = [];
    let solved = false;
    let dictSize = 0;

    try {
      if (saved && typeof saved.targetIndex === "number") {
        targetIndex = saved.targetIndex;
        guesses = saved.guesses || [];
        solved = !!saved.solved;
        dictSize = saved.dictSize || 0;
      } else {
        // Random target per user/session — not date-based.
        // Falls back to /api/today for dictSize info.
        const [randomRes, todayRes] = await Promise.all([
          api.getRandomIndex(),
          api.getToday()
        ]);
        targetIndex = randomRes.targetIndex;
        dictSize = todayRes.dictSize;
      }

      // If we don't yet have dictSize cached, fetch it.
      if (!dictSize) {
        try {
          const today = await api.getToday();
          dictSize = today.dictSize;
        } catch (e) { /* non-fatal */ }
      }

      this.setData({
        loading: false,
        targetIndex,
        guesses,
        solved,
        dictSize
      });
      this._refreshDerived();
      this._persist();
    } catch (e) {
      this.setData({ loading: false, error: "无法连接服务: " + (e.errMsg || e.message || e) });
    }
  },

  onInput(ev) {
    this.setData({ currentInput: ev.detail.value });
  },

  async onSubmit() {
    const word = (this.data.currentInput || "").trim();
    if (!word) return;
    if (this.data.solved || this.data.submitting) return;
    if (this.data.guesses.some((g) => g.word === word)) {
      this.setData({ error: '已经猜过 "' + word + '" 了' });
      return;
    }

    this.setData({ submitting: true, error: "" });
    try {
      const res = await api.scoreGuess(word, this.data.targetIndex);
      const newGuess = {
        id: genId(),
        word: res.word,
        similarity: res.similarity,
        cosine: res.cosine,
        ts: Date.now()
      };
      const guesses = [...this.data.guesses, newGuess];
      const solved = this.data.solved || res.solved === true;
      this.setData({ guesses, solved, currentInput: "", latestId: newGuess.id });
      this._refreshDerived();
      this._persist();
    } catch (e) {
      this.setData({ error: "请求失败: " + (e.errMsg || e.message || e) });
    } finally {
      this.setData({ submitting: false });
    }
  },

  async onHint() {
    if (this.data.solved || this.data.hintLoading) return;

    const hintsUsed = this.data.guesses.filter(g => g.isHint).length;
    const remaining = MAX_HINTS_PER_GAME - hintsUsed;
    if (remaining <= 0) {
      this.setData({ error: `本局提示已用完(每局最多 ${MAX_HINTS_PER_GAME} 次)` });
      return;
    }

    // Confirm before consuming a hint
    const ok = await new Promise((r) => {
      wx.showModal({
        title: "使用提示?",
        content: `确认用 1 次提示?(剩余 ${remaining}/${MAX_HINTS_PER_GAME})`,
        confirmText: "用",
        cancelText: "不用",
        success: (res) => r(res.confirm),
        fail: () => r(false)
      });
    });
    if (!ok) return;

    this.setData({ hintLoading: true, error: "" });
    try {
      const bestPct = this.data.guesses.length > 0
        ? Math.max.apply(null, this.data.guesses.map((g) => g.similarity))
        : 0;
      const alreadyGuessed = this.data.guesses.map((g) => g.word);
      const res = await api.requestHint(this.data.targetIndex, alreadyGuessed, bestPct);
      const newGuess = {
        id: genId(),
        word: res.word,
        similarity: res.similarity,
        ts: Date.now(),
        isHint: true
      };
      const guesses = [...this.data.guesses, newGuess];
      this.setData({ guesses, latestId: newGuess.id });
      this._refreshDerived();
      this._persist();
    } catch (e) {
      this.setData({ error: "提示请求失败: " + (e.errMsg || e.message || e) });
    } finally {
      this.setData({ hintLoading: false });
    }
  },

  async onReset() {
    const ok = await new Promise((r) => {
      wx.showModal({
        title: "确认重置",
        content: "会换一个新的谜底,清空当前猜测。",
        success: (res) => r(res.confirm),
        fail: () => r(false)
      });
    });
    if (!ok) return;

    try {
      const res = await api.getRandomIndex(this.data.targetIndex);
      this.setData({
        targetIndex: res.targetIndex,
        guesses: [],
        solved: false,
        latestId: null,
        currentInput: "",
        error: ""
      });
      this._refreshDerived();
      this._persist();
    } catch (e) {
      this.setData({ error: "重置失败: " + (e.errMsg || e.message || e) });
    }
  },

  _refreshDerived() {
    const sorted = [...this.data.guesses].sort((a, b) => b.similarity - a.similarity);
    const sortedDisplay = sorted.map((g) => ({
      ...g,
      similarityDisplay: g.similarity === 0 ? "0.00" : g.similarity.toFixed(2)
    }));
    const bestPct = this.data.guesses.length > 0
      ? Math.max.apply(null, this.data.guesses.map((g) => g.similarity))
      : 0;
    const hintCount = this.data.guesses.filter((g) => g.isHint).length;
    const hintsRemaining = Math.max(0, MAX_HINTS_PER_GAME - hintCount);

    this.setData({
      sortedGuesses: sortedDisplay,
      bestPctDisplay: bestPct.toFixed(2),
      hintCount,
      hintsRemaining,
      hintsExhausted: hintsRemaining === 0
    });
  },

  _persist() {
    saveState({
      date: todayKey(),
      targetIndex: this.data.targetIndex,
      guesses: this.data.guesses,
      solved: this.data.solved,
      dictSize: this.data.dictSize
    });
  }
});
