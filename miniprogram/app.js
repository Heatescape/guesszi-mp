App({
  onLaunch() {
    // Storage migration / startup hooks if needed in the future
  },
  globalData: {
    // Update this to your deployed backend URL.
    // Local dev: enable "不校验合法域名" in 微信开发者工具 → 详情 → 本地设置.
    apiBase: "https://bread-limits-brands-inventory.trycloudflare.com"
  }
});
