FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
COPY fixtures/synthetic/sales-demo.csv /fixtures/synthetic/sales-demo.csv
COPY fixtures/synthetic/sales-demo.xlsx /fixtures/synthetic/sales-demo.xlsx
RUN npm run build

FROM nginx:alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
