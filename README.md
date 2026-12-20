# FaceScan UI

Frontend face recognition (upload gambar + kamera) dengan server Node.js (Express).

## Jalankan
    npm install
    npm run demo                                   # tanpa model, hasil acak
    MODEL_API_URL=http://127.0.0.1:5000/predict npm start   # dengan model SVM-mu

Buka http://localhost:3000 (kamera butuh localhost atau HTTPS).

## Kontrak API model
POST multipart, field `image` (ubah lewat MODEL_FIELD). Balasan JSON:
    { "label": "nama", "confidence": 0.93, "box": [x,y,w,h], "probabilities": {"A": 0.93} }
`box` dan `probabilities` opsional. Jika tidak ada wajah: `{ "label": null }`.
