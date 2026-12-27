FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund || npm install --omit=dev --no-audit --no-fund
COPY . .
RUN node scripts/patch-baileys.js
# Banner binary repo snapshot mein text (base64) rakha hai; build par asal jpg wapas banti hai
RUN if [ ! -f assets/menu-song.mp3 ] && [ -f assets/menu-song.mp3.b64 ]; then base64 -d assets/menu-song.mp3.b64 > assets/menu-song.mp3; fi
RUN if [ ! -f public/assets/banner.jpg ] && [ -f public/assets/banner.jpg.b64 ]; then base64 -d public/assets/banner.jpg.b64 > public/assets/banner.jpg; fi
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data
EXPOSE 8080
CMD ["npm","start"]
