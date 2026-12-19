FROM node:26-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@10.0.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY client/package.json client/
COPY shared/package.json shared/
RUN pnpm --filter @gm-table/client... install --frozen-lockfile
COPY tsconfig*.json ./
COPY shared shared/
COPY client client/
WORKDIR /app/client
RUN VITE_API_URL="" VITE_WS_URL="" pnpm exec vite build

FROM nginx:alpine
COPY --from=build /app/client/dist/ /usr/share/nginx/html/
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/xordice-https.conf /etc/nginx/xordice-https.conf
COPY docker/nginx-start.sh /usr/local/bin/nginx-start.sh
ENTRYPOINT ["sh", "/usr/local/bin/nginx-start.sh"]
