# Bouwt de API als container voor Scaleway Serverless Containers.
# Bouwen vanaf de root van de repo: docker build -f apps/api/Dockerfile .
FROM node:22-slim AS bouw
WORKDIR /repo
RUN corepack enable
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile --filter @langshetveld/api... \
 && pnpm --filter @langshetveld/shared build \
 && pnpm --filter @langshetveld/api build \
 && pnpm --filter @langshetveld/api deploy --prod --legacy /uit

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=bouw /uit .
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]
