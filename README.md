# Spotless Wrapped

**Tu año en música, escuches donde escuches.** Spotless genera un resumen anual al estilo de las historias de fin de año de los servicios de streaming para quienes escuchan en Apple Music, YouTube Music, Deezer, Tidal, Amazon Music o cualquier otra plataforma, y permite compartirlo en redes.

> Spotless no está afiliado a ninguna plataforma de streaming. Todo el copy, el logo, las ilustraciones y los fondos animados son originales; las tipografías son libres (Anybody y Figtree).

---

## Estrategia: ¿de dónde salen los datos?

Las otras plataformas no ofrecen una API con tu historial anual, así que Spotless combina tres fuentes y las normaliza a un mismo formato (`Play[]`):

| Fuente | Cómo funciona | Precisión |
| --- | --- | --- |
| **Link de la playlist del año** (recomendado) | El usuario pega el link de su **Recap de YouTube Music**, su **Replay de Apple Music** o una playlist pública de Deezer. La API lee la playlist pública, limpia los títulos («Artista - Canción (Official Video)») y reconoce cada canción en el catálogo de Deezer. El **orden** de la lista define el ranking: cada posición pesa `1 / rank^0.7` y de ahí salen los artistas, álbumes, géneros, la edad musical y el estado. | Ranking real del año, pero sin conteo de reproducciones. Los minutos se estiman con las horas al día que indica el usuario, y la historia lo dice. |
| **Exportación de datos** | El usuario sube el `.zip`/archivo que pide a su plataforma (derecho de acceso GDPR): Apple Music (privacy.apple.com), YouTube Music (Google Takeout, JSON o HTML), Deezer (`.xlsx`), Amazon Music o un CSV genérico. **Se procesa 100 % en el navegador** (Web Worker); los archivos nunca salen del dispositivo. | Alta, aunque obtener la exportación tarda de horas a días. |
| **Modo manual** | El usuario busca y ordena sus 5 artistas, canciones y álbumes favoritos, y estima cuántas horas escucha al día. | Declarada (se indica en las historias). |

Luego, para cada canción y artista top, la API busca portada, foto, preview de 30 s, duración, año de lanzamiento y géneros (Deezer e iTunes), con caché en Postgres. Solo viaja metadata musical, nunca el historial completo.

### Qué muestra el Wrapped

1. Intro y contador global de personas que ya vieron su Wrapped.
2. Primera canción del año.
3. Minutos escuchados, con un nivel que cambia de color según cuánto escuchaste y el percentil entre usuarios de Spotless.
4. Edad musical, con un quiz si hay datos del año anterior.
5. Estado sentimental musical (seis estados).
6. Géneros top: interactivos, cada uno toca su canción.
7. Canción #1 y top 5, con un recibo «TOP 20» que trae el gráfico por mes.
8. Álbumes: una pila de discos que se desliza.
9. Lugar para escuchar (12 escenas propias).
10. Top 5 artistas en un sobre de cartas coleccionables, con «poder de escucha».
11. Artista #1.
12. Gemelo sonoro: emparejamiento anónimo entre usuarios de Spotless.
13. Máquina del tiempo, con los años anteriores encontrados en los datos.
14. Tres tarjetas resumen en 9:16 para Instagram Stories, exportables a PNG en 1080×1920 y compartibles con el menú nativo de compartir del celular.

Cada Wrapped guardado recibe un link `/s/:slug`. Ese link genera la vista previa (Open Graph) que muestran las redes y redirige a `/w/:slug`.

---

## Arquitectura

Monorepo **Nx** con:

```
apps/web               Angular 22 (zoneless, signals, Signal Forms, i18n ES/EN en runtime)
apps/api               NestJS + Prisma + PostgreSQL
packages/wrapped-core  TypeScript compartido: tipos, importadores, agregación y cálculo del Wrapped
```

Así fluyen los datos, de punta a punta:

1. **Origen:** el historial llega por un link de playlist (`POST /api/playlist`), por archivos subidos o por el modo manual.
2. **Web Worker** (`wrapped-core`): `importFiles()` → `aggregateHistory()` → `metadataRequestFor()`.
3. **Metadata:** `POST /api/metadata` consulta Deezer e iTunes, con caché en Postgres.
4. **Cálculo:** `buildWrapped()` arma el resultado (en el navegador).
5. **Guardado:** `POST /api/wraps` agrega el percentil, el contador y el gemelo sonoro, y devuelve el slug y el token para borrar.
6. **Historias:** se muestran en `/wrapped` y se comparten como PNG o como link.

- **Fondo «térmico»:** shader WebGL2 propio (`apps/web/src/app/ui/thermal-bg.ts`). Usa ruido simplex, lo convierte en curvas de nivel y lo colorea con una paleta tipo mapa de calor.
- **Sin login: identidad por dispositivo.** La API le asigna a cada navegador un identificador aleatorio de 256 bits en una cookie `httpOnly` (`spotless_device`), que dura ~1 año y se renueva con cada visita. La base solo guarda su hash SHA-256. Cada dispositivo tiene **un Wrapped por año**: al crear uno nuevo, reemplaza al anterior y su link deja de funcionar. Desde el inicio se puede ver, crear uno nuevo o eliminar el propio. La cookie no pasa entre navegadores: el navegador interno de Instagram o WhatsApp, el modo incógnito o borrar los datos del navegador cuentan como otro dispositivo.

---

## Correr en local

Requisitos:
- **Node** con nvm: `nvm use` (versión LTS).
- **Docker**: en esta Mac, OrbStack.

```bash
npm install
cp .env.example .env
npm run db:up                 # Postgres 17 en Docker
npm run db:migrate            # crea las tablas
npx nx serve web              # levanta la API (:3000) y la web (:4200)
```

Abre http://localhost:4200. En http://localhost:4200/demo hay un Wrapped de ejemplo con artistas ficticios.

Comandos útiles:

```bash
npx nx run-many -t test       # tests del core (vitest) y de la API (jest)
npx nx run-many -t lint
npx nx run-many -t build
```

### Variables de entorno

| Variable | Para qué |
| --- | --- |
| `DATABASE_URL` | Postgres |
| `API_PORT` | Puerto de la API (3000). No se llama `PORT` porque Nx carga el `.env` en todas las tareas y el servidor de Angular lo tomaría. |
| `WEB_ORIGIN` / `PUBLIC_URL` | CORS, redirecciones y links para compartir |


---

## Despliegue (Railway)

Todo corre en **un solo servicio** con Docker: NestJS sirve la API y también el build de Angular, así que la app, la API (`/api/*`) y los links para compartir (`/s/*`) viven en el mismo dominio. La base es un **PostgreSQL administrado** de Railway.

- `Dockerfile`: build de producción de la web y la API, con una imagen final que solo tiene dependencias de producción.
- `.railway/railway.ts`: infraestructura como código. Define el servicio, la base de datos, el healthcheck (`/api/health`), las migraciones antes de cada deploy (`prisma migrate deploy`) y las variables. Los secretos no se guardan en el repo: se definen en Railway.

Para probar la imagen en local:

```bash
docker build -t spotless .
docker run --rm -e DATABASE_URL=postgresql://spotless:spotless@host.docker.internal:5432/spotless spotless npx prisma migrate deploy --config prisma.config.ts
docker run -p 3100:3000 -e DATABASE_URL=postgresql://spotless:spotless@host.docker.internal:5432/spotless \
  -e WEB_ORIGIN=http://localhost:3100 -e PUBLIC_URL=http://localhost:3100 spotless
```

**Producción:** https://spotless.combinatoria.club. Es un dominio propio creado con `railway domain`, con DNS CNAME a Railway y un registro TXT de verificación. La dirección `*.up.railway.app` redirige con 301 al dominio propio.

Variables en producción:
- `DATABASE_URL`: la toma de la base de Railway.
- `WEB_ORIGIN` y `PUBLIC_URL`: `https://spotless.combinatoria.club`.
- `CANONICAL_ORIGIN`: `https://spotless.combinatoria.club`. Cualquier otro host redirige ahí, salvo `/api/health`.
- `TRUST_PROXY=1`.

## Pendientes conocidos

- **Playlists de YouTube:** se leen hasta 100 canciones, lo que cubre el Recap completo. La lectura depende del HTML público de YouTube y Apple Music, así que si cambian su página hay que ajustar el parser (`apps/api/src/playlist/playlist-parse.ts`).
- **Apple Music Replay:** el parser está validado con una playlist pública de Apple Music, pero todavía no con un Replay real.
- **Deezer:** `releaseYear` corresponde a la edición que encuentra, así que una remasterización puede mover la edad musical.
- **Previews:** los de Deezer pasan por la API (`/api/preview/deezer/:id`) porque sus URLs expiran.
- **Escala:** los rate limits y cachés en memoria de la API asumen una sola instancia. Para escalar horizontalmente harían falta Redis o similar.
- **Hosting:** todavía no está definido el despliegue (por decidir).
