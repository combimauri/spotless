# Spotless Wrapped

**Tu año en música, escuches donde escuches.**

Spotless arma tu resumen musical del año, en formato de historias, para quienes escuchan en YouTube Music, Apple Music, Deezer, Tidal, Amazon Music o cualquier otra plataforma, y te deja compartirlo en redes.

- **App:** https://spotless.combinatoria.club
- **Wrapped de ejemplo:** https://spotless.combinatoria.club/demo

> Spotless es un proyecto independiente: no está afiliado a Spotify ni a ninguna plataforma de streaming. Los textos, el logo, las ilustraciones y los fondos animados son originales. Las tipografías y las fotos tienen licencias libres (ver [Créditos](#créditos)).

---

## Por qué existe

Cada diciembre llega la temporada de los Wrapped y quienes no usamos Spotify nos quedamos mirando desde afuera. YouTube Music tiene su Recap y Apple Music su Replay, pero se quedan cortos en comparación. Spotless toma lo que esas plataformas sí te dan (la playlist del año, tu exportación de datos o, en el peor caso, tus favoritos de memoria) y lo convierte en una historia completa, interactiva y lista para compartir.

El proyecto se construyó de la mano de agentes de código ([Claude Code](https://claude.com/claude-code)): diseño, implementación, pruebas en el navegador y despliegue.

---

## Cómo se usa

1. Entra a https://spotless.combinatoria.club y elige cómo traer tu música:

   | Opción | Qué necesitas | Precisión |
   | --- | --- | --- |
   | **Link de tu playlist del año** (recomendado) | El link de tu **Recap de YouTube Music** (Biblioteca → Playlists → «Recap» → ⋮ → Compartir → Copiar link), tu **Replay de Apple Music** (debe ser pública) o una playlist pública de Deezer. | Ranking real del año, sin conteo de reproducciones. Los minutos se estiman con las horas al día que indiques, y la historia lo aclara. |
   | **Subir tus datos** | La exportación de tus datos: Apple Music (privacy.apple.com), YouTube Music (Google Takeout, JSON o HTML), Deezer (`.xlsx`), Amazon Music o un CSV con artista, canción y fecha. Puedes subir el `.zip` completo. | La más alta: reproducciones y minutos reales. Conseguir la exportación tarda de horas a días. |
   | **Armarlo a mano** | Buscar y ordenar tus 5 artistas, canciones y álbumes favoritos, y decir cuántas horas al día escuchas. | Declarada (las historias lo indican). |

2. Mira tu Wrapped: toca la derecha para avanzar y la izquierda para volver; en compu también funcionan las flechas del teclado y el botón «Siguiente».
3. Comparte cualquier historia con **«Compartir esta historia»**: aparece una vista previa de la imagen (1080×1920) para compartirla directo (por ejemplo, a Instagram Stories desde el celular) o descargarla.
4. Al final eliges una de las tres tarjetas resumen y puedes copiar tu link (`/s/:slug`), que muestra una vista previa en redes y abre tu Wrapped.

No hace falta crear cuenta. Cada navegador tiene **un Wrapped por año**: si creas otro, reemplaza al anterior. Desde la página de inicio puedes verlo, crear uno nuevo o borrarlo.

### Qué trae tu Wrapped

1. **Intro** con el contador de personas que ya vieron su Wrapped.
2. **Tu primera canción del año**, con fecha y hora.
3. **Minutos escuchados**: el número sube por etapas y la frase cambia de nivel; al final, tu percentil entre usuarios de Spotless.
4. **Edad musical**: un quiz si hay datos del año anterior y un número que sube o baja hasta tu edad de este año.
5. **Estado sonoro**: seis «estados sentimentales» con tu música.
6. **Géneros top**: tocar cada género pone una canción de ese género.
7. **Cuenta regresiva de canciones**, del #5 al #1, con un dato distinto por canción; luego el top 5 y un recibo «TOP 20» con el gráfico por mes.
8. **Álbumes**: una pila de discos que se desliza, con un dato y un preview por disco.
9. **Tu lugar para escuchar**: una foto del lugar que se recorre arrastrando, con tus canciones escondidas en sus rincones.
10. **Artistas**: un sobre que se abre deslizando, cinco cartas coleccionables que se dan vuelta, una revelación especial para tu #1 y una carpeta con las cinco cartas.
11. **Gemelo sonoro**: el país cuyo top se parece más a tu música, comparando con los rankings de Deezer.
12. **Máquina del tiempo**: tus años anteriores, uno por página.
13. **Resumen**: tres tarjetas para Instagram Stories.

---

## Cómo funciona

```
link / archivos / modo manual
        │
        ▼
Web Worker (wrapped-core) ── importa, normaliza y agrega tu historial en el navegador
        │
        ▼
POST /api/metadata ── portadas, fotos, previews, géneros y años (Deezer + iTunes, con caché)
        │
        ▼
buildWrapped() ── calcula rankings, edad musical, estado, lugar, cartas… (en el navegador)
        │
        ▼
POST /api/wraps ── guarda el resultado; suma percentil, contador global y gemelo sonoro
        │
        ▼
/wrapped y /w/:slug ── las historias · /s/:slug ── link para compartir con Open Graph
```

- **Privacidad primero.** Los archivos que subes se procesan 100 % en tu navegador, dentro de un Web Worker, y nunca salen de tu dispositivo. A la API solo viaja metadata musical (artista, canción) para buscar portadas, y al final el Wrapped ya calculado.
- **Del link de playlist al ranking.** La API lee la playlist pública, limpia los títulos («Artista - Canción (Official Video)») y reconoce cada canción en el catálogo de Deezer. El orden de la playlist define el ranking: cada posición pesa `1 / rank^0.7`, y de ahí salen artistas, álbumes, géneros, edad musical y estado.
- **Sin login.** La API le asigna a cada navegador un identificador aleatorio de 256 bits en una cookie `httpOnly` (`spotless_device`) y la base solo guarda su hash SHA-256. El modo incógnito o el navegador interno de Instagram cuentan como otro dispositivo.
- **Fondos «térmicos».** Son un shader WebGL2 propio (`apps/web/src/app/ui/thermal-bg.ts`): ruido simplex convertido en curvas de nivel y coloreado como un mapa de calor.
- **Imágenes para compartir.** Cada historia se renderiza a PNG de 1080×1920 con `html-to-image`, y se comparte con la Web Share API (solo la imagen, para que apps como Instagram la reciban como foto).

---

## Stack técnico y por qué

| Pieza | Tecnología | Por qué |
| --- | --- | --- |
| Monorepo | **Nx 24** | Web, API y la lógica compartida viven juntas; un solo comando construye, testea y hace lint de todo, con caché. |
| Lógica compartida | **TypeScript** (`packages/wrapped-core`) | Importadores, agregación y cálculo del Wrapped escritos una sola vez y usados por el navegador (Web Worker) y la API. Probados con Vitest. |
| Web | **Angular 22**: zoneless, signals, control flow, Signal Forms | Reactividad fina con signals para historias muy animadas, sin Zone.js; i18n ES/EN en tiempo de ejecución; tipado estricto de punta a punta. |
| Procesamiento de archivos | **Web Worker** + lectura de `.zip`/CSV/JSON/HTML/XLSX | El historial nunca sale del dispositivo y la interfaz no se congela con archivos grandes. |
| API | **NestJS 12** | Backend en el mismo lenguaje que el front, con módulos, inyección de dependencias y validación. |
| Base de datos | **PostgreSQL 17** + **Prisma 7** | Wraps guardados, caché de metadata y rankings por país, con consultas tipadas y migraciones versionadas. |
| Metadata musical | **APIs públicas de Deezer e iTunes** | Gratuitas y sin claves: portadas, fotos de artistas, previews de 30 s, géneros y años de lanzamiento. |
| Gráficos | **WebGL2** (shader propio) | Fondos animados livianos y únicos, sin videos ni librerías pesadas. |
| Capturas | **html-to-image** + Web Share API | PNG listos para Stories y el panel nativo de compartir del celular. |
| Tests | **Vitest** (core y web) y **Jest** (API) | Rápidos y con el mismo estilo en todo el monorepo. |
| Despliegue | **Docker** + **Railway** (infraestructura como código) | Una sola imagen sirve la API y la web en el mismo dominio (los links para compartir y la app comparten origen), con Postgres administrado y deploy automático en cada push a `main`. |

### Estructura

```
apps/web               Angular: páginas, historias (features/story), compartir (features/share), i18n
apps/api               NestJS + Prisma: playlist, metadata, búsqueda, wraps, previews, links /s/:slug
packages/wrapped-core  Tipos, importadores por plataforma, agregación y buildWrapped()
.railway/railway.ts    Infraestructura en Railway (servicio, base, healthcheck, migraciones)
Dockerfile             Build de producción de web + API en una sola imagen
```

### API

| Método y ruta | Qué hace |
| --- | --- |
| `GET /api/health` | Healthcheck |
| `POST /api/playlist` | Lee una playlist pública (YouTube Music, Apple Music, Deezer) y la reconoce en Deezer |
| `POST /api/metadata` | Portadas, fotos, previews, géneros y años para las canciones y artistas top |
| `GET /api/search` | Búsqueda para el modo manual |
| `GET /api/preview/deezer/:trackId` | Proxy de previews de Deezer (sus URLs expiran) |
| `POST /api/wraps` · `GET /api/wraps/:slug` · `DELETE /api/wraps/:slug` | Guardar, leer y borrar un Wrapped |
| `GET /api/device/wraps` | Wraps del dispositivo actual |
| `GET /api/stats` | Contador global |
| `GET /s/:slug` | Link para compartir: vista previa Open Graph y redirección a `/w/:slug` |

---

## Correr en local

Requisitos: **Node 26** (`nvm use` lee el `.nvmrc`) y **Docker** para Postgres.

```bash
npm install
cp .env.example .env
npm run db:up                 # Postgres 17 en Docker
npm run db:migrate            # crea las tablas
npx nx serve web              # levanta la API (:3000) y la web (:4200)
```

Abre http://localhost:4200. En http://localhost:4200/demo hay un Wrapped de ejemplo; para revisar historias puntuales sirven `?slide=N` y `?place=<id>` (por ejemplo `/demo?slide=21&place=rainy-cabin`).

Comandos útiles:

```bash
npx nx run-many -t test       # tests del core y la web (Vitest) y de la API (Jest)
npx nx run-many -t lint
npx nx run-many -t build
npm run db:down               # apaga Postgres
```

### Variables de entorno

Todas tienen un valor de ejemplo en `.env.example`; para desarrollo no hace falta cambiar nada. No hay claves de terceros.

| Variable | Para qué |
| --- | --- |
| `DATABASE_URL` | Conexión a Postgres |
| `API_PORT` | Puerto de la API (3000). No se llama `PORT` porque Nx carga el `.env` en todas las tareas y el servidor de Angular lo tomaría. |
| `WEB_ORIGIN` / `PUBLIC_URL` | CORS, redirecciones y links para compartir |
| `CANONICAL_ORIGIN` | (Producción) dominio al que se redirige cualquier otro host |
| `TRUST_PROXY` | (Producción) usar `X-Forwarded-For` detrás del proxy para los límites de uso |

---

## Despliegue

Producción corre en **Railway**, en **un solo servicio** con Docker: NestJS sirve la API (`/api/*`), los links para compartir (`/s/*`) y el build de Angular, todo en https://spotless.combinatoria.club. La base es un **PostgreSQL administrado**.

- `Dockerfile`: construye web y API; la imagen final solo tiene dependencias de producción.
- `.railway/railway.ts`: define el servicio, la base, el healthcheck, las migraciones antes de cada deploy (`prisma migrate deploy`) y las variables. No hay secretos en el repo: la única credencial (`DATABASE_URL`) la inyecta Railway.

Para probar la imagen en local:

```bash
docker build -t spotless .
docker run --rm -e DATABASE_URL=postgresql://spotless:spotless@host.docker.internal:5432/spotless spotless npx prisma migrate deploy --config prisma.config.ts
docker run -p 3100:3000 -e DATABASE_URL=postgresql://spotless:spotless@host.docker.internal:5432/spotless \
  -e WEB_ORIGIN=http://localhost:3100 -e PUBLIC_URL=http://localhost:3100 spotless
```

---

## Limitaciones conocidas

- **Playlists:** se leen hasta 100 canciones (cubre el Recap completo). La lectura depende del HTML público de YouTube y Apple Music; si cambian su página, hay que ajustar `apps/api/src/playlist/playlist-parse.ts`.
- **Apple Music Replay:** el parser está validado con playlists públicas de Apple Music, todavía no con un Replay real.
- **Años de lanzamiento:** Deezer devuelve la edición que encuentra, así que una remasterización puede mover la edad musical.
- **Escala:** los límites de uso y las cachés en memoria asumen una sola instancia; para escalar horizontalmente harían falta Redis o similar.

---

## Créditos

- **Tipografías:** [Anybody](https://fonts.google.com/specimen/Anybody) y [Figtree](https://fonts.google.com/specimen/Figtree) (SIL Open Font License).
- **Metadata y previews:** APIs públicas de Deezer e iTunes.
- **Fotos de «Tu lugar para escuchar»** (dominio público, CC0 o CC BY; las CC BY se acreditan también dentro de la app):

| Lugar | Autor | Licencia |
| --- | --- | --- |
| Tu cuarto a medianoche, con un disco girando | [rawpixel](https://www.rawpixel.com/image/5962904/free-public-domain-cc0-photo) | CC0 |
| Una cabaña mientras llueve afuera | [Daderot](https://commons.wikimedia.org/wiki/File:Interior_view_-_Swedish_Log_Cabin_-_Zilker_Botanical_Garden_-_Austin,_Texas_-_DSC08809.jpg) | CC0 |
| La cocina, bailando mientras hierve el agua | [Infrogmation of New Orleans](https://commons.wikimedia.org/wiki/File:Mid-1920s_House,_Downtown_Fort_Lauderdale_Florida,_January_2018_-_Interior_-_Kitchen_02.jpg) | CC BY 2.0 |
| Un taxi cruzando la ciudad a las 2 a. m. | [Owen Byrne](https://commons.wikimedia.org/wiki/File:Downpour_in_New_York.jpg) | CC BY 2.0 |
| Una terraza a la hora dorada | [ESO/P. Horálek](https://commons.wikimedia.org/wiki/File:A_Supernova_sunset_(upr_IMG_5600-CC).jpg) | CC BY 4.0 |
| Un sótano lleno, con el piso pegajoso | [Candycaneman](https://commons.wikimedia.org/wiki/File:LAKE_playing_at_The_Hideout_in_Chicago,_Illinois,_USA_(2025-04-20).jpg) | CC0 |
| Una fogata en la playa | [Gary Houston](https://commons.wikimedia.org/wiki/File:New-Years-Eve-Burnie-Bonfire-20151231-003.jpg) | CC0 |
| La ventanilla de un vuelo de 12 horas | [4300streetcar](https://commons.wikimedia.org/wiki/File:Delta_Air_Lines_Boeing_767-300ER_N194DN_economy_cabin_internior_May_2025.jpg) | CC BY 4.0 |
| El gimnasio a las 6 de la mañana | [rawpixel](https://www.rawpixel.com/image/5964869/hotel-fitness) | CC0 |
| La primera fila de un festival | [Shixart1985](https://commons.wikimedia.org/wiki/File:Live_rock_band_performance_at_outdoor_music_festival_with_vibrant_lights_and_energetic_crowd.jpg) | CC BY 2.0 |
| Un rincón escondido de la biblioteca | [Michael D Beckwith](https://commons.wikimedia.org/wiki/File:The_John_Rylands_Library_Reading_Room_Enclosure.jpg) | CC0 |
| Un viaje por carretera con las ventanas abajo | [Sergeant Matt Hecht](https://www.rawpixel.com/image/8708794/photo-image-public-domain-car) | CC0 |

---

## Licencia

[MIT](LICENSE) © Mauricio Arce Torrez. Las fotos y las tipografías conservan sus propias licencias (ver [Créditos](#créditos)).
