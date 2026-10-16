# HRIS web runtime: static dist served by nginx. The build (pnpm) runs in
# GitHub Actions, never inside this image: Dokploy pulls the finished image.
FROM nginx:1.30.6-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/

EXPOSE 80
