# Netflis
Plataforma de streaming simulada: **React + Vite** en el frontend, **Node.js + Express** en el backend y
**PostgreSQL** como base de datos.

- Para entrar hay que **iniciar sesión o crear una cuenta** (botones arriba a la derecha). De fondo, un mosaico del catálogo en movimiento.
- En **/planes** se elige Plata, Oro o Diamante y se paga **cada mes, cada 6 meses o cada año** (compra simulada).
- Catálogo de **100 títulos** (50 películas y 50 series) con búsqueda, filtros, detalle y Mi lista.
- Al pasar el mouse por una tarjeta se reproduce el **tráiler de YouTube sin sonido**, con un botón para activarlo.
- Compra, renta (48 horas desde que se empieza a ver) e historial de compras.
- **Perfil**: datos de la cuenta, plan en curso y programados (cambiar o **cancelar**), títulos comprados y rentados, e historial.

## Instalación y ejecución

Requisitos: Node.js 22.9 o superior y PostgreSQL 16 o superior.

```bash
git clone https://github.com/ultronLegacyy/movie-explorer.git
cd movie-explorer
npm install
cp .env.example .env          # y escribe tu DATABASE_URL
```

**Base de datos nueva:**

```bash
psql "$DATABASE_URL" -f db/schema.sql     # borra y crea las tablas
psql "$DATABASE_URL" -f db/datos.sql      # planes, géneros y 100 títulos
```

**Base que ya tenías** (no borra usuarios ni compras): aplica las migraciones de `db/migraciones/` en orden.

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migraciones/001-semestral-y-trailers.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migraciones/002-cancelar-plan.sql
```

**Ejecutar** (dos terminales):

```bash
npm run api     # API en http://localhost:3000
npm run dev     # página en http://localhost:5173 (abre esta)
```

Versión final: `npm run build` y luego `NODE_ENV=production npm start` (abre http://localhost:3000).
Pruebas: `npm test` (las de la API usan la base del `.env`; sin `DATABASE_URL` se saltan).

## Estructura

```
db/
├── schema.sql            Tablas
├── datos.sql             Planes, géneros y 100 títulos
└── migraciones/          Cambios para bases que ya existen
server/
├── index.js / app.js     Express: rutas /api, archivos de dist/ y /planes en producción
├── db.js                 Conexión a PostgreSQL
├── auth.js, validar.js   Contraseñas, sesión y validaciones
└── rutas/                auth, titulos, compras (planes, compras, rentas, «Ver ahora»), favoritos
src/
├── App.jsx               Vistas, búsqueda, filtros y la ruta /planes
├── sesion.jsx            Sesión y Mi lista (contexto)
├── api.js                Llamadas al backend
└── components/           PaginaSesion (login y mosaico), PaginaPlanes, PantallaPlanes, PantallaPerfil, Tarjeta (tráiler), …
pruebas/                  node:test (lógica y API)
```

## Tráileres e imágenes

Cada título guarda el id de su tráiler de YouTube. La miniatura de la tarjeta es la de ese video
(`i.ytimg.com`) y el tráiler se muestra con el reproductor incrustado de YouTube
(`youtube-nocookie.com`). Los videos son de sus canales en YouTube; no se guardan en el proyecto.
Las sinopsis son textos propios.

## Cómo trabajamos

- `main` está protegida: los cambios entran por Pull Request y deben pasar el build, las pruebas y el escaneo de secretos.
- Cada quien trabaja en su propia rama (`feat/...`, `fix/...`) creada desde `main`.
