(function (global) {
  "use strict";

  var VERT_SRC = [
    "#version 300 es",
    "layout(location = 0) in vec2 aPos;",
    "out vec2 vUv;",
    "void main() {",
    "  vUv = aPos * 0.5 + 0.5;",
    "  gl_Position = vec4(aPos, 0.0, 1.0);",
    "}"
  ].join("\n");

  var SCREEN_FRAG_SRC = [
    "#version 300 es",
    "precision highp float;",
    "in vec2 vUv;",
    "out vec4 outColor;",
    "",
    "uniform sampler2D uSource;",
    "uniform vec3 uCamPos;",
    "uniform vec3 uCamRight;",
    "uniform vec3 uCamUp;",
    "uniform vec3 uCamFwd;",
    "uniform float uFocalLen;",
    "uniform float uFocusDepth;",
    "uniform float uDof;",
    "uniform float uBaseBlur;",
    "uniform float uExtraRadialBlur;",
    "uniform float uPixelDensity;",
    "uniform float uSrcAspect;",
    "uniform float uOutAspect;",
    "uniform float uDistortion;",
    "uniform float uAberration;",
    "uniform float uDustStrength;",
    "uniform float uDustDensity;",
    "uniform float uExposure;",
    "uniform vec3 uColorTint;",
    "uniform float uFlatMix;",
    "uniform float uTime;",
    "uniform float uFrameSeed;",
    "uniform float uHdrPack;",
    "uniform int uSubpixelStyle;",
    "uniform float uLightPoolStrength;",
    "uniform vec2 uLightPoolPos;",
    "uniform float uLightPoolSigma;",
    "uniform float uRimStrength;",
    "uniform float uSurfaceStrength;",
    "uniform float uMatteGrain;",
    "",
    "vec3 srgbToLinear(vec3 c) {",
    "  return pow(max(c, vec3(0.0)), vec3(2.2));",
    "}",
    "",
    "vec4 packHdr(vec3 c, float alpha) {",
    "  vec3 safeC = max(c, vec3(0.0));",
    "  if (uHdrPack < 0.5) {",
    "    return vec4(clamp(safeC * 0.25, 0.0, 1.0), alpha);",
    "  }",
    "  return vec4(min(safeC, vec3(64.0)), alpha);",
    "}",
    "",
    "float hash12(vec2 p) {",
    "  vec3 p3 = fract(vec3(p.xyx) * 0.1031);",
    "  p3 += dot(p3, p3.yzx + 33.33);",
    "  return fract((p3.x + p3.y) * p3.z);",
    "}",
    "",
    "float sdRoundBox(vec2 p, vec2 b, float r) {",
    "  vec2 q = abs(p) - b + r;",
    "  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;",
    "}",
    "",
    "float dustField(vec2 sUV, float density) {",
    "  float scale = mix(12.0, 48.0, clamp(density / 100.0, 0.0, 1.0));",
    "  vec2 g = sUV * scale;",
    "  vec2 id = floor(g);",
    "  vec2 f = fract(g);",
    "  float h1 = hash12(id);",
    "  float speck = 0.0;",
    "  if (h1 > 0.72) {",
    "    vec2 center = vec2(hash12(id + 17.3), hash12(id + 41.9)) * 0.6 + 0.2;",
    "    float rad = mix(0.03, 0.11, hash12(id + 9.1));",
    "    float d = length(f - center);",
    "    speck = smoothstep(rad, rad * 0.15, d) * 0.75;",
    "  }",
    "  vec2 g2 = sUV * (scale * 2.7);",
    "  vec2 id2 = floor(g2);",
    "  vec2 f2 = fract(g2);",
    "  float h2 = hash12(id2 + 101.7);",
    "  if (h2 > 0.84) {",
    "    vec2 c2 = vec2(hash12(id2 + 5.7), hash12(id2 + 23.1)) * 0.7 + 0.15;",
    "    float d2 = length(f2 - c2);",
    "    speck = max(speck, smoothstep(0.09, 0.01, d2) * 0.45);",
    "  }",
    "  return speck;",
    "}",
    "",
    "vec2 rayScreenUV(vec2 p, float kDist, out vec3 rdOut, out float tHitOut, out vec3 hitOut) {",
    "  float r2 = dot(p, p);",
    "  vec2 pd = p * (1.0 + kDist * r2);",
    "  vec3 rd = normalize(uCamRight * pd.x + uCamUp * pd.y + uCamFwd * uFocalLen);",
    "  rdOut = rd;",
    "  float denom = rd.z;",
    "  if (abs(denom) < 0.0005) {",
    "    tHitOut = 100.0;",
    "    hitOut = vec3(0.0);",
    "    return vec2(-10.0);",
    "  }",
    "  float t = -uCamPos.z / denom;",
    "  tHitOut = t;",
    "  if (t <= 0.0) {",
    "    hitOut = vec3(0.0);",
    "    return vec2(-10.0);",
    "  }",
    "  vec3 hit = uCamPos + rd * t;",
    "  hitOut = hit;",
    "  return vec2(hit.x + 0.5, hit.y * uSrcAspect + 0.5);",
    "}",
    "",
    "float subpixelMask(vec2 f, int ch, vec2 fw) {",
    "  float cx = (float(ch) + 0.5) / 3.0;",
    "  vec2 d = abs(f - vec2(cx, 0.5)) - vec2(0.118, 0.365);",
    "  float sdf = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.036;",
    "  float aa = clamp(max(fw.x * 2.2, fw.y * 0.9) * 0.48 + 0.024, 0.024, 0.35);",
    "  float cap = 1.0 - smoothstep(-aa, aa, sdf);",
    "  float core = 1.0 - smoothstep(-0.09, 0.015, sdf);",
    "  float structured = cap * mix(0.74, 1.34, core);",
    "  float nyquistX = smoothstep(0.32, 1.25, fw.x * 3.0);",
    "  float nyquistY = smoothstep(0.45, 1.45, fw.y);",
    "  float scanlineAvg = mix(structured, 0.34, nyquistX);",
    "  float rowMask = 1.0 - smoothstep(0.38, 0.48, abs(f.y - 0.5));",
    "  float midFade = mix(scanlineAvg, 0.34 * mix(0.65, 1.28, rowMask), 0.45 * nyquistX);",
    "  return mix(midFade, 0.34, nyquistY);",
    "}",
    "",
    "float subpixelMaskRetina(vec2 f, int ch, vec2 fw) {",
    "  float cx = (float(ch) + 0.5) / 3.0;",
    "  float halfW = (1.0 / 6.0) - 0.036;",
    "  float halfH = 0.415;",
    "  float aax = clamp(fw.x * 0.95 + 0.012, 0.012, 0.22);",
    "  float aay = clamp(fw.y * 0.75 + 0.012, 0.012, 0.22);",
    "  float sx = 1.0 - smoothstep(halfW - aax, halfW + aax, abs(f.x - cx));",
    "  float sy = 1.0 - smoothstep(halfH - aay, halfH + aay, abs(f.y - 0.5));",
    "  float rect = sx * sy;",
    "  float structured = mix(0.002, 1.42, rect);",
    "  float detail = 1.0 - smoothstep(0.24, 0.62, max(fw.x * 1.9, fw.y * 1.1));",
    "  return mix(0.36, structured, detail);",
    "}",
    "",
    "void main() {",
    "  if (uFlatMix > 0.999) {",
    "    vec2 flatUv = vec2((vUv.x - 0.5) * (uOutAspect / max(0.25, uSrcAspect)) + 0.5, vUv.y);",
    "    vec3 flatCol = srgbToLinear(texture(uSource, clamp(flatUv, 0.002, 0.998)).rgb);",
    "    outColor = packHdr(flatCol, 0.0);",
    "    return;",
    "  }",
    "",
    "  vec2 p = (vUv - 0.5) * vec2(uOutAspect, 1.0);",
    "  float kBase = uDistortion * 0.0048;",
    "  float kSpan = uAberration * 0.00058;",
    "",
    "  vec3 rdG; float tHitG; vec3 hitG;",
    "  vec2 uvG = rayScreenUV(p, kBase, rdG, tHitG, hitG);",
    "",
    "  vec3 rdR; float tHitR; vec3 hitR;",
    "  vec2 uvR = rayScreenUV(p, kBase - kSpan, rdR, tHitR, hitR);",
    "",
    "  vec3 rdB; float tHitB; vec3 hitB;",
    "  vec2 uvB = rayScreenUV(p, kBase + kSpan, rdB, tHitB, hitB);",
    "",
    "  vec2 gridSize = vec2(uPixelDensity, max(8.0, uPixelDensity / max(0.25, uSrcAspect)));",
    "  vec2 pCoordG = uvG * gridSize;",
    "  vec2 fw = max(fwidth(pCoordG), vec2(0.0005));",
    "  float quantBlend = smoothstep(0.55, 2.1, max(fw.x, fw.y));",
    "",
    "  float cornerR = mix(0.0, 0.018, clamp(uRimStrength, 0.0, 1.0));",
    "  vec2 boxHalf = vec2(0.5, 0.5 / max(0.25, uSrcAspect));",
    "  float aaEdge = max(length(fwidth(hitG.xy)) * 1.2, 0.0012);",
    "",
    "  vec2 uvs[3];",
    "  uvs[0] = uvR; uvs[1] = uvG; uvs[2] = uvB;",
    "  vec3 hits[3];",
    "  hits[0] = hitR; hits[1] = hitG; hits[2] = hitB;",
    "",
    "  vec3 lcdColor = vec3(0.0);",
    "  for (int c = 0; c < 3; c++) {",
    "    vec2 sUV = uvs[c];",
    "    float sdC = sdRoundBox(hits[c].xy, boxHalf, cornerR);",
    "    float inBounds = 1.0 - smoothstep(-aaEdge, aaEdge, sdC);",
    "    if (inBounds > 0.001) {",
    "      vec2 clampedUV = clamp(sUV, 0.001, 0.999);",
    "      vec2 pc = clampedUV * gridSize;",
    "      vec2 cell = floor(pc);",
    "      vec2 f = fract(pc);",
    "      vec2 cellUV = clamp((cell + 0.5) / gridSize, 0.001, 0.999);",
    "      vec3 sharpSample = srgbToLinear(textureLod(uSource, cellUV, 0.0).rgb);",
    "      vec3 smoothSample = srgbToLinear(texture(uSource, clampedUV).rgb);",
    "      vec3 pxVal = mix(sharpSample, smoothSample, quantBlend);",
    "      float luma = dot(pxVal, vec3(0.2126, 0.7152, 0.0722));",
    "      float mask = (uSubpixelStyle == 1) ? subpixelMaskRetina(f, c, fw) : subpixelMask(f, c, fw);",
    "      float chVal = (c == 0) ? pxVal.r : ((c == 1) ? pxVal.g : pxVal.b);",
    "      float crosstalk = (uSubpixelStyle == 1) ? 0.0 : 0.042;",
    "      chVal = mix(chVal, luma, crosstalk);",
    "      float backlight = (uSubpixelStyle == 1) ? (0.0085 + 0.0012 * float(c)) : (0.0022 + 0.0011 * float(c));",
    "      lcdColor[c] = (chVal + backlight) * mask * inBounds;",
    "    }",
    "  }",
    "",
    "  float sdScreen = sdRoundBox(hitG.xy, boxHalf, cornerR);",
    "  float inScreen = 1.0 - smoothstep(-aaEdge, aaEdge, sdScreen);",
    "  vec3 bezelBg = vec3(0.0018, 0.0022, 0.0030) * (1.0 - inScreen);",
    "",
    "  float sigma = max(uLightPoolSigma, 0.08);",
    "  float pool = exp(-dot(uvG - uLightPoolPos, uvG - uLightPoolPos) / (2.0 * sigma * sigma));",
    "",
    "  float tDepth = tHitG;",
    "  if (uSurfaceStrength > 0.001 && inScreen < 0.999 && rdG.z < -0.0005) {",
    "    float tSurf = (-0.025 - uCamPos.z) / rdG.z;",
    "    if (tSurf > 0.0) {",
    "      vec3 surfHit = uCamPos + rdG * tSurf;",
    "      vec2 shadowPos = surfHit.xy - vec2(0.018, -0.022);",
    "      float sdShadow = sdRoundBox(shadowPos, boxHalf, max(cornerR, 0.018));",
    "      float shadow = smoothstep(-0.015, 0.12, sdShadow);",
    "      float sdContact = sdRoundBox(surfHit.xy, boxHalf, max(cornerR, 0.018));",
    "      float contact = smoothstep(-0.004, 0.032, sdContact);",
    "      vec2 lightWorld = vec2(uLightPoolPos.x - 0.5, (uLightPoolPos.y - 0.5) / max(0.25, uSrcAspect));",
    "      float surfPool = exp(-dot(surfHit.xy - lightWorld, surfHit.xy - lightWorld) * 1.45);",
    "      vec3 deskCol = vec3(0.015, 0.017, 0.022) * (0.28 + 1.45 * surfPool) * mix(0.06, 1.0, shadow * contact);",
    "      bezelBg = mix(bezelBg, deskCol * (1.0 - inScreen), clamp(uSurfaceStrength, 0.0, 1.0));",
    "      if (inScreen < 0.05) {",
    "        tDepth = mix(tHitG, tSurf, clamp(uSurfaceStrength, 0.0, 1.0));",
    "      }",
    "    }",
    "  }",
    "",
    "  vec3 linearTint = srgbToLinear(uColorTint);",
    "  float expGain = 2.88 * (uExposure / 100.0);",
    "  vec3 hdr = lcdColor * expGain * linearTint + bezelBg;",
    "",
    "  if (inScreen > 0.001 && uLightPoolStrength > 0.001) {",
    "    float poolStr = clamp(uLightPoolStrength, 0.0, 1.5);",
    "    hdr *= mix(1.0, mix(0.86, 1.12, pool), clamp(poolStr, 0.0, 1.0));",
    "    hdr += vec3(0.018, 0.017, 0.015) * pool * poolStr * inScreen;",
    "  }",
    "",
    "  if (inScreen > 0.001 && uMatteGrain > 0.001) {",
    "    vec2 micro1 = floor(uvG * gridSize * 2.4);",
    "    vec2 micro2 = floor(uvG * gridSize * 4.8);",
    "    float n1 = hash12(micro1) + hash12(micro1 + 19.7) - 1.0;",
    "    float n2 = hash12(micro2 + 73.1) + hash12(micro2 + 131.3) - 1.0;",
    "    float nMatte = n1 * 0.65 + n2 * 0.35;",
    "    float matteMask = smoothstep(0.14, 0.52, max(fw.x * 1.8, fw.y));",
    "    float matteAmp = (0.0075 + 0.0085 * pool) * clamp(uMatteGrain, 0.0, 3.0);",
    "    hdr = max(vec3(0.0), hdr + vec3(nMatte) * matteAmp * matteMask * inScreen);",
    "  }",
    "",
    "  if (inScreen > 0.001 && uDustStrength > 0.1) {",
    "    float speck = dustField(clamp(uvG, 0.0, 1.0), uDustDensity);",
    "    float poolGlow = pool * clamp(uLightPoolStrength, 0.0, 1.5);",
    "    float dustLit = 0.55 + 1.35 * poolGlow;",
    "    float dustAmt = clamp(speck * (uDustStrength / 100.0) * 0.34 * dustLit, 0.0, 0.85) * inScreen;",
    "    vec3 dustCol = mix(vec3(0.24, 0.27, 0.34), vec3(0.68, 0.72, 0.82), clamp(poolGlow, 0.0, 1.0));",
    "    hdr = mix(hdr, dustCol, dustAmt);",
    "  }",
    "",
    "  float fresnel3 = pow(1.0 - clamp(abs(rdG.z), 0.0, 1.0), 3.2);",
    "  hdr += vec3(0.0035, 0.0045, 0.0068) * fresnel3 * inScreen;",
    "",
    "  if (inScreen > 0.001 && uRimStrength > 0.001) {",
    "    float fresnel4 = pow(1.0 - clamp(abs(rdG.z), 0.0, 1.0), 4.0);",
    "    hdr += vec3(0.016, 0.017, 0.020) * fresnel4 * uRimStrength * inScreen;",
    "    float rimBand = exp(-pow(abs(sdScreen + 0.0018) / 0.0022, 2.0)) * inScreen;",
    "    vec2 poolOff = uLightPoolPos - vec2(0.5, 0.5);",
    "    vec2 lightDir2D = (length(poolOff) > 0.02) ? normalize(poolOff) : normalize(vec2(-0.35, 0.55));",
    "    vec2 boxDir = normalize(hitG.xy + vec2(1e-5));",
    "    float keyBias = 0.55 + 0.45 * max(dot(boxDir, lightDir2D), -0.2);",
    "    hdr += vec3(0.088, 0.095, 0.110) * rimBand * keyBias * (0.45 + 0.55 * fresnel4) * uRimStrength;",
    "  }",
    "",
    "  float depthDiff = abs(tDepth - uFocusDepth) / max(uFocusDepth, 0.04);",
    "  float cocDof = depthDiff * abs(uDof) * 0.052;",
    "  float cocRadial = dot(p, p) * (uExtraRadialBlur * 0.032);",
    "  float coc = clamp(cocDof + cocRadial, 0.0, 1.0) * clamp(uBaseBlur / 100.0, 0.0, 1.0);",
    "  if (tDepth > 90.0) {",
    "    coc = clamp(uBaseBlur / 100.0 * 0.5, 0.0, 1.0);",
    "  }",
    "",
    "  outColor = packHdr(hdr, coc);",
    "}"
  ].join("\n");

  var DOF_FRAG_SRC = [
    "#version 300 es",
    "precision highp float;",
    "in vec2 vUv;",
    "out vec4 outColor;",
    "",
    "uniform sampler2D uScreenTex;",
    "uniform vec2 uTexelSize;",
    "uniform float uSharpen;",
    "uniform float uHdrPack;",
    "uniform int uDofSamples;",
    "uniform float uMaxBlurPx;",
    "",
    "vec3 unpackHdr(vec3 c) {",
    "  return (uHdrPack < 0.5) ? (c * 4.0) : c;",
    "}",
    "",
    "vec4 packHdr(vec3 c, float alpha) {",
    "  vec3 safeC = max(c, vec3(0.0));",
    "  if (uHdrPack < 0.5) {",
    "    return vec4(clamp(safeC * 0.25, 0.0, 1.0), alpha);",
    "  }",
    "  return vec4(min(safeC, vec3(64.0)), alpha);",
    "}",
    "",
    "float hash12(vec2 p) {",
    "  vec3 p3 = fract(vec3(p.xyx) * 0.1031);",
    "  p3 += dot(p3, p3.yzx + 33.33);",
    "  return fract((p3.x + p3.y) * p3.z);",
    "}",
    "",
    "void main() {",
    "  vec4 c0 = texture(uScreenTex, vUv);",
    "  vec3 hdr0 = unpackHdr(c0.rgb);",
    "  float coc0 = c0.a;",
    "",
    "  vec3 sharpened = hdr0;",
    "  if (uSharpen > 0.001) {",
    "    float sh = uSharpen * 0.0085;",
    "    vec3 n = unpackHdr(texture(uScreenTex, vUv + vec2(0.0, uTexelSize.y)).rgb);",
    "    vec3 s = unpackHdr(texture(uScreenTex, vUv - vec2(0.0, uTexelSize.y)).rgb);",
    "    vec3 e = unpackHdr(texture(uScreenTex, vUv + vec2(uTexelSize.x, 0.0)).rgb);",
    "    vec3 w = unpackHdr(texture(uScreenTex, vUv - vec2(uTexelSize.x, 0.0)).rgb);",
    "    vec3 blur4 = (n + s + e + w) * 0.25;",
    "    sharpened = max(vec3(0.0), hdr0 + (hdr0 - blur4) * sh);",
    "  }",
    "",
    "  float blurBlend = smoothstep(0.004, 0.075, coc0);",
    "  if (blurBlend <= 0.001) {",
    "    outColor = packHdr(sharpened, coc0);",
    "    return;",
    "  }",
    "",
    "  float radius = coc0 * max(uMaxBlurPx, 1.0);",
    "  int targetTaps = clamp(uDofSamples, 16, 256);",
    "  int taps = clamp(int(ceil(float(targetTaps) * clamp(radius / 14.0, 0.22, 1.0))), 16, targetTaps);",
    "",
    "  vec3 acc = hdr0;",
    "  float wSum = 1.0;",
    "  const float GOLDEN_ANGLE = 2.39996323;",
    "  float phase = hash12(gl_FragCoord.xy) * 6.2831853;",
    "",
    "  for (int i = 0; i < 256; i++) {",
    "    if (i >= taps) break;",
    "    float fi = float(i);",
    "    float rNorm = sqrt((fi + 0.5) / float(taps));",
    "    float ang = fi * GOLDEN_ANGLE + phase;",
    "    vec2 off = vec2(cos(ang), sin(ang)) * (rNorm * radius) * uTexelSize;",
    "    vec4 tap = texture(uScreenTex, clamp(vUv + off, 0.001, 0.999));",
    "    vec3 tapHdr = unpackHdr(tap.rgb);",
    "    float tapCoc = tap.a;",
    "    float cocMatch = smoothstep(0.0, 0.25, tapCoc + coc0 * 0.85);",
    "    float luma = dot(tapHdr, vec3(0.2126, 0.7152, 0.0722));",
    "    float highlightGain = 1.0 + 1.65 * blurBlend * pow(clamp(luma * 0.45, 0.0, 1.5), 2.0);",
    "    float wTap = cocMatch * highlightGain;",
    "    acc += tapHdr * wTap;",
    "    wSum += wTap;",
    "  }",
    "",
    "  vec3 dofHdr = acc / max(wSum, 0.0001);",
    "  vec3 finalHdr = mix(sharpened, dofHdr, blurBlend);",
    "  outColor = packHdr(finalHdr, coc0);",
    "}"
  ].join("\n");

  var BRIGHT_FRAG_SRC = [
    "#version 300 es",
    "precision highp float;",
    "in vec2 vUv;",
    "out vec4 outColor;",
    "",
    "uniform sampler2D uDofTex;",
    "uniform float uThreshold;",
    "uniform float uHdrPack;",
    "",
    "vec3 unpackHdr(vec3 c) {",
    "  return (uHdrPack < 0.5) ? (c * 4.0) : c;",
    "}",
    "",
    "vec4 packHdr(vec3 c, float alpha) {",
    "  vec3 safeC = max(c, vec3(0.0));",
    "  if (uHdrPack < 0.5) {",
    "    return vec4(clamp(safeC * 0.25, 0.0, 1.0), alpha);",
    "  }",
    "  return vec4(min(safeC, vec3(64.0)), alpha);",
    "}",
    "",
    "void main() {",
    "  vec3 hdr = unpackHdr(texture(uDofTex, vUv).rgb);",
    "  float lum = max(hdr.r, max(hdr.g, hdr.b));",
    "  float knee = 0.22;",
    "  float soft = clamp((lum - uThreshold + knee) / (2.0 * knee), 0.0, 1.0);",
    "  float contrib = max(lum - uThreshold, 0.0) + soft * soft * knee * 0.5;",
    "  vec3 bright = hdr * (contrib / max(lum, 0.0001));",
    "  outColor = packHdr(bright, 1.0);",
    "}"
  ].join("\n");

  var BLUR_FRAG_SRC = [
    "#version 300 es",
    "precision highp float;",
    "in vec2 vUv;",
    "out vec4 outColor;",
    "",
    "uniform sampler2D uTex;",
    "uniform vec2 uDir;",
    "",
    "void main() {",
    "  vec3 sum = texture(uTex, vUv).rgb * 0.22702703;",
    "  sum += (texture(uTex, clamp(vUv + uDir * 1.38461538, 0.001, 0.999)).rgb",
    "        + texture(uTex, clamp(vUv - uDir * 1.38461538, 0.001, 0.999)).rgb) * 0.31621622;",
    "  sum += (texture(uTex, clamp(vUv + uDir * 3.23076923, 0.001, 0.999)).rgb",
    "        + texture(uTex, clamp(vUv - uDir * 3.23076923, 0.001, 0.999)).rgb) * 0.07027027;",
    "  outColor = vec4(sum, 1.0);",
    "}"
  ].join("\n");

  var COMPOSITE_FRAG_SRC = [
    "#version 300 es",
    "precision highp float;",
    "in vec2 vUv;",
    "out vec4 outColor;",
    "",
    "uniform sampler2D uDofTex;",
    "uniform sampler2D uBloom1;",
    "uniform sampler2D uBloom2;",
    "uniform sampler2D uBloom3;",
    "uniform sampler2D uBloom4;",
    "uniform float uGlowIntensity;",
    "uniform float uVignette;",
    "uniform float uTime;",
    "uniform float uFrameSeed;",
    "uniform float uHdrPack;",
    "uniform float uFlatMix;",
    "uniform int uTonemapMode;",
    "uniform float uFilmGrain;",
    "",
    "vec3 unpackHdr(vec3 c) {",
    "  return (uHdrPack < 0.5) ? (c * 4.0) : c;",
    "}",
    "",
    "vec3 acesFilmic(vec3 x) {",
    "  x = max(x, vec3(0.0));",
    "  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);",
    "}",
    "",
    "vec3 softShoulder(vec3 x) {",
    "  x = max(x, vec3(0.0));",
    "  float k = 0.70;",
    "  vec3 excess = max(x - k, vec3(0.0));",
    "  return clamp(min(x, vec3(k)) + (1.0 - k) * (excess / (excess + (1.0 - k))), 0.0, 1.0);",
    "}",
    "",
    "float ditherHash(vec2 p) {",
    "  vec3 p3 = fract(vec3(p.xyx) * 0.1031);",
    "  p3 += dot(p3, p3.yzx + 33.33);",
    "  return fract((p3.x + p3.y) * p3.z);",
    "}",
    "",
    "void main() {",
    "  vec3 base = unpackHdr(texture(uDofTex, vUv).rgb);",
    "  if (uFlatMix > 0.999) {",
    "    vec3 flatSrgb = pow(clamp(base, 0.0, 1.0), vec3(1.0 / 2.2));",
    "    outColor = vec4(flatSrgb, 1.0);",
    "    return;",
    "  }",
    "",
    "  vec3 b1 = unpackHdr(texture(uBloom1, vUv).rgb);",
    "  vec3 b2 = unpackHdr(texture(uBloom2, vUv).rgb);",
    "  vec3 b3 = unpackHdr(texture(uBloom3, vUv).rgb);",
    "  vec3 b4 = unpackHdr(texture(uBloom4, vUv).rgb);",
    "  vec3 bloom = (b1 * 0.16 + b2 * 0.25 + b3 * 0.31 + b4 * 0.28) * uGlowIntensity;",
    "  vec3 col = base + bloom;",
    "  vec3 mapped = (uTonemapMode == 1) ? softShoulder(col * 0.72) : acesFilmic(col * 0.92);",
    "  vec3 srgb = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));",
    "",
    "  if (uFlatMix > 0.001) {",
    "    vec3 flatSrgb = pow(clamp(base, 0.0, 1.0), vec3(1.0 / 2.2));",
    "    srgb = mix(srgb, flatSrgb, smoothstep(0.0, 1.0, uFlatMix));",
    "  }",
    "",
    "  vec2 vc = vUv - 0.5;",
    "  float r2 = dot(vc * vec2(1.0, 0.85), vc * vec2(1.0, 0.85));",
    "  float vig = 1.0 - smoothstep(0.16, 0.62, r2) * (clamp(uVignette, 0.0, 100.0) / 100.0) * 0.55;",
    "  srgb *= vig;",
    "",
    "  vec2 gp = gl_FragCoord.xy + vec2(uFrameSeed * 17.31, uFrameSeed * 43.17);",
    "  float g1 = ditherHash(gp);",,
    "  float g2 = ditherHash(gp + vec2(127.1, 311.7));",
    "  float triGrain = (g1 + g2 - 1.0);",
    "  float lumaSrgb = dot(srgb, vec3(0.2126, 0.7152, 0.0722));",
    "  float grainEnv = smoothstep(0.015, 0.14, lumaSrgb) * (1.0 - 0.55 * smoothstep(0.55, 0.98, lumaSrgb));",
    "  float grainSig = triGrain * max(uFilmGrain, 0.0) * (0.35 + 0.65 * grainEnv);",
    "  float dither = (uHdrPack < 0.5) ? ((g1 - 0.5) * 0.007) : 0.0;",
    "  outColor = vec4(clamp(srgb + grainSig + dither, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");

  var PRESETS = {
    studio_glass: {
      subpixelStyle: 1,
      dofSamples: 256,
      tonemapMode: 1,
      pixelDensity: 540,
      distortion: 0,
      aberration: 0,
      extraRadialBlur: 0,
      dustStrength: 0,
      sharpen: 0,
      exposure: 228,
      lightPoolStrength: 1.0,
      lightPoolX: 0.32,
      lightPoolY: 0.32,
      lightPoolSigma: 0.44,
      rimStrength: 1.0,
      surfaceStrength: 1.0,
      matteGrainStrength: 1.25,
      filmGrain: 0.026,
      glowIntensity: 0.32,
      glowThreshold: 0.36,
      vignette: 58
    },
    studio_glass_light: {
      subpixelStyle: 1,
      dofSamples: 256,
      tonemapMode: 1,
      pixelDensity: 540,
      distortion: 0,
      aberration: 0,
      extraRadialBlur: 0,
      dustStrength: 0,
      sharpen: 0,
      exposure: 138,
      lightPoolStrength: 0.85,
      lightPoolX: 0.32,
      lightPoolY: 0.32,
      lightPoolSigma: 0.48,
      rimStrength: 0.9,
      surfaceStrength: 1.0,
      matteGrainStrength: 1.15,
      filmGrain: 0.022,
      glowIntensity: 0.12,
      glowThreshold: 0.62,
      vignette: 46,
      dof: 40,
      baseBlur: 30
    },
    impact_strobe: {
      subpixelStyle: 1,
      dofSamples: 128,
      tonemapMode: 1,
      pixelDensity: 540,
      distortion: 0,
      aberration: 0,
      extraRadialBlur: 0,
      dustStrength: 0,
      sharpen: 0,
      exposure: 144,
      lightPoolStrength: 0.65,
      rimStrength: 0.7,
      surfaceStrength: 1.0,
      matteGrainStrength: 0.8,
      filmGrain: 0.028,
      glowIntensity: 0.14,
      glowThreshold: 0.58,
      vignette: 40,
      dof: 16,
      baseBlur: 10
    },
    classic_ae: {
      subpixelStyle: 0,
      dofSamples: 128,
      tonemapMode: 0,
      pixelDensity: 720,
      distortion: -20,
      aberration: 34,
      extraRadialBlur: 6,
      dustStrength: 26,
      sharpen: 34,
      exposure: 228,
      lightPoolStrength: 0.0,
      rimStrength: 0.0,
      surfaceStrength: 0.0,
      matteGrainStrength: 0.0,
      filmGrain: 0.014,
      glowIntensity: 0.34,
      glowThreshold: 0.36,
      vignette: 82
    },
    hybrid_cinematic: {
      subpixelStyle: 1,
      dofSamples: 256,
      tonemapMode: 0,
      pixelDensity: 600,
      distortion: -6,
      aberration: 12,
      extraRadialBlur: 2,
      dustStrength: 12,
      sharpen: 16,
      exposure: 224,
      lightPoolStrength: 0.85,
      rimStrength: 0.85,
      surfaceStrength: 0.85,
      matteGrainStrength: 1.0,
      filmGrain: 0.024,
      glowIntensity: 0.32,
      glowThreshold: 0.35,
      vignette: 68
    }
  };

  function resolveParams(params) {
    var raw = params || {};
    if (raw.preset && PRESETS[raw.preset]) {
      return Object.assign({}, PRESETS[raw.preset], raw);
    }
    return raw;
  }

  function getPreset(name, overrides) {
    return Object.assign({}, PRESETS[name] || PRESETS.studio_glass, overrides || {});
  }

  var state = {
    initialized: false,
    failed: false,
    hdrProbed: false,
    hdrFloat: false,
    width: 0,
    height: 0,
    gl: null,
    canvas: null,
    quadVao: null,
    srcTex: null,
    progs: {},
    fbos: {},
    refreshMap: {}
  };

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      var err = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error("Shader compile error: " + err);
    }
    return sh;
  }

  function createProgram(gl, fragSrc) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error("Program link error: " + gl.getProgramInfoLog(prog));
    }
    var uniforms = {};
    var n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) {
      var info = gl.getActiveUniform(prog, i);
      if (info) uniforms[info.name] = gl.getUniformLocation(prog, info.name);
    }
    return { prog: prog, u: uniforms };
  }

  function createFbo(gl, w, h, useFloat) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (useFloat) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    var status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      return null;
    }
    return { fbo: fbo, tex: tex, w: w, h: h };
  }

  function destroyFbos(gl) {
    var keys = Object.keys(state.fbos);
    for (var i = 0; i < keys.length; i++) {
      var item = state.fbos[keys[i]];
      if (item) {
        if (item.fbo) gl.deleteFramebuffer(item.fbo);
        if (item.tex) gl.deleteTexture(item.tex);
      }
    }
    state.fbos = {};
  }

  function allocateFbos(w, h) {
    var gl = state.gl;
    destroyFbos(gl);
    state.canvas.width = w;
    state.canvas.height = h;
    state.width = w;
    state.height = h;

    if (!state.hdrProbed) {
      state.hdrProbed = true;
      var floatExt = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
      gl.getExtension("OES_texture_half_float_linear");
      if (floatExt) {
        var probe = createFbo(gl, w, h, true);
        if (probe) {
          state.hdrFloat = true;
          state.fbos.screen = probe;
        }
      }
    }

    var useFloat = state.hdrFloat;
    if (!state.fbos.screen) {
      state.fbos.screen = createFbo(gl, w, h, useFloat);
    }
    state.fbos.dof = createFbo(gl, w, h, useFloat);

    var w1 = Math.max(16, Math.round(w / 2)), h1 = Math.max(16, Math.round(h / 2));
    var w2 = Math.max(16, Math.round(w / 4)), h2 = Math.max(16, Math.round(h / 4));
    var w3 = Math.max(16, Math.round(w / 8)), h3 = Math.max(16, Math.round(h / 8));
    var w4 = Math.max(16, Math.round(w / 16)), h4 = Math.max(16, Math.round(h / 16));

    state.fbos.b1a = createFbo(gl, w1, h1, useFloat);
    state.fbos.b1b = createFbo(gl, w1, h1, useFloat);
    state.fbos.b2a = createFbo(gl, w2, h2, useFloat);
    state.fbos.b2b = createFbo(gl, w2, h2, useFloat);
    state.fbos.b3a = createFbo(gl, w3, h3, useFloat);
    state.fbos.b3b = createFbo(gl, w3, h3, useFloat);
    state.fbos.b4a = createFbo(gl, w4, h4, useFloat);
    state.fbos.b4b = createFbo(gl, w4, h4, useFloat);

    if (!state.fbos.screen || !state.fbos.dof || !state.fbos.b1a || !state.fbos.b4b) {
      throw new Error("Incomplete FBO allocation for " + w + "x" + h);
    }
  }

  function initGL(targetW, targetH) {
    var w = Math.max(16, targetW || 1600);
    var h = Math.max(16, targetH || 1200);
    if (state.initialized) {
      if (state.failed) return false;
      if (state.width !== w || state.height !== h) {
        try {
          allocateFbos(w, h);
        } catch (err) {
          console.error("[MacroScreenEngine] FBO resize error:", err);
          state.failed = true;
          return false;
        }
      }
      return true;
    }

    state.initialized = true;
    try {
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      var gl = canvas.getContext("webgl2", {
        antialias: false,
        alpha: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance"
      });
      if (!gl) {
        state.failed = true;
        return false;
      }
      state.canvas = canvas;
      state.gl = gl;

      var vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      var vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      state.quadVao = vao;

      state.srcTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, state.srcTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      state.progs.screen = createProgram(gl, SCREEN_FRAG_SRC);
      state.progs.dof = createProgram(gl, DOF_FRAG_SRC);
      state.progs.bright = createProgram(gl, BRIGHT_FRAG_SRC);
      state.progs.blur = createProgram(gl, BLUR_FRAG_SRC);
      state.progs.comp = createProgram(gl, COMPOSITE_FRAG_SRC);

      allocateFbos(w, h);
      return true;
    } catch (err) {
      console.error("[MacroScreenEngine] WebGL2 init error:", err);
      state.failed = true;
      return false;
    }
  }

  function norm3(v) {
    var l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function cross3(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function buildCamera(params, srcAspect, outAspect) {
    var deg = Math.PI / 180;
    var yaw = (params.yaw != null ? params.yaw : 0) * deg;
    var pitch = (params.pitch != null ? params.pitch : 0) * deg;
    var roll = (params.roll != null ? params.roll : 0) * deg;

    var tx = (params.targetX != null ? params.targetX : 0.5) - 0.5;
    var ty = (0.5 - (params.targetY != null ? params.targetY : 0.5)) / srcAspect;
    var target = [tx, ty, 0];

    var camDist = Math.max(0.05, (params.distance != null ? params.distance : 30) * 0.032);
    var dir = [
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.max(0.14, Math.cos(yaw) * Math.cos(pitch))
    ];
    dir = norm3(dir);

    var camPos = [
      target[0] + camDist * dir[0],
      target[1] + camDist * dir[1],
      target[2] + camDist * dir[2]
    ];

    var camFwd = norm3([target[0] - camPos[0], target[1] - camPos[1], target[2] - camPos[2]]);
    var worldUp = [0, 1, 0];
    if (Math.abs(dot3(camFwd, worldUp)) > 0.98) worldUp = [0, 0, -1];
    var baseRight = norm3(cross3(camFwd, worldUp));
    var baseUp = norm3(cross3(baseRight, camFwd));

    var c = Math.cos(roll);
    var s = Math.sin(roll);
    var camRight = [
      baseRight[0] * c + baseUp[0] * s,
      baseRight[1] * c + baseUp[1] * s,
      baseRight[2] * c + baseUp[2] * s
    ];
    var camUp = [
      -baseRight[0] * s + baseUp[0] * c,
      -baseRight[1] * s + baseUp[1] * c,
      -baseRight[2] * s + baseUp[2] * c
    ];

    var focalLen = Math.max(0.25, (params.zoom != null ? params.zoom : 80) * 0.025);
    var fx = params.focusX != null ? params.focusX : 0.5;
    var fy = params.focusY != null ? params.focusY : 0.5;
    var fp = [(fx - 0.5) * outAspect, (1.0 - fy) - 0.5];
    var kBase = (params.distortion != null ? params.distortion : 0) * 0.0048;
    var r2 = fp[0] * fp[0] + fp[1] * fp[1];
    var fpd = [fp[0] * (1 + kBase * r2), fp[1] * (1 + kBase * r2)];
    var rdFocus = norm3([
      camRight[0] * fpd[0] + camUp[0] * fpd[1] + camFwd[0] * focalLen,
      camRight[1] * fpd[0] + camUp[1] * fpd[1] + camFwd[1] * focalLen,
      camRight[2] * fpd[0] + camUp[2] * fpd[1] + camFwd[2] * focalLen
    ]);

    var focusDepth = camDist;
    if (Math.abs(rdFocus[2]) > 0.005) {
      var tF = -camPos[2] / rdFocus[2];
      if (tF > 0) {
        focusDepth = Math.max(camDist * 0.2, Math.min(camDist * 4.5, tF));
      }
    }

    return {
      camPos: camPos,
      camRight: camRight,
      camUp: camUp,
      camFwd: camFwd,
      focalLen: focalLen,
      focusDepth: focusDepth
    };
  }

  function parseColorTint(hex) {
    if (!hex || typeof hex !== "string" || hex[0] !== "#") return [1, 1, 1];
    var h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (!Number.isFinite(n)) return [1, 1, 1];
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function drawQuad(gl, progObj, targetFbo) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo ? targetFbo.fbo : null);
    gl.viewport(0, 0, targetFbo ? targetFbo.w : state.width, targetFbo ? targetFbo.h : state.height);
    gl.useProgram(progObj.prog);
    gl.bindVertexArray(state.quadVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function renderBlurPass(gl, srcTex, tempFbo, dstFbo) {
    var blurP = state.progs.blur;
    gl.useProgram(blurP.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform1i(blurP.u.uTex, 0);
    gl.uniform2f(blurP.u.uDir, 1.0 / dstFbo.w, 0.0);
    drawQuad(gl, blurP, tempFbo);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tempFbo.tex);
    gl.uniform1i(blurP.u.uTex, 0);
    gl.uniform2f(blurP.u.uDir, 0.0, 1.0 / dstFbo.h);
    drawQuad(gl, blurP, dstFbo);
  }

  function projectUvToNdc(uvX, uvY, params, srcAspect, outAspect) {
    var p = resolveParams(params);
    var sAspect = Math.max(0.25, srcAspect != null ? srcAspect : (4 / 3));
    var oAspect = Math.max(0.25, outAspect != null ? outAspect : (4 / 3));
    var cam = buildCamera(p, sAspect, oAspect);

    var P = [uvX - 0.5, (0.5 - uvY) / sAspect, 0];
    var V = [P[0] - cam.camPos[0], P[1] - cam.camPos[1], P[2] - cam.camPos[2]];
    var rx = dot3(V, cam.camRight);
    var ry = dot3(V, cam.camUp);
    var rz = dot3(V, cam.camFwd);

    if (rz <= 1e-5) {
      return { visible: false, inFrame: false, screenX: NaN, screenY: NaN, ndcX: NaN, ndcY: NaN, depth: rz };
    }

    var pdx = (rx / rz) * cam.focalLen;
    var pdy = (ry / rz) * cam.focalLen;
    var kBase = (p.distortion != null ? p.distortion : 0) * 0.0048;

    var px = pdx;
    var py = pdy;
    if (Math.abs(kBase) > 1e-7) {
      var rd = Math.hypot(pdx, pdy);
      if (rd > 1e-8) {
        var r = rd;
        for (var iter = 0; iter < 6; iter++) {
          var f = r * (1 + kBase * r * r) - rd;
          var df = 1 + 3 * kBase * r * r;
          if (Math.abs(df) < 1e-6) break;
          r = Math.max(0, r - f / df);
        }
        var scale = r / rd;
        px = pdx * scale;
        py = pdy * scale;
      }
    }

    var screenX = px / oAspect + 0.5;
    var screenY = 0.5 - py;
    var ndcX = screenX * 2 - 1;
    var ndcY = 1 - screenY * 2;
    var inFrame = screenX >= 0 && screenX <= 1 && screenY >= 0 && screenY <= 1;

    return {
      visible: true,
      inFrame: inFrame,
      screenX: screenX,
      screenY: screenY,
      ndcX: ndcX,
      ndcY: ndcY,
      depth: rz
    };
  }

  function checkUvRect(rect, params, srcAspect, outAspect, margin) {
    var r = rect || {};
    var x0 = r.x0 != null ? r.x0 : (r.uvX != null ? r.uvX : 0);
    var y0 = r.y0 != null ? r.y0 : (r.uvY != null ? r.uvY : 0);
    var x1 = r.x1 != null ? r.x1 : (x0 + (r.uvW != null ? r.uvW : 0));
    var y1 = r.y1 != null ? r.y1 : (y0 + (r.uvH != null ? r.uvH : 0));
    var m = margin != null ? margin : 0.03;

    var xm = (x0 + x1) * 0.5;
    var ym = (y0 + y1) * 0.5;
    var pts = [
      [x0, y0], [xm, y0], [x1, y0],
      [x0, ym], [x1, ym],
      [x0, y1], [xm, y1], [x1, y1]
    ];

    var allVisible = true;
    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (var i = 0; i < pts.length; i++) {
      var proj = projectUvToNdc(pts[i][0], pts[i][1], params, srcAspect, outAspect);
      if (!proj.visible) {
        allVisible = false;
      } else {
        if (proj.screenX < minX) minX = proj.screenX;
        if (proj.screenX > maxX) maxX = proj.screenX;
        if (proj.screenY < minY) minY = proj.screenY;
        if (proj.screenY > maxY) maxY = proj.screenY;
      }
    }

    var clipped = !allVisible || minX < 0 || maxX > 1 || minY < 0 || maxY > 1;
    var inSafeFrame = allVisible && minX >= m && maxX <= 1 - m && minY >= m && maxY <= 1 - m;

    return {
      allVisible: allVisible,
      clipped: clipped,
      inSafeFrame: inSafeFrame,
      margin: m,
      bounds: { minX: minX, maxX: maxX, minY: minY, maxY: maxY },
      overflow: {
        left: allVisible ? Math.max(0, m - minX) : 1,
        right: allVisible ? Math.max(0, maxX - (1 - m)) : 1,
        top: allVisible ? Math.max(0, m - minY) : 1,
        bottom: allVisible ? Math.max(0, maxY - (1 - m)) : 1
      }
    };
  }

  function renderTo(targetCanvas, sourceCanvasOrImg, params) {
    if (!targetCanvas || !sourceCanvasOrImg) return;
    var outW = Math.max(16, targetCanvas.width || 1600);
    var outH = Math.max(16, targetCanvas.height || 1200);
    if (!initGL(outW, outH)) {
      var ctx2 = targetCanvas.getContext("2d");
      if (ctx2) ctx2.drawImage(sourceCanvasOrImg, 0, 0, outW, outH);
      return;
    }

    var gl = state.gl;
    var p = resolveParams(params);
    var outAspect = outW / outH;
    var srcW = sourceCanvasOrImg.naturalWidth || sourceCanvasOrImg.videoWidth || sourceCanvasOrImg.width || 2048;
    var srcH = sourceCanvasOrImg.naturalHeight || sourceCanvasOrImg.videoHeight || sourceCanvasOrImg.height || 1536;
    var srcAspect = Math.max(0.25, srcW / Math.max(1, srcH));

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.srcTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvasOrImg);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.generateMipmap(gl.TEXTURE_2D);

    var cam = buildCamera(p, srcAspect, outAspect);
    var tint = p.colorTint ? parseColorTint(p.colorTint) : [1, 1, 1];
    var hdrPack = state.hdrFloat ? 1.0 : 0.25;
    var flatMix = p.flatMix != null ? p.flatMix : 0;
    var lpStr = p.lightPoolStrength != null ? p.lightPoolStrength : 1.0;
    var lpX = p.lightPoolX != null ? p.lightPoolX : 0.32;
    var lpY = p.lightPoolY != null ? p.lightPoolY : 0.32;
    var lpSigma = Math.max(0.08, p.lightPoolSigma != null ? p.lightPoolSigma : 0.44);
    var matteGrain = p.matteGrainStrength != null ? p.matteGrainStrength : (lpStr === 0 ? 0.0 : 1.25);
    var fpsVal = (p.fps != null && p.fps > 0) ? p.fps : 30;
    var timeVal = p.time != null ? p.time : 0;
    var frameSeed = (p.frameIndex != null) ? Math.round(p.frameIndex) : Math.floor(timeVal * fpsVal + 0.5);

    var sp = state.progs.screen;
    gl.useProgram(sp.prog);
    gl.uniform1i(sp.u.uSource, 0);
    gl.uniform3fv(sp.u.uCamPos, cam.camPos);
    gl.uniform3fv(sp.u.uCamRight, cam.camRight);
    gl.uniform3fv(sp.u.uCamUp, cam.camUp);
    gl.uniform3fv(sp.u.uCamFwd, cam.camFwd);
    gl.uniform1f(sp.u.uFocalLen, cam.focalLen);
    gl.uniform1f(sp.u.uFocusDepth, cam.focusDepth);
    gl.uniform1f(sp.u.uDof, p.dof != null ? p.dof : 48);
    gl.uniform1f(sp.u.uBaseBlur, p.baseBlur != null ? p.baseBlur : 40);
    gl.uniform1f(sp.u.uExtraRadialBlur, p.extraRadialBlur != null ? p.extraRadialBlur : 0);
    gl.uniform1f(sp.u.uPixelDensity, p.pixelDensity != null ? p.pixelDensity : 540);
    gl.uniform1f(sp.u.uSrcAspect, srcAspect);
    gl.uniform1f(sp.u.uOutAspect, outAspect);
    gl.uniform1f(sp.u.uDistortion, p.distortion != null ? p.distortion : 0);
    gl.uniform1f(sp.u.uAberration, p.aberration != null ? p.aberration : 0);
    gl.uniform1f(sp.u.uDustStrength, p.dustStrength != null ? p.dustStrength : 0);
    gl.uniform1f(sp.u.uDustDensity, p.dustDensity != null ? p.dustDensity : 50);
    gl.uniform1f(sp.u.uExposure, p.exposure != null ? p.exposure : 228);
    gl.uniform3fv(sp.u.uColorTint, tint);
    gl.uniform1f(sp.u.uFlatMix, flatMix);
    gl.uniform1f(sp.u.uTime, timeVal);
    gl.uniform1f(sp.u.uHdrPack, hdrPack);
    gl.uniform1i(sp.u.uSubpixelStyle, p.subpixelStyle != null ? p.subpixelStyle : 1);
    gl.uniform1f(sp.u.uLightPoolStrength, lpStr);
    gl.uniform2f(sp.u.uLightPoolPos, lpX, 1.0 - lpY);
    gl.uniform1f(sp.u.uLightPoolSigma, lpSigma);
    gl.uniform1f(sp.u.uRimStrength, p.rimStrength != null ? p.rimStrength : 1.0);
    gl.uniform1f(sp.u.uSurfaceStrength, p.surfaceStrength != null ? p.surfaceStrength : 1.0);
    gl.uniform1f(sp.u.uMatteGrain, matteGrain);
    drawQuad(gl, sp, state.fbos.screen);

    var dp = state.progs.dof;
    gl.useProgram(dp.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.fbos.screen.tex);
    gl.uniform1i(dp.u.uScreenTex, 0);
    gl.uniform2f(dp.u.uTexelSize, 1.0 / outW, 1.0 / outH);
    gl.uniform1f(dp.u.uSharpen, p.sharpen != null ? p.sharpen : 0);
    gl.uniform1f(dp.u.uHdrPack, hdrPack);
    gl.uniform1i(dp.u.uDofSamples, p.dofSamples != null ? p.dofSamples : 256);
    gl.uniform1f(dp.u.uMaxBlurPx, p.maxBlurPx != null ? p.maxBlurPx : 44.0);
    drawQuad(gl, dp, state.fbos.dof);

    var glow = p.glowIntensity != null ? p.glowIntensity : 0;
    if (glow > 0.005 && flatMix <= 0.999) {
      var bp = state.progs.bright;
      gl.useProgram(bp.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, state.fbos.dof.tex);
      gl.uniform1i(bp.u.uDofTex, 0);
      gl.uniform1f(bp.u.uThreshold, p.glowThreshold != null ? p.glowThreshold : 0.36);
      gl.uniform1f(bp.u.uHdrPack, hdrPack);
      drawQuad(gl, bp, state.fbos.b1b);

      renderBlurPass(gl, state.fbos.b1b.tex, state.fbos.b1a, state.fbos.b1b);
      renderBlurPass(gl, state.fbos.b1b.tex, state.fbos.b2a, state.fbos.b2b);
      renderBlurPass(gl, state.fbos.b2b.tex, state.fbos.b3a, state.fbos.b3b);
      renderBlurPass(gl, state.fbos.b3b.tex, state.fbos.b4a, state.fbos.b4b);
    }

    var cp = state.progs.comp;
    gl.useProgram(cp.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.fbos.dof.tex);
    gl.uniform1i(cp.u.uDofTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, state.fbos.b1b.tex);
    gl.uniform1i(cp.u.uBloom1, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, state.fbos.b2b.tex);
    gl.uniform1i(cp.u.uBloom2, 2);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, state.fbos.b3b.tex);
    gl.uniform1i(cp.u.uBloom3, 3);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, state.fbos.b4b.tex);
    gl.uniform1i(cp.u.uBloom4, 4);

    gl.uniform1f(cp.u.uGlowIntensity, glow);
    gl.uniform1f(cp.u.uVignette, p.vignette != null ? p.vignette : 58);
    gl.uniform1f(cp.u.uTime, timeVal);
    gl.uniform1f(cp.u.uFrameSeed, frameSeed);
    gl.uniform1f(cp.u.uHdrPack, hdrPack);
    gl.uniform1f(cp.u.uFlatMix, flatMix);
    gl.uniform1i(cp.u.uTonemapMode, p.tonemapMode != null ? p.tonemapMode : 1);
    gl.uniform1f(cp.u.uFilmGrain, p.filmGrain != null ? p.filmGrain : 0.026);
    drawQuad(gl, cp, null);

    gl.bindVertexArray(null);
    gl.finish();

    var outCtx = targetCanvas.getContext("2d");
    if (outCtx) {
      outCtx.drawImage(state.canvas, 0, 0, outW, outH);
    }
  }

  function registerRefresh(compId, fn) {
    state.refreshMap[compId] = fn;
  }

  function getCapabilities(targetW, targetH) {
    initGL(targetW || 1600, targetH || 1200);
    return {
      hdrFloat: !!state.hdrFloat,
      maxDofTaps: 256,
      width: state.width,
      height: state.height
    };
  }

  global.addEventListener("hf-seek", function () {
    var keys = Object.keys(state.refreshMap);
    for (var i = 0; i < keys.length; i++) {
      var fn = state.refreshMap[keys[i]];
      if (typeof fn === "function") fn();
    }
  });

  var api = {
    PRESETS: PRESETS,
    getPreset: getPreset,
    projectUvToNdc: projectUvToNdc,
    checkUvRect: checkUvRect,
    renderTo: renderTo,
    registerRefresh: registerRefresh,
    getCapabilities: getCapabilities
  };

  global.MacroScreenEngine = api;
  global.PerfectScreenEngine = api;
})(window);
