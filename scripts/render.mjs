import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function getArg(flag, fallback = null) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  const prefix = `${flag}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

function findRuntimePuppeteer(runtimeRoot) {
  const out = [];
  if (!runtimeRoot || !fs.existsSync(runtimeRoot)) return out;
  const direct = path.join(runtimeRoot, "node_modules", "puppeteer-core");
  if (fs.existsSync(direct)) out.push(direct);
  const appsDir = path.join(runtimeRoot, "apps");
  if (fs.existsSync(appsDir)) {
    const entries = fs.readdirSync(appsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => {
        const full = path.join(appsDir, d.name, "node_modules", "puppeteer-core");
        let mtime = 0;
        try {
          if (fs.existsSync(full)) mtime = fs.statSync(full).mtimeMs;
        } catch {
          mtime = 0;
        }
        return { full, mtime };
      })
      .filter((item) => item.mtime > 0)
      .sort((a, b) => b.mtime - a.mtime);
    for (const item of entries) out.push(item.full);
  }
  return out;
}

function resolvePuppeteer(projectDir) {
  const candidates = [];
  if (process.env.PUPPETEER_PATH) candidates.push(process.env.PUPPETEER_PATH);
  if (process.env.OPENMOTION_RUNTIME) {
    candidates.push(...findRuntimePuppeteer(process.env.OPENMOTION_RUNTIME));
  }

  for (const startDir of [__dirname, projectDir]) {
    let cur = path.resolve(startDir);
    for (let depth = 0; depth < 5; depth++) {
      candidates.push(...findRuntimePuppeteer(path.join(cur, "OpenMotion", "runtime")));
      candidates.push(...findRuntimePuppeteer(path.join(cur, "runtime")));
      const parent = path.dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
  }

  candidates.push(
    path.join(projectDir, "node_modules", "puppeteer-core"),
    path.join(projectDir, "node_modules", "puppeteer"),
    "puppeteer-core",
    "puppeteer"
  );

  try {
    const globalRoot = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
    if (globalRoot) {
      candidates.push(
        path.join(globalRoot, "puppeteer-core"),
        path.join(globalRoot, "puppeteer")
      );
    }
  } catch {
    // Ignore if npm is unavailable
  }

  const seen = new Set();
  for (const mod of candidates) {
    if (!mod || seen.has(mod)) continue;
    seen.add(mod);
    try {
      return require(mod);
    } catch {
      // Try next candidate
    }
  }
  throw new Error(
    "Cannot find puppeteer-core or puppeteer. Install it (`npm i puppeteer-core`) or set PUPPETEER_PATH."
  );
}

function resolveChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.HYPERFRAMES_BROWSER_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function formatCropSpec(cropSpec, width, height) {
  if (!cropSpec) return null;
  if (cropSpec === "center") {
    const cropSize = Math.min(480, Math.round(Math.min(width, height) * 0.42));
    const cx = Math.max(0, Math.round((width - cropSize) * 0.5));
    const cy = Math.max(0, Math.round((height - cropSize) * 0.5));
    return `${cropSize}:${cropSize}:${cx}:${cy}`;
  }
  if (Array.isArray(cropSpec) && cropSpec.length === 4) {
    return cropSpec.map((n) => Math.round(Number(n))).join(":");
  }
  if (typeof cropSpec === "string" && /^\d+:\d+:\d+:\d+$/.test(cropSpec.trim())) {
    return cropSpec.trim();
  }
  throw new Error(`Invalid crop spec: ${JSON.stringify(cropSpec)} (expected "center", [w,h,x,y], or "w:h:x:y")`);
}

function runCrop(srcPng, dstPng, cropStr) {
  execFileSync("ffmpeg", [
    "-y",
    "-loglevel", "warning",
    "-i", srcPng,
    "-vf", `crop=${cropStr}`,
    "-frames:v", "1",
    "-update", "1",
    dstPng
  ], { stdio: "inherit" });
}

function checkFontGate(info, allowFallback) {
  if (!info || allowFallback) return;
  const failed = [];
  for (const key of ["fontsOk", "monoOk", "cjkOk"]) {
    if (key in info && info[key] === false) {
      failed.push(key);
    }
  }
  if (failed.length > 0) {
    throw new Error(
      `Font preflight failed (${failed.join(", ")}=false). Verify font files/MIME or pass --allow-font-fallback.`
    );
  }
}

async function auditQaBounds(page, sec) {
  const res = await page.evaluate((t) => {
    if (typeof window.getQaBounds !== "function") return null;
    return window.getQaBounds(t);
  }, sec);
  if (!res) return;
  const entries = Array.isArray(res) ? res : [res];
  for (const item of entries) {
    if (!item) continue;
    const label = item.name || "bounds";
    const status = item.clipped ? "CLIPPED" : (item.inSafeFrame === false ? "UNSAFE_MARGIN" : "OK");
    if (status !== "OK") {
      console.warn(`FRAMING_WARN @ ${sec.toFixed(2)}s [${label}]: ${status} ${JSON.stringify(item.bounds || {})}`);
    } else {
      console.log(`FRAMING_OK @ ${sec.toFixed(2)}s [${label}]`);
    }
  }
}

async function renderPipedEncode(page, canvas, ffmpegArgs, totalFrames, fps) {
  const ff = spawn("ffmpeg", ffmpegArgs, { stdio: ["pipe", "inherit", "pipe"] });
  const stderrChunks = [];
  ff.stderr.on("data", (d) => stderrChunks.push(d));

  const exitPromise = new Promise((resolve, reject) => {
    ff.on("error", reject);
    ff.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}:\n${Buffer.concat(stderrChunks).toString("utf8")}`));
    });
  });

  const t0 = Date.now();
  try {
    for (let f = 0; f < totalFrames; f++) {
      const t = f / fps;
      await page.evaluate((sec) => window.seek(sec), t);
      const pngBuf = await canvas.screenshot({ type: "png" });
      if (!ff.stdin.write(pngBuf)) {
        await new Promise((resolve) => ff.stdin.once("drain", resolve));
      }
      if ((f + 1) % 50 === 0 || f === totalFrames - 1) {
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`Rendered ${f + 1}/${totalFrames} frames (${elapsed}s)`);
      }
    }
  } finally {
    ff.stdin.end();
  }

  await exitPromise;
}

function verifyVideoWithFfprobe(outMp4) {
  const raw = execFileSync("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration,size,bit_rate:stream=codec_type,codec_name,pix_fmt,width,height,r_frame_rate,sample_rate,channels",
    "-of", "json",
    outMp4
  ], { encoding: "utf8" });
  const parsed = JSON.parse(raw);
  const vStream = (parsed.streams || []).find((s) => s.codec_type === "video") || {};
  const aStream = (parsed.streams || []).find((s) => s.codec_type === "audio") || null;
  const summary = {
    file: outMp4,
    width: vStream.width,
    height: vStream.height,
    fps: vStream.r_frame_rate,
    codec: vStream.codec_name,
    pix_fmt: vStream.pix_fmt,
    duration_s: Number(parsed.format?.duration || 0).toFixed(3),
    size_mb: (Number(parsed.format?.size || 0) / (1024 * 1024)).toFixed(2),
    bitrate_mbps: (Number(parsed.format?.bit_rate || 0) / 1e6).toFixed(2),
    audio: aStream ? `${aStream.codec_name} ${aStream.sample_rate}Hz ch=${aStream.channels}` : "none"
  };
  console.log("VIDEO_CHECK:", JSON.stringify(summary));
}

const projectDir = path.resolve(getArg("--dir", process.cwd()));
const entryFile = getArg("--entry", "film.html");
const beatsPath = path.resolve(projectDir, getArg("--beats", "beats.json"));
const isContactSheet = hasFlag("--contact-sheet");
const shotArg = getArg("--shot", null);
const shotCropArg = getArg("--crop", null);
const qaDir = path.resolve(getArg("--qa-dir", path.join(projectDir, "_qa")));
const outMp4 = path.resolve(getArg("--out", path.join(projectDir, "output.mp4")));
const audioPath = path.resolve(getArg("--audio", path.join(projectDir, "audio_master.wav")));
const profile = getArg("--profile", "web");
const crf = getArg("--crf", "16");
const explicitMaxrate = getArg("--maxrate", null);
const maxrate = explicitMaxrate !== null ? explicitMaxrate : (profile === "master" ? null : "24M");
const keepFrames = hasFlag("--keep-frames");
const allowFontFallback = hasFlag("--allow-font-fallback");

if (!fs.existsSync(beatsPath)) {
  throw new Error(`Missing beats file: ${beatsPath}`);
}
const beats = JSON.parse(fs.readFileSync(beatsPath, "utf8"));
const requireHdr = hasFlag("--require-hdr") || beats.requireHdr === true;
const width = Number(beats.width) || 1600;
const height = Number(beats.height) || 1200;
const fps = Number(beats.fps) || 30;
const duration = Number(beats.duration) || 10;
const totalFrames = Number(beats.totalFrames) || Math.round(duration * fps);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg"
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  if (urlPath === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  const rel = urlPath === "/" ? entryFile : urlPath.replace(/^\/+/, "");
  const full = path.resolve(projectDir, rel);
  if (!full.startsWith(projectDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(full).pipe(res);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const puppeteer = resolvePuppeteer(projectDir);
const executablePath = resolveChromeExecutable();
const launchArgs = [
  "--use-gl=angle",
  "--enable-webgl",
  "--ignore-gpu-blocklist",
  "--no-sandbox"
];
if (process.platform === "win32") {
  launchArgs.push("--use-angle=d3d11");
}

const browser = await puppeteer.launch({
  ...(executablePath ? { executablePath } : {}),
  headless: "new",
  args: launchArgs
});

const page = await browser.newPage();
await page.setViewport({ width, height, deviceScaleFactor: 1 });

const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));

let FRAMES_DIR = null;

try {
  await page.goto(`${baseUrl}/${entryFile}`, { waitUntil: "networkidle0" });
  const info = await page.evaluate(async () => {
    if (window.__readyPromise) return await window.__readyPromise;
    return {
      fontsOk: true,
      caps: window.MacroScreenEngine ? window.MacroScreenEngine.getCapabilities() : null
    };
  });
  console.log("Engine ready:", JSON.stringify(info));
  if (info?.caps && !info.caps.hdrFloat) {
    if (requireHdr) {
      throw new Error("RGBA16F HDR float FBO is required (--require-hdr) but unavailable on this GPU.");
    }
    console.warn("Warning: RGBA16F unavailable on this GPU; using RGBA8 packed HDR fallback.");
  }
  checkFontGate(info, allowFontFallback);

  const canvas = (await page.$("#gl-out")) || (await page.$("canvas"));
  if (!canvas) throw new Error("No output <canvas> found on page");

  if (shotArg !== null) {
    fs.mkdirSync(qaDir, { recursive: true });
    const times = shotArg
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));
    if (times.length === 0) throw new Error(`No valid timestamps in --shot "${shotArg}"`);
    const cropStr = shotCropArg ? formatCropSpec(shotCropArg, width, height) : null;

    for (const sec of times) {
      await page.evaluate((s) => window.seek(s), sec);
      await auditQaBounds(page, sec);
      const tag = sec.toFixed(2).replace(".", "p");
      const fullOut = path.join(qaDir, `shot_${tag}s.png`);
      await canvas.screenshot({ path: fullOut });
      console.log(`Saved shot: ${fullOut}`);
      if (cropStr) {
        const cropOut = path.join(qaDir, `shot_${tag}s_crop.png`);
        runCrop(fullOut, cropOut, cropStr);
        console.log(`Saved crop: ${cropOut}`);
      }
    }
  } else if (isContactSheet) {
    const times = Array.isArray(beats.contactSheetTimes) && beats.contactSheetTimes.length > 0
      ? beats.contactSheetTimes.map(Number).filter(Number.isFinite)
      : Array.from({ length: 9 }, (_, i) => Number(((duration * (i + 0.5)) / 9).toFixed(2)));

    const n = times.length;
    const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4;
    const rows = Math.ceil(n / cols);
    const tileW = cols <= 3 ? 640 : 480;
    const tileH = Math.max(240, Math.round((tileW * height) / width) & ~1);
    const gap = 8;

    await page.evaluate(({ cols, rows, tileW, tileH, gap }) => {
      const sheet = document.createElement("canvas");
      sheet.id = "__cs_grid";
      sheet.width = cols * tileW + (cols + 1) * gap;
      sheet.height = rows * tileH + (rows + 1) * gap;
      sheet.style.display = "none";
      const ctx = sheet.getContext("2d");
      ctx.fillStyle = "#08090d";
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      document.body.appendChild(sheet);
    }, { cols, rows, tileW, tileH, gap });

    fs.mkdirSync(qaDir, { recursive: true });
    let firstPng = null;
    let lastPng = null;

    for (let i = 0; i < n; i++) {
      const sec = times[i];
      await page.evaluate((s) => window.seek(s), sec);
      await auditQaBounds(page, sec);

      const col = i % cols;
      const row = Math.floor(i / cols);
      await page.evaluate(({ idx, secVal, col, row, tileW, tileH, gap }) => {
        const src = document.querySelector("#gl-out") || document.querySelector("canvas");
        const sheet = document.getElementById("__cs_grid");
        const ctx = sheet.getContext("2d");
        const dx = gap + col * (tileW + gap);
        const dy = gap + row * (tileH + gap);
        ctx.drawImage(src, dx, dy, tileW, tileH);

        const label = `${String(idx + 1).padStart(2, "0")} · ${secVal.toFixed(2)}s`;
        ctx.font = "600 14px monospace";
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = "rgba(8, 10, 14, 0.78)";
        ctx.fillRect(dx + 8, dy + 8, tw + 16, 24);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
        ctx.lineWidth = 1;
        ctx.strokeRect(dx + 8.5, dy + 8.5, tw + 15, 23);
        ctx.fillStyle = "#f4f5f8";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(label, dx + 16, dy + 20);
      }, { idx: i, secVal: sec, col, row, tileW, tileH, gap });

      if (!Array.isArray(beats.qaShots) && (i === 0 || i === n - 1)) {
        const p = path.join(qaDir, i === 0 ? "qa_closeup_full.png" : "qa_hero_full.png");
        await canvas.screenshot({ path: p });
        if (i === 0) firstPng = p;
        if (i === n - 1) lastPng = p;
      }
      console.log(`CS frame ${i + 1}/${n} at ${sec}s`);
    }

    const outSheet = path.join(projectDir, "contact-sheet.png");
    const sheetDataUrl = await page.evaluate(() => document.getElementById("__cs_grid").toDataURL("image/png"));
    const base64 = sheetDataUrl.replace(/^data:image\/png;base64,/, "");
    fs.writeFileSync(outSheet, Buffer.from(base64, "base64"));

    if (Array.isArray(beats.qaShots) && beats.qaShots.length > 0) {
      for (const shot of beats.qaShots) {
        const sec = Number(shot.t);
        const safeName = String(shot.name || `shot_${sec.toFixed(2)}`).replace(/[^a-zA-Z0-9_-]/g, "_");
        await page.evaluate((s) => window.seek(s), sec);
        await auditQaBounds(page, sec);
        const fullOut = path.join(qaDir, `${safeName}_full.png`);
        await canvas.screenshot({ path: fullOut });
        console.log(`QA shot saved: ${fullOut}`);
        if (shot.crop) {
          const cropStr = formatCropSpec(shot.crop, width, height);
          const cropOut = path.join(qaDir, `${safeName}_crop.png`);
          runCrop(fullOut, cropOut, cropStr);
          console.log(`QA crop saved: ${cropOut}`);
        }
      }
    } else {
      const centerCrop = formatCropSpec("center", width, height);
      if (firstPng) {
        runCrop(firstPng, path.join(qaDir, "qa_closeup_crop.png"), centerCrop);
      }
      if (lastPng) {
        runCrop(lastPng, path.join(qaDir, "qa_hero_crop.png"), centerCrop);
      }
    }
    console.log(`Saved contact sheet (${cols}x${rows}):`, outSheet);
  } else {
    const hasAudio = fs.existsSync(audioPath);
    const encArgs = [];
    if (keepFrames) {
      FRAMES_DIR = path.join(projectDir, "_frames");
      fs.mkdirSync(FRAMES_DIR, { recursive: true });
      const t0 = Date.now();
      for (let f = 0; f < totalFrames; f++) {
        const t = f / fps;
        await page.evaluate((sec) => window.seek(sec), t);
        const outPath = path.join(FRAMES_DIR, `frame_${String(f).padStart(4, "0")}.png`);
        await canvas.screenshot({ path: outPath });
        if ((f + 1) % 50 === 0 || f === totalFrames - 1) {
          const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
          console.log(`Rendered ${f + 1}/${totalFrames} frames (${elapsed}s)`);
        }
      }
      encArgs.push("-y", "-framerate", String(fps), "-i", path.join(FRAMES_DIR, "frame_%04d.png"));
    } else {
      encArgs.push("-y", "-f", "image2pipe", "-vcodec", "png", "-framerate", String(fps), "-i", "pipe:0");
    }

    if (hasAudio) {
      encArgs.push("-i", audioPath);
    }
    encArgs.push(
      "-c:v", "libx264",
      "-pix_fmt", "yuv420p",
      "-crf", String(crf),
      "-x264-params", "deblock=-1,-1:aq-strength=0.85",
      "-preset", "slow"
    );
    if (maxrate) {
      const numMatch = String(maxrate).match(/^(\d+(?:\.\d+)?)([kKmM]?)$/);
      const buf = numMatch ? `${Number(numMatch[1]) * 2}${numMatch[2]}` : "48M";
      encArgs.push("-maxrate", String(maxrate), "-bufsize", buf);
    }
    if (hasAudio) {
      encArgs.push("-c:a", "aac", "-b:a", "192k", "-shortest");
    }
    encArgs.push("-movflags", "+faststart", outMp4);

    if (keepFrames) {
      execFileSync("ffmpeg", encArgs, { stdio: "inherit" });
    } else {
      await renderPipedEncode(page, canvas, encArgs, totalFrames, fps);
    }
    if (errors.length === 0) {
      verifyVideoWithFfprobe(outMp4);
      console.log("Encoded final video:", outMp4);
    }
  }
} finally {
  await browser.close();
  server.close();
  if (FRAMES_DIR && fs.existsSync(FRAMES_DIR)) {
    fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  }
}

if (errors.length > 0) {
  console.error("CONSOLE_ERRORS:", errors);
  process.exit(1);
}
