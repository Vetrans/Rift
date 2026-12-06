FROM node:24-alpine

WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/server/package.json ./apps/server/
RUN npm ci --omit=dev --workspace=@deadshot-oss/shared --workspace=@deadshot-oss/server

COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/server ./apps/server

RUN npm run build --workspace=@deadshot-oss/shared && npm run build --workspace=@deadshot-oss/server

EXPOSE 3001
CMD ["node", "apps/server/dist/index.js"]
