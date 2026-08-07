FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY tests ./tests
COPY public ./public
COPY vitest.config.ts playwright.config.ts ./
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist/src ./dist
COPY public ./public
COPY tokens.css ./tokens.css
COPY migrations ./migrations
EXPOSE 3000
CMD ["sh", "-c", "node dist/database/migrate.js && node dist/database/seed.js && node dist/server.js"]
