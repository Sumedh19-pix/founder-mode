# The hosted copy (Render web service): the built page, the shared world and the model calls on
# one port (server/main.ts). The world is kept in SQLite under /app/data: mount a disk there.
# docker build -t pixelworld . && docker run -p 3000:3000 -v pixelworld:/app/data pixelworld
FROM oven/bun:1.3.14 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build && bun build server/main.ts --target=bun --outfile=dist/server/main.js

FROM oven/bun:1.3.14-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app/dist ./dist
# Runs as root: a Render disk mounted at /app/data is root-owned, and the world must be writable.
RUN mkdir -p /app/data
EXPOSE 3000
CMD ["bun", "dist/server/main.js"]
