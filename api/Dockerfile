FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache curl
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./

# Expose agent install script
RUN mkdir -p /app/data/agent
COPY --from=build /app/../agent/certjem-agent.sh /app/data/agent/
RUN chmod +x /app/data/agent/certjem-agent.sh

EXPOSE 3001
CMD ["node", "dist/index.js"]
