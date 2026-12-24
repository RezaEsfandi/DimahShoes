FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
ARG VITE_STOREFRONT_URL
ENV VITE_STOREFRONT_URL=$VITE_STOREFRONT_URL
RUN npm run build

FROM nginx:1.30-alpine
ARG VITE_STOREFRONT_URL
COPY nginx.conf /etc/nginx/conf.d/default.conf
# The content editor frames the shop, and nothing else may be framed.
RUN origin="$(echo "$VITE_STOREFRONT_URL" | grep -oE '^https?://[A-Za-z0-9.:-]+')" && sed -i "s#__STOREFRONT_ORIGIN__#$origin#" /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
