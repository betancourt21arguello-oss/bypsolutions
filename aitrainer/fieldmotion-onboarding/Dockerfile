FROM mcr.microsoft.com/playwright:v1.66.0-noble

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 3000

# Turnstile needs a real browser window: run headed Chromium under Xvfb.
CMD ["xvfb-run", "-a", "-s", "-screen 0 1280x900x24", "node", "server.js"]
