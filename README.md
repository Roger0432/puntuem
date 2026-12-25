# Puntuem

Marcador en català per a Skyjo, Toma 6, Skull King, Love Letter, 7 Wonders, Bang! i La Cuenta. Els perfils, les partides i el rànquing es comparteixen a través d'una API Express amb PostgreSQL. L'aplicació permet editar els perfils i el marcador sense iniciar sessió.

La Ludoteca registra els jocs físics de la colla i qui en té una còpia. És una llista editable, independent del catàleg de jocs amb marcador.

En afegir o reanomenar un joc, l’API busca la portada pel títol i desa la imatge a PostgreSQL. Per als títols sense enllaç conegut, consulta Juegos de la Mesa Redonda i Board Game Bliss. Només s’envia el nom del joc. Si no troba la portada, el joc es desa igualment i la cerca es torna a intentar quan es visualitza. Les portades dels jocs antics també es desen en visualitzar-les per primer cop.

Abans de desplegar aquesta versió de l’API, executa `npm --prefix backend run db:setup` a l’entorn de destinació per afegir les columnes `cover_image` i `cover_type` a `library_games`.

## Desenvolupament

Amb Node.js 24, executa `npm run setup` a l'arrel per instal·lar les dependències dels dos projectes. `npm run dev` engega l'API i el frontend. El terminal mostra l'adreça de Vite. Si tens una instància anterior en marxa, tanca-la abans.

Per defecte, l'API crea i inicialitza una base PostgreSQL local amb PGlite a `backend/.data/`. Les dades de prova es mantenen entre reinicis. Per fer servir un PostgreSQL propi, configura `DATABASE_URL` a `backend/.env.local` i executa `npm --prefix backend run db:setup`.

Per comprovar el projecte, executa `npm run build`, `npm run lint` i `npm test` a l'arrel. Les proves de l'API utilitzen una base de dades temporal en memòria.

## Jugadors i partides

Per començar una partida, tria un joc i prem **Nova partida**. Pots cercar jugadors sense perdre els que ja has marcat. A Skull King, cada ronda comença amb les apostes. Prem **Passa a puntuacions** per ajustar els encerts i els bonus. Els encerts comencen a **Sí**.

Des de les opcions de la partida o el resultat final, **Mou a la paperera** retira la partida del marcador i del rànquing. La **Paperera de partides** del menú permet recuperar-la amb totes les rondes. Les partides es conserven fins que es recuperen.

L'opció **Elimina el jugador** de l'edició del perfil retira el jugador de les noves partides, del rànquing i de la ludoteca. S'elimina la foto pujada. Les partides existents conserven el nom i les puntuacions. Des de la paperera es poden recuperar partides o eliminar-les definitivament després de confirmar-ho.

## Desplegament

Els dos projectes de Vercel es connecten al mateix repositori GitHub. `puntuem` es desplega des de `frontend/` i inclou els fitxers compartits de `backend/domain/`. `puntuem-api` es desplega des de `backend/` i rep `DATABASE_URL` de Neon a producció. El `vercel.json` del frontend redirigeix `/api` al projecte de l'API.

Quan actualitzis l'esquema, executa `npm --prefix backend run db:setup` amb la connexió de l'entorn de destinació abans del desplegament. Les fotos que es pugen des de Jugadors es desen a PostgreSQL com a JPEG i es carreguen a través de l'API.

Si publiques el frontend en un altre proveïdor, configura `VITE_API_URL` amb l'origen de l'API i incorpora l'origen del frontend a `FRONTEND_ORIGINS` al backend.

## Estadístiques

Les victòries i les partides acabades per jugador i joc es poden consultar des de `GET /api/statistics`; es basen en el resultat desat de cada partida.
