/* ==========================================================================
   FaceScan frontend
   Browser  ->  POST /api/predict (server.js)  ->  API model SVM kamu
   Respons yang diharapkan dari model:
   { label, confidence (0..1), box?: [x,y,w,h], probabilities?: {nama: p} }
   box memakai piksel pada gambar yang dikirim (maks. MAX_SIZE).
   ========================================================================== */
const CFG = {
  MAX_SIZE: 640,
  JPEG_QUALITY: 0.85,
  LIVE_INTERVAL_MS: 500,
  HISTORY_MAX: 8,
};
let threshold = 0.6;

const $ = (id) => document.getElementById(id);
const el = {
  seg: document.querySelector(".seg"),
  modelSelect: $("modelSelect"),
  tabUpload: $("tabUpload"), tabCamera: $("tabCamera"),
  stage: $("stage"), video: $("video"), view: $("view"), overlay: $("overlay"),
  emptyIcon: $("emptyIcon"), emptyTitle: $("emptyTitle"), emptyHint: $("emptyHint"),
  file: $("file"),
  ctlUpload: $("ctlUpload"), ctlCamera: $("ctlCamera"),
  btnPredict: $("btnPredict"), btnPick: $("btnPick"), btnClear: $("btnClear"),
  btnCam: $("btnCam"), btnSnap: $("btnSnap"), live: $("live"),
  chip: $("chip"),
  ringFg: $("ringFg"), rConf: $("rConf"), rLabel: $("rLabel"), rMeta: $("rMeta"), rProbs: $("rProbs"),
  th: $("th"), thVal: $("thVal"),
  hist: $("hist"), clearHist: $("clearHist"),
  toast: $("toast"),
};

const ICON_IMG = '<path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 16v2.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V16"/>';
const ICON_CAM = '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.2-2h6.6l1.2 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.2"/>';
const RING_LEN = 2 * Math.PI * 52;

/* ---------- util ---------- */
let toastTimer;
function toast(msg, isErr = false) {
  el.toast.textContent = msg;
  el.toast.classList.toggle("err", isErr);
  el.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove("show"), isErr ? 5000 : 2500);
}
const toBlob = (canvas) => new Promise((r) => canvas.toBlob(r, "image/jpeg", CFG.JPEG_QUALITY));
const pct = (v) => Math.round(v * 100) + "%";

function getSelectedModel() {
  const opt = el.modelSelect.selectedOptions[0];
  return {
    id: el.modelSelect.value,
    name: opt ? opt.textContent : el.modelSelect.value,
  };
}

async function loadStatus() {
  try {
    const cfg = await (await fetch("/api/config")).json();
    if (Array.isArray(cfg.models) && cfg.models.length) {
      const prev = el.modelSelect.value;
      el.modelSelect.innerHTML = "";
      cfg.models.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m.id;
        opt.textContent = m.name;
        el.modelSelect.appendChild(opt);
      });
      if (cfg.models.some((m) => m.id === prev)) el.modelSelect.value = prev;
    }
    el.chip.className = "chip " + (cfg.demo ? "demo" : "ok");
    el.chip.querySelector("span").textContent = cfg.demo ? "Mode demo" : "Terhubung ke model";
  } catch {
    el.chip.className = "chip err";
    el.chip.querySelector("span").textContent = "Server tidak terjangkau";
  }
}

el.modelSelect.onchange = () => {
  toast("Model aktif: " + getSelectedModel().name);
};

async function predict(blob) {
  const selected = getSelectedModel();
  const t0 = performance.now();
  const fd = new FormData();
  fd.append("model", selected.id);
  fd.append("image", blob, "frame.jpg");
  const resp = await fetch("/api/predict", { method: "POST", body: fd });
  let data = {};
  try { data = await resp.json(); } catch { /* abaikan */ }
  if (!resp.ok) throw new Error(data.error || "Server membalas status " + resp.status);
  data._ms = Math.round(performance.now() - t0);
  data._modelName = data.modelName || selected.name;
  return data;
}

/* ---------- tampilan hasil ---------- */
function setRing(conf, cls) {
  el.ringFg.style.strokeDashoffset = RING_LEN * (1 - conf);
  el.ringFg.style.stroke = cls === "ok" ? "var(--ok)" : cls === "warn" ? "var(--warn)" : "var(--muted)";
}

function resetResult() {
  setRing(0, "");
  el.rConf.textContent = "-";
  el.rLabel.className = "name";
  el.rLabel.textContent = "Menunggu input";
  el.rMeta.textContent = "Unggah gambar atau nyalakan kamera untuk memulai.";
  el.rProbs.innerHTML = "";
}

function showResult(res) {
  const hasFace = res.label !== null && res.label !== undefined && res.label !== "";
  const conf = hasFace ? Math.max(0, Math.min(1, Number(res.confidence) || 0)) : 0;
  const known = hasFace && conf >= threshold;
  const cls = known ? "ok" : "warn";

  setRing(conf, hasFace ? cls : "");
  el.rConf.textContent = hasFace ? pct(conf) : "-";
  el.rLabel.className = "name " + (hasFace ? cls : "");
  el.rLabel.textContent = !hasFace ? "Wajah tidak terdeteksi" : known ? res.label : "Tidak dikenali";
  const modelText = res._modelName ? res._modelName + " · " : "";
  el.rMeta.textContent = hasFace
    ? modelText + (known ? "Cocok dengan data latih" : "Di bawah ambang " + pct(threshold)) + " · " + res._ms + " ms"
    : modelText + "Coba gambar lain dengan wajah yang lebih jelas.";

  el.rProbs.innerHTML = "";
  if (res.probabilities) {
    Object.entries(res.probabilities).sort((a, b) => b[1] - a[1]).slice(0, 3).forEach(([n, p]) => {
      const row = document.createElement("div");
      row.className = "prob";
      row.innerHTML = '<span></span><div class="bar"><i></i></div><b></b>';
      row.children[0].textContent = n;
      row.querySelector("i").style.width = (p * 100).toFixed(1) + "%";
      row.children[2].textContent = pct(p);
      el.rProbs.appendChild(row);
    });
  }
  return { hasFace, known, conf };
}

/* kotak wajah di canvas overlay; letterbox mengikuti object-fit: contain */
function drawBox(res, srcW, srcH, mirror, known) {
  const c = el.overlay;
  const cw = c.clientWidth, ch = c.clientHeight;
  c.width = cw; c.height = ch;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, cw, ch);
  if (!res || !Array.isArray(res.box) || res.box.length < 4) return;

  const s = Math.min(cw / srcW, ch / srcH);
  const ox = (cw - srcW * s) / 2, oy = (ch - srcH * s) / 2;
  let [x, y, w, h] = res.box;
  if (mirror) x = srcW - (x + w);
  x = ox + x * s; y = oy + y * s; w *= s; h *= s;

  const color = known ? "#34d399" : "#fbbf24";
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.stroke();
  ctx.shadowBlur = 0;

  const text = (known ? res.label : "Tidak dikenali") + "  " + pct(res.confidence || 0);
  ctx.font = "600 14px system-ui, sans-serif";
  const tw = ctx.measureText(text).width + 16;
  const ty = y - 30 < 0 ? y + 4 : y - 30;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, ty, tw, 26, 8);
  ctx.fill();
  ctx.fillStyle = "#0b0d14";
  ctx.fillText(text, x + 8, ty + 18);
}
const clearOverlay = () => {
  const c = el.overlay;
  c.getContext("2d").clearRect(0, 0, c.width, c.height);
};

/* ---------- riwayat ---------- */
let history = [];
function renderHistory() {
  el.hist.innerHTML = "";
  if (!history.length) {
    el.hist.innerHTML = '<li class="none">Belum ada prediksi.</li>';
    return;
  }
  history.forEach((h) => {
    const li = document.createElement("li");
    li.innerHTML = '<img alt=""><div class="h-info"><span class="h-name"></span><span class="h-model"></span></div><span class="h-conf"></span>';
    li.querySelector("img").src = h.thumb;
    li.querySelector(".h-name").textContent = h.name;
    li.querySelector(".h-model").textContent = h.model || "";
    li.querySelector(".h-conf").textContent = h.conf;
    el.hist.appendChild(li);
  });
}
function pushHistory(sourceCanvas, res, info) {
  if (!info.hasFace) return;
  const t = document.createElement("canvas");
  t.width = 60; t.height = 60;
  const sw = sourceCanvas.width, sh = sourceCanvas.height, m = Math.min(sw, sh);
  t.getContext("2d").drawImage(sourceCanvas, (sw - m) / 2, (sh - m) / 2, m, m, 0, 0, 60, 60);
  history.unshift({
    thumb: t.toDataURL("image/jpeg", 0.7),
    name: info.known ? res.label : "Tidak dikenali",
    model: res._modelName || getSelectedModel().name,
    conf: pct(info.conf),
  });
  history = history.slice(0, CFG.HISTORY_MAX);
  renderHistory();
}
el.clearHist.onclick = () => { history = []; renderHistory(); };

/* ---------- ambang ---------- */
el.th.oninput = () => {
  threshold = el.th.value / 100;
  el.thVal.textContent = el.th.value + "%";
};

/* ---------- tab ---------- */
let mode = "upload";
function setMode(next) {
  mode = next;
  const up = next === "upload";
  el.seg.classList.toggle("cam", !up);
  el.tabUpload.classList.toggle("active", up);
  el.tabCamera.classList.toggle("active", !up);
  el.tabUpload.setAttribute("aria-selected", up);
  el.tabCamera.setAttribute("aria-selected", !up);
  el.ctlUpload.classList.toggle("hidden", !up);
  el.ctlCamera.classList.toggle("hidden", up);
  el.stage.classList.toggle("droppable", up);
  clearOverlay();
  if (up) {
    stopCamera();
    el.video.style.display = "none";
    el.view.style.display = upload.ready ? "block" : "none";
    el.overlay.style.display = upload.ready ? "block" : "none";
    el.stage.classList.toggle("has-media", upload.ready);
    el.emptyIcon.innerHTML = ICON_IMG;
    el.emptyTitle.textContent = "Belum ada gambar";
    el.emptyHint.textContent = "Seret foto wajah ke sini atau klik untuk memilih";
  } else {
    el.view.style.display = "none";
    el.video.style.display = stream ? "block" : "none";
    el.overlay.style.display = stream ? "block" : "none";
    el.stage.classList.toggle("has-media", !!stream);
    el.emptyIcon.innerHTML = ICON_CAM;
    el.emptyTitle.textContent = "Kamera belum menyala";
    el.emptyHint.textContent = "Tekan “Nyalakan kamera” dan izinkan akses";
  }
  resetResult();
}
el.tabUpload.onclick = () => mode !== "upload" && setMode("upload");
el.tabCamera.onclick = () => mode !== "camera" && setMode("camera");

function setBusy(b) {
  el.stage.classList.toggle("busy", b);
  el.stage.style.setProperty("--h", el.stage.clientHeight + "px");
}

/* ==========================================================================
   MODE UPLOAD
   ========================================================================== */
const upload = { ready: false, w: 0, h: 0 };

async function loadFile(file) {
  if (!file || !file.type.startsWith("image/")) return toast("File harus berupa gambar.", true);
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { return toast("Gambar tidak bisa dibaca.", true); }
  const s = Math.min(1, CFG.MAX_SIZE / Math.max(bmp.width, bmp.height));
  upload.w = Math.round(bmp.width * s);
  upload.h = Math.round(bmp.height * s);
  el.view.width = upload.w; el.view.height = upload.h;
  el.view.getContext("2d").drawImage(bmp, 0, 0, upload.w, upload.h);
  upload.ready = true;
  el.view.style.display = "block";
  el.overlay.style.display = "block";
  el.stage.classList.add("has-media");
  clearOverlay();
  resetResult();
  el.btnPredict.disabled = false;
  el.btnClear.disabled = false;
}

el.btnPick.onclick = () => el.file.click();
el.file.onchange = () => { if (el.file.files[0]) loadFile(el.file.files[0]); el.file.value = ""; };
el.stage.addEventListener("click", () => { if (mode === "upload" && !upload.ready) el.file.click(); });
["dragenter", "dragover"].forEach((ev) =>
  el.stage.addEventListener(ev, (e) => { if (mode !== "upload") return; e.preventDefault(); el.stage.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) =>
  el.stage.addEventListener(ev, (e) => { e.preventDefault(); el.stage.classList.remove("over"); }));
el.stage.addEventListener("drop", (e) => {
  if (mode === "upload" && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
});

el.btnPredict.onclick = async () => {
  if (!upload.ready) return;
  el.btnPredict.disabled = true;
  setBusy(true);
  try {
    const res = await predict(await toBlob(el.view));
    const info = showResult(res);
    drawBox(res, upload.w, upload.h, false, info.known);
    pushHistory(el.view, res, info);
  } catch (err) {
    toast("Gagal memprediksi: " + err.message, true);
  } finally {
    setBusy(false);
    el.btnPredict.disabled = false;
  }
};

el.btnClear.onclick = () => {
  upload.ready = false;
  el.view.style.display = "none";
  el.overlay.style.display = "none";
  el.stage.classList.remove("has-media");
  el.btnPredict.disabled = true;
  el.btnClear.disabled = true;
  clearOverlay();
  resetResult();
};

/* ==========================================================================
   MODE KAMERA
   ========================================================================== */
let stream = null;
let liveOn = false;
const grab = document.createElement("canvas");

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia)
    return toast("Kamera butuh localhost atau HTTPS, atau browser tidak mendukung.", true);
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (err) {
    const m = err.name === "NotAllowedError" ? "Izin kamera ditolak. Aktifkan lewat ikon gembok di address bar."
      : err.name === "NotFoundError" ? "Kamera tidak ditemukan."
      : "Gagal mengakses kamera: " + err.message;
    return toast(m, true);
  }
  el.video.srcObject = stream;
  el.video.style.display = "block";
  el.overlay.style.display = "block";
  el.stage.classList.add("has-media");
  el.btnCam.textContent = "Matikan kamera";
  el.btnSnap.disabled = false;
  el.live.disabled = false;
}

function stopCamera() {
  liveOn = false;
  el.live.checked = false;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  el.video.srcObject = null;
  el.video.style.display = "none";
  el.btnCam.textContent = "Nyalakan kamera";
  el.btnSnap.disabled = true;
  el.live.disabled = true;
  if (mode === "camera") {
    el.overlay.style.display = "none";
    el.stage.classList.remove("has-media");
  }
  clearOverlay();
}
el.btnCam.onclick = () => (stream ? (stopCamera(), resetResult()) : startCamera());

async function captureAndPredict(saveHistory) {
  const vw = el.video.videoWidth, vh = el.video.videoHeight;
  if (!vw || !vh) return;
  const s = Math.min(1, CFG.MAX_SIZE / Math.max(vw, vh));
  const cw = Math.round(vw * s), ch = Math.round(vh * s);
  grab.width = cw; grab.height = ch;
  grab.getContext("2d").drawImage(el.video, 0, 0, cw, ch); // frame dikirim tanpa mirror
  const res = await predict(await toBlob(grab));
  if (!stream) return; // kamera dimatikan saat menunggu
  const info = showResult(res);
  drawBox(res, cw, ch, true, info.known); // tampilan video mirror, kotak ikut di-flip
  if (saveHistory) pushHistory(grab, res, info);
}

el.btnSnap.onclick = async () => {
  el.btnSnap.disabled = true;
  setBusy(true);
  try { await captureAndPredict(true); }
  catch (err) { toast("Gagal memprediksi: " + err.message, true); }
  finally { setBusy(false); el.btnSnap.disabled = !stream; }
};

el.live.onchange = async () => {
  liveOn = el.live.checked;
  el.btnSnap.disabled = liveOn || !stream;
  if (!liveOn) { clearOverlay(); return; }
  while (liveOn && stream) {
    try { await captureAndPredict(false); }
    catch (err) {
      toast("Live berhenti: " + err.message, true);
      liveOn = false; el.live.checked = false; el.btnSnap.disabled = !stream;
      break;
    }
    await new Promise((r) => setTimeout(r, CFG.LIVE_INTERVAL_MS));
  }
};

window.addEventListener("beforeunload", stopCamera);

/* ---------- init ---------- */
el.stage.classList.add("droppable");
el.emptyIcon.innerHTML = ICON_IMG;
el.video.style.display = "none";
el.view.style.display = "none";
el.overlay.style.display = "none";
renderHistory();
loadStatus();
