# CineHD

Interfaz de streaming de cine y series construida con Next.js. Gestiona catálogo, búsqueda, progreso, watchlist, historial, reproductor y fuentes embebidas.

## Stack

- Next.js 15 + React 19
- TypeScript
- Tailwind CSS 4
- TanStack Query
- Zustand
- Sharp
- TMDB como fuente de metadatos

## Desarrollo

```bash
npm install
cp .env.example .env
npm run dev
```

La app queda disponible en `http://localhost:3046/peliculas`.

## Variables de entorno

```env
TMDB_API_KEY=
# TMDB_READ_TOKEN=
PROXYHD_DATA_DIR=/srv/webproxy-data/data/proxyhd
```

`TMDB_API_KEY` es opcional; sin ella se usa el catálogo local de demostración. `PROXYHD_DATA_DIR` define el directorio de caché, catálogo y datos de usuario.

## Scripts

```bash
npm run dev
npm run build
npm run start
npm run typecheck
```

## Despliegue

El repositorio incluye `deploy.sh` para sincronizar y reconstruir la app en el servidor configurado. Las variables reales no se versionan; deben existir en el servidor.

## Estructura

- `app/` — rutas y API de Next.js
- `components/` — interfaz y reproductor
- `lib/` — catálogo, TMDB, imágenes, permisos y almacenamiento
- `public/` — assets estáticos

## Licencia

MIT
