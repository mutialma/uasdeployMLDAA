# FaceScan UI

Frontend face recognition (upload gambar + kamera) dengan pilihan 5 model dan server Node.js (Express).

## Model yang tersedia
1. `svm-baseline` — 01. SVM Baseline
2. `svm-quickhull` — 02. SVM QuickHull
3. `svm-weighted-hull` — 03. SVM Weighted Hull
4. `svm-optimized` — 04. SVM Optimized
5. `arcface-r50` — 05. ArcFace R50

## Jalankan
    npm install
    npm run demo                                   # tanpa model, hasil acak
    MODEL_API_URL=http://127.0.0.1:5000/predict npm start   # dengan API modelmu

Di PowerShell (Windows):
    $env:DEMO="true"; npm start
    $env:MODEL_API_URL="http://127.0.0.1:5000/predict"; npm start

Jika tiap model punya endpoint berbeda, bisa diatur lewat env var:
- `MODEL_URL_SVM_BASELINE`
- `MODEL_URL_SVM_QUICKHULL`
- `MODEL_URL_SVM_WEIGHTED_HULL`
- `MODEL_URL_SVM_OPTIMIZED`
- `MODEL_URL_ARCFACE_R50`

Buka http://localhost:3000 (kamera butuh localhost atau HTTPS).

## Kontrak API model
POST multipart, field `image` (ubah lewat `MODEL_FIELD`) dan field `model` (ubah lewat `MODEL_SELECTOR_FIELD`). Balasan JSON:
    { "label": "nama", "confidence": 0.93, "box": [x,y,w,h], "probabilities": {"A": 0.93} }
`box` dan `probabilities` opsional. Jika tidak ada wajah: `{ "label": null }`.
