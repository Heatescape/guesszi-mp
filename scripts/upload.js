// Upload current miniprogram/ to the WeChat MP "开发版本" via miniprogram-ci.
// Reads the upload key from C:\Users\32538\.openclaw\secrets\ — never logged,
// never bundled into git.

const ci = require("miniprogram-ci");
const path = require("path");
const fs = require("fs");

const APPID = "wx9c997b051b480cd1";
const KEY_PATH = "C:\\Users\\32538\\.openclaw\\secrets\\private.wx9c997b051b480cd1.key";
const PROJECT_ROOT = path.resolve(__dirname, "..", "miniprogram");

(async () => {
  if (!fs.existsSync(KEY_PATH)) {
    console.error("[fatal] upload key not found at:", KEY_PATH);
    process.exit(1);
  }
  if (!fs.existsSync(PROJECT_ROOT)) {
    console.error("[fatal] miniprogram dir not found at:", PROJECT_ROOT);
    process.exit(1);
  }

  const project = new ci.Project({
    appid: APPID,
    type: "miniProgram",
    projectPath: PROJECT_ROOT,
    privateKeyPath: KEY_PATH,
    ignores: ["node_modules/**/*"],
  });

  // Version + description for "开发版本" tracking.
  // Auto-bumps patch on every upload so WeChat MP shows distinct versions
  // (--keep-version skips the bump if the caller already set one).
  const pkgPath = path.resolve(__dirname, "..", "package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  if (!process.argv.includes("--keep-version")) {
    const parts = (pkg.version || "0.1.0").split(".").map((n) => parseInt(n, 10));
    parts[2] = (parts[2] || 0) + 1;
    pkg.version = parts.join(".");
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
  }
  const version = pkg.version;
  const desc = (process.argv.find((a) => !a.startsWith("--")) ||
    `Friday auto-upload ${new Date().toISOString().slice(0, 16)}`);

  console.log(`Uploading miniprogram → AppID ${APPID}`);
  console.log(`  Version: ${version}`);
  console.log(`  Desc:    ${desc}`);
  console.log(`  Source:  ${PROJECT_ROOT}`);

  try {
    const result = await ci.upload({
      project,
      version,
      desc,
      setting: {
        es6: true,
        es7: true,
        minify: true,
        codeProtect: false,
        autoPrefixWXSS: true,
      },
      onProgressUpdate: (info) => {
        if (info && typeof info === "object" && info._msg) {
          console.log("  ·", info._msg);
        }
      },
    });
    console.log("\n✅ Upload succeeded.");
    if (result && result.subPackageInfo) {
      const total = result.subPackageInfo.reduce((s, p) => s + (p.size || 0), 0);
      console.log(`  Total package size: ${(total / 1024).toFixed(1)} KB`);
    }
    console.log("\nNext: open mp.weixin.qq.com → 版本管理 → 开发版本 to see it,");
    console.log("      or scan a 体验版 QR after promoting it.");
  } catch (err) {
    console.error("\n❌ Upload failed:");
    console.error(err && err.message ? err.message : err);
    if (err && err.errCode) console.error("  errCode:", err.errCode);
    process.exit(1);
  }
})();
