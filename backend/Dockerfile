FROM node:20-alpine

WORKDIR /app

# Install dependencies first to leverage Docker layer caching
COPY package*.json ./
RUN npm ci --only=production

# Copy backend source code
COPY src ./src

EXPOSE 5000

CMD ["node", "src/server.js"]