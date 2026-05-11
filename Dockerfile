FROM node:20-alpine

WORKDIR /app

# System deps for native modules
RUN apk add --no-cache python3 make g++

# Install deps first (cache layer)
COPY package.json package-lock.json* ./
RUN npm install

# Source is mounted via volume, not COPY
# This keeps the image reusable across code changes

CMD ["npm", "run", "dev:mp-weixin"]
