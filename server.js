import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = process.env.PORT || 3000;
// Alamat endpoint model SVM kamu (Flask/FastAPI). Harus menerima multipart dengan satu file gambar.
const MODEL_API_URL = process.env.MODEL_API_URL || "http://127.0.0.1:5000/predict";
// Nama field file yang diharapkan oleh API modelmu.
const MODEL_FIELD = process.env.MODEL_FIELD || "image";
// DEMO=true -> tidak memanggil model, mengembalikan hasil acak (untuk melihat tampilan).
const DEMO = process.env.DEMO === "true";

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/config", (_req, res) => {
  res.json({ demo: DEMO, modelApi: DEMO ? null : MODEL_API_URL });
});

function fakeResult() {
  const names = ["Alya", "Budi", "Citra", "Dimas"];
  const raw = names.map(() => Math.random() ** 2 + 0.05);
  const sum = raw.reduce((a, b) => a + b, 0);
  const probabilities = Object.fromEntries(names.map((n, i) => [n, raw[i] / sum]));
  const [label, confidence] = Object.entries(probabilities).sort((a, b) => b[1] - a[1])[0];
  return { label, confidence, probabilities };
}

app.post("/api/predict", upload.single("image"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Tidak ada gambar yang dikirim." });

  if (DEMO) {
    await new Promise((r) => setTimeout(r, 400));
    return res.json(fakeResult());
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const form = new FormData();
    form.append(
      MODEL_FIELD,
      new Blob([req.file.buffer], { type: req.file.mimetype }),
      req.file.originalname || "frame.jpg"
    );

    const upstream = await fetch(MODEL_API_URL, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });
    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json({ error: data.error || `API model membalas status ${upstream.status}` });
    }
    res.json(data);
  } catch (err) {
    const msg =
      err.name === "AbortError"
        ? "API model terlalu lama merespons (timeout)."
        : `Tidak bisa menghubungi API model di ${MODEL_API_URL}`;
    res.status(502).json({ error: msg });
  } finally {
    clearTimeout(timer);
  }
});

// Penanganan error multer (mis. file terlalu besar)
app.use((err, _req, res, _next) => {
  const msg = err.code === "LIMIT_FILE_SIZE" ? "Ukuran gambar maksimal 8 MB." : err.message;
  res.status(400).json({ error: msg });
});

app.listen(PORT, () => {
  console.log(`\n  Face UI berjalan di http://localhost:${PORT}`);
  console.log(DEMO ? "  Mode: DEMO (hasil acak)" : `  Model API: ${MODEL_API_URL}`);
  console.log("");
});
