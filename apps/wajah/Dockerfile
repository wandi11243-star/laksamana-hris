# Layanan sidik wajah: Node 24 polos, tanpa framework. Build memakai
# konteks root repo (butuh packages/wajah + model dari apps/web).
# Contoh: docker build -f apps/wajah/Dockerfile -t hris-wajah:dev .
FROM node:24-slim AS bangun

RUN corepack enable
WORKDIR /src
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/wajah/package.json packages/wajah/package.json
COPY apps/wajah/package.json apps/wajah/package.json
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY packages/wajah packages/wajah
COPY apps/wajah apps/wajah
COPY apps/web/public/models apps/web/public/models

# Model tidak diganti (A3): cocokkan sha256 sebelum build.
RUN echo "ebafce4e3c118d6554634be5c27ab333b4c047a9a8c3faf1d7cf93101c22f0f0  apps/web/public/models/face_detection_yunet_2026may.onnx" | sha256sum -c - \
 && echo "2b0e941e6f16cc048c20aee0c8e31f569118f65d702914540f7bfdc14048d78a  apps/web/public/models/face_recognition_sface_2021dec_int8.onnx" | sha256sum -c -

RUN pnpm --filter @laksamana/wajah build \
 && pnpm --filter wajah build \
 && pnpm --filter wajah --prod deploy /keluar

FROM node:24-slim

RUN useradd -r -u 1001 wajah
WORKDIR /app
COPY --from=bangun /keluar /app
COPY --from=bangun /src/apps/web/public/models /app/models
RUN chown -R wajah:wajah /app
USER wajah

ENV NODE_ENV=production \
    PORT=8080 \
    WAJAH_WORKER=4 \
    WAJAH_MODEL_DIR=/app/models

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/face/healthz').then((r) => { if (!r.ok) process.exit(1); })"

CMD ["node", "dist/main.js"]
