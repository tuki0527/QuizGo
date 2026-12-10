FROM node:22-slim

WORKDIR /app

COPY package.json bun.lock* package-lock.json* ./
RUN npm install

COPY tsconfig.json game_config.json ./
COPY server.ts ./
COPY src ./src
COPY templates ./templates

RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
ENV PORT=3000
ENV QUIZGO_SQLITE_PATH=/data/quizgo.db
ENV ALLOWED_ORIGINS=https://tuki0527.github.io

EXPOSE 3000

CMD ["npm", "start"]
