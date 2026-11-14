FROM node:22-alpine AS base
WORKDIR /app
COPY package.json package-lock.json .npmrc prisma.config.ts ./
COPY prisma ./prisma

# Desenvolvimento: todas as dependências, código montado por volume e hot reload.
FROM base AS dev
RUN npm ci
COPY . .
CMD ["npm", "run", "start:dev"]

# Migrações: precisa da CLI do Prisma, que fica fora da imagem de produção.
FROM base AS migrate
RUN npm ci
CMD ["npx", "prisma", "migrate", "deploy"]

FROM base AS build
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# Produção: só o necessário para correr, sem utilizador root.
FROM node:22-alpine AS prod
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main"]
