# MAFIA 11 — Node LTS(alpine), 운영 의존성만, root가 아닌 사용자로 실행
FROM node:22-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY shared ./shared
COPY client ./client
# 계정 기록(선택 기능) 폴더 — node 사용자가 쓸 수 있게. 영구 보관하려면 볼륨을 붙인다: -v mafia-data:/app/data
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1
CMD ["node", "server/index.js"]
