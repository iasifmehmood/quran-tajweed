# ---- Build the React client ----
FROM node:24-alpine AS client
WORKDIR /app/client
COPY client/package.json client/package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY client/ ./
RUN npm run build

# ---- Runtime: Node API + static client ----
FROM node:24-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/app/data \
    CLIENT_DIST=/app/client/dist \
    NODE_NO_WARNINGS=1
# LibreOffice prints the Excel report to PDF for the JPG download; the report
# fonts are installed so the picture matches the workbook (Carlito stands in
# for Calibri with identical metrics).
USER root
RUN apk add --no-cache libreoffice-calc libreoffice-writer poppler-utils fontconfig font-carlito ttf-dejavu
COPY fonts/*.ttf /usr/share/fonts/report/
RUN fc-cache -f

WORKDIR /app/server
COPY server/package.json server/package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund
COPY server/src ./src
COPY --from=client /app/client/dist /app/client/dist

# The workbook and SQLite file live in a mounted volume (see docker-compose.yml).
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "src/index.js"]
