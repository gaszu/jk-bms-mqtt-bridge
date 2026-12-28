ARG BUILD_FROM=docker.io/library/node:24.24.0-alpine
FROM ${BUILD_FROM} AS build
WORKDIR /bridge
COPY . .
RUN node verify.cjs && npm ci --no-audit --no-fund --omit=dev
FROM ${BUILD_FROM}
WORKDIR /bridge
COPY --from=build /bridge/node_modules ./node_modules
COPY --from=build /bridge/src ./src
COPY --from=build /bridge/LICENSE /bridge/LICENSING.md /bridge/NOTICE.md /bridge/PREMIUM_LICENSE.md /bridge/COMMERCIAL_LICENSE.md ./
COPY --from=build /bridge/license-scope.json ./
COPY --from=build /bridge/LICENSES/MIT.txt ./LICENSES/MIT.txt
COPY --from=build /bridge/docs/LICENSE-SCOPE.md ./docs/LICENSE-SCOPE.md
ENV NODE_ENV=production
CMD ["node", "src/main.cjs"]
