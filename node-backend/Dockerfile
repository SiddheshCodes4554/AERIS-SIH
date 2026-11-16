FROM node:20-alpine

WORKDIR /app

# Copy package definitions
COPY package*.json ./

# Install production dependencies
RUN npm install --production

# Copy backend source
COPY . .

# Expose backend port (HTTP & WebSocket)
EXPOSE 8000

ENV PORT=8000
ENV NODE_ENV=production
ENV SITL_HOST=ardupilot-sitl
ENV SITL_PORT=5760
ENV MAVLINK_PROTOCOL=tcp
ENV BROADCAST_INTERVAL_MS=1000

CMD ["node", "server.js"]
