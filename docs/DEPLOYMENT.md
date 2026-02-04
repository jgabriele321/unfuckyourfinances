# Deployment

This project is a static Vite app. You can deploy it as static files behind any web server.

## Option A: Static Hosting (Recommended)

1. Build the app:

```bash
npm install
npm run build
```

2. Serve the `dist/` folder with any static server:

```bash
npx serve dist
```

3. Put the static host behind your preferred reverse proxy (Caddy, Nginx) or Cloudflare Tunnel.

## Option B: Docker + Cloudflare Tunnel

This is an example structure (not included in repo by default):

```
.
├── docker-compose.yml
├── caddy
│   └── Caddyfile
└── dist
```

### Example docker-compose.yml

```yaml
version: "3.8"
services:
  web:
    image: caddy:2.8
    ports:
      - "8080:80"
    volumes:
      - ./dist:/usr/share/caddy
      - ./caddy/Caddyfile:/etc/caddy/Caddyfile

  cloudflared:
    image: cloudflare/cloudflared:latest
    command: tunnel --no-autoupdate run --token ${CLOUDFLARE_TUNNEL_TOKEN}
    environment:
      - CLOUDFLARE_TUNNEL_TOKEN=${CLOUDFLARE_TUNNEL_TOKEN}
    restart: unless-stopped
```

### Example Caddyfile

```
:80 {
  root * /usr/share/caddy
  file_server
}
```

### Cloudflare Tunnel Setup (High-Level)
1. Create a tunnel in Cloudflare Zero Trust.
2. Point it to your `web` service (localhost:8080).
3. Add the token to your environment and start docker-compose.

## Notes
- No backend services are required for the current version.
- OpenRouter API calls are made directly from the browser.
- If you want to keep API keys server-side, add a minimal proxy server and update the OpenRouter client.
