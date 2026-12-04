# Puntuem

Marcador en català per a Skyjo, Toma 6 i Skull King. Els perfils, les partides i el rànquing es comparteixen a través d'una API Express amb PostgreSQL. L'aplicació permet editar els perfils i el marcador sense iniciar sessió.

## Desenvolupament

Cal Node.js 24 i una base de dades PostgreSQL. Instal·la les dependències del frontend i del backend amb `npm ci` i `npm --prefix backend ci`. Copia `backend/.env.example` a `backend/.env.local`, posa-hi el `DATABASE_URL` del teu entorn de desenvolupament i executa `npm --prefix backend run db:setup`. L'ordre crea l'esquema i carrega el catàleg i els set perfils inicials, amb els mateixos identificadors de sempre. Es pot tornar a executar i conserva les edicions dels perfils i les partides.

Executa `npm --prefix backend run dev` i `npm run dev` en dos terminals. Vite redirigeix les crides a `/api` al port 3001. Per comprovar el projecte, executa `npm run build`, `npm run lint` i `npm --prefix backend run check`.

## Desplegament

El projecte `puntuem-api` de Vercel es desplega des de `backend/`. Neon injecta `DATABASE_URL` a l'entorn de producció. En inicialitzar una base de dades nova, executa `db:setup` amb aquell `DATABASE_URL` abans d'obrir-la al frontend. El frontend existent de Vercel es desplega des de l'arrel. El seu `vercel.json` redirigeix `/api` al projecte de l'API.

Si publiques el frontend en un altre proveïdor, configura `VITE_API_URL` amb l'origen de l'API i incorpora l'origen del frontend a `FRONTEND_ORIGINS` al backend.

## Partides del navegador

A la pantalla de jocs, **Importa les partides d’aquest navegador** apareix quan detecta dades de la versió anterior. Fes-ho des de cada dispositiu o perfil de navegador amb partides desades. L'operació conserva els originals i els identificadors i pot repetir-se sense duplicar partides.

Les victòries i les partides acabades per jugador i joc es poden consultar des de `GET /api/statistics`; es basen en el resultat desat de cada partida.
