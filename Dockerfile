# Build stage: the development dependencies compile the code, then leave.
# Node 26, as the other services of the platform: the security library that
# reads the session tokens needs Node 20.19 or later.
FROM node:26-alpine AS build

WORKDIR /app
# Dependencies first: a change of the source code reuses this layer
COPY package.json package-lock.json ./
# No lifecycle script of the dependencies runs during the build
RUN npm ci --ignore-scripts

COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# Run stage: the compiled code and the production dependencies only
FROM node:26-alpine

WORKDIR /app
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# The service writes no file: it runs as the image's node user, not root
USER node

ENV NODE_ENV=production
EXPOSE 3000

# Started with node, not "nest start": the CLI is a development dependency
# and would compile the code again at each start
CMD ["node", "dist/main.js"]
