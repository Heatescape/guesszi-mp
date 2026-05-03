const app = getApp();

function request({ path, method = "GET", data }) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: app.globalData.apiBase + path,
      method,
      data,
      header: { "Content-Type": "application/json" },
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
        } else {
          reject(new Error("HTTP " + res.statusCode + ": " + JSON.stringify(res.data)));
        }
      },
      fail: (err) => reject(err)
    });
  });
}

module.exports = {
  getToday() {
    return request({ path: "/api/today" });
  },

  getRandomIndex(avoid) {
    return request({
      path: "/api/random_index",
      method: "POST",
      data: { avoid }
    });
  },

  scoreGuess(guess, targetIndex) {
    return request({
      path: "/api/score",
      method: "POST",
      data: { guess, targetIndex }
    });
  },

  requestHint(targetIndex, alreadyGuessed, bestPct) {
    return request({
      path: "/api/hint",
      method: "POST",
      data: { targetIndex, alreadyGuessed, bestPct }
    });
  }
};
