FROM node:22-trixie-slim

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev

COPY . .

RUN mkdir -p /app/database

ENV NODE_ENV=production
ENV DB_PATH=/app/database/techops.db

EXPOSE 3000

CMD ["node", "src/server.js"]
