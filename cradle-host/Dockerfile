FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=cradle_src package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && mkdir /run/cradle /policy && chown 10001:10001 /run/cradle /policy
COPY --from=cradle_src core/ ./core/
COPY --from=cradle_src server/ ./server/
COPY host.mjs .
USER 10001:10001
CMD ["node","host.mjs"]
