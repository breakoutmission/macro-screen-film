import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function getArg(flag, fallback = null) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  const prefix = `${flag}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

function resolvePuppeteer(projectDir) {
  const candidates = [];
  if (process.env.PUPPETEER_PATH) candidates.push(process.env.PUPPETEER_PATH);
  if (process.env.OPENMOTION_RUNTIME) {
    candidates.push(path.join(process.env.OPENMOTION_RUNTIME, "node_modules", "puppeteer-core"));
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

  for (const mod of candidates) {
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

const projectDir = path.resolve(getArg("--dir", process.cwd()));
const entryFile = getArg("--entry", "film.html");
const beatsPath = path.resolve(projectDir, getArg("--beats", "beats.json"));
const isContactSheet = process.argv.includes("--contact-sheet");
const qaDir = path.resolve(getArg("--qa-dir", path.join(projectDir, "_qa")));
const outMp4 = path.resolve(getArg("--out", path.join(projectDir, "output.mp4")));
const audioPath = path.resolve(getArg("--audio", path.join(projectDir, "audio_master.wav")));
const crf = getArg("--crf", "16");
const maxrate = getArg("--maxrate", null);

if (!fs.existsSync(beatsPath)) {
  throw new Error(`Missing beats file: ${beatsPath}`);
}
const beats = JSON.parse(fs.readFileSync(beatsPath, "utf8"));
const width = Number(beats.width) || 1600;
const height = Number(beats.height) || 1200;
const fps = Number(beats.fps) || 30;
const totalFrames = Number(beats.totalFrames) || Math.round((Number(beats.duration) || 10) * fps);

const FRAMES_DIR = path.join(projectDir, "_frames");
fs.mkdirSync(FRAMES_DIR, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml"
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
  console.warn("Warning: RGBA16F unavailable on this GPU; using RGBA8 packed HDR fallback.");
}

const canvas = (await page.$("#gl-out")) || (await page.$("canvas"));
if (!canvas) throw new Error("No output <canvas> found on page");
const t0 = Date.now();

if (isContactSheet) {
  const times = Array.isArray(beats.contactSheetTimes) && beats.contactSheetTimes.length >= 9
    ? beats.contactSheetTimes.slice(0, 9)
    : [0.25, 1.5, 2.5, 3.6, 4.6, 5.5, 6.7, 8.2, Math.max(0.5, (Number(beats.duration) || 10) - 0.5)];

  for (let i = 0; i < times.length; i++) {
    await page.evaluate((sec) => window.seek(sec), times[i]);
    const outPath = path.join(FRAMES_DIR, `cs_${i}.png`);
    await canvas.screenshot({ path: outPath });
    console.log(`CS frame ${i + 1}/${times.length} at ${times[i]}s`);
  }

  const outSheet = path.join(projectDir, "contact-sheet.png");
  const tileH = Math.max(240, Math.round((640 * height) / width));
  execFileSync("ffmpeg", [
    "-y",
    "-i", path.join(FRAMES_DIR, "cs_%d.png"),
    "-vf", `scale=640:${tileH},tile=3x3`,
    outSheet
  ], { stdio: "inherit" });

  fs.mkdirSync(qaDir, { recursive: true });
  const cs0 = path.join(FRAMES_DIR, "cs_0.png");
  const csLast = path.join(FRAMES_DIR, `cs_${times.length - 1}.png`);
  const cropSize = Math.min(480, Math.round(Math.min(width, height) * 0.42));
  const cx = Math.max(0, Math.round((width - cropSize) * 0.5));
  const cy = Math.max(0, Math.round((height - cropSize) * 0.5));

  if (fs.existsSync(cs0)) {
    fs.copyFileSync(cs0, path.join(qaDir, "qa_closeup_full.png"));
    execFileSync("ffmpeg", [
      "-y", "-i", cs0, "-vf", `crop=${cropSize}:${cropSize}:${cx}:${cy}`,
      path.join(qaDir, "qa_closeup_crop.png")
    ], { stdio: "inherit" });
  }
  if (fs.existsSync(csLast)) {
    fs.copyFileSync(csLast, path.join(qaDir, "qa_hero_full.png"));
    execFileSync("ffmpeg", [
      "-y", "-i", csLast, "-vf", `crop=${cropSize}:${cropSize}:${cx}:${cy}`,
      path.join(qaDir, "qa_hero_crop.png")
    ], { stdio: "inherit" });
  }
  console.log("Saved contact sheet:", outSheet);
} else {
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
}

await browser.close();
server.close();
if (errors.length > 0) {
  console.error("CONSOLE_ERRORS:", errors);
  process.exit(1);
}

if (!isContactSheet) {
  const args = [
    "-y",
    "-framerate", String(fps),
    "-i", path.join(FRAMES_DIR, "frame_%04d.png")
  ];
  const hasAudio = fs.existsSync(audioPath);
  if (hasAudio) {
    args.push("-i", audioPath);
  }
  args.push(
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-crf", String(crf),
    "-x264-params", "deblock=-1,-1:aq-strength=0.85",
    "-preset", "slow"
  );
  if (maxrate) {
    const numMatch = String(maxrate).match(/^(\d+(?:\.\d+)?)([kKmM]?)$/);
    const buf = numMatch ? `${Number(numMatch[1]) * 2}${numMatch[2]}` : "50M";
    args.push("-maxrate", String(maxrate), "-bufsize", buf);
  }
  if (hasAudio) {
    args.push("-c:a", "aac", "-b:a", "192k", "-shortest");
  }
  args.push("-movflags", "+faststart", outMp4);

  execFileSync("ffmpeg", args, { stdio: "inherit" });
  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
  console.log("Encoded final video:", outMp4);
} else {
  fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
}
