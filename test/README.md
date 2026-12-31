# Pruebas de AuraPuntos

Pruebas unitarias y de regresión:

```sh
npm exec -- tsx --test src/utils/*.test.ts test/*.test.ts
```

Prueba del servidor de producción con PostgreSQL local en memoria:

```sh
npm install --no-save --package-lock=false @electric-sql/pglite
npm run build:server
node --test test/production-flows.test.mjs
```

Si PGlite ya está instalado en otro directorio, configura `PGLITE_MODULE` con la URL `file:` de `dist/index.js` del paquete. La prueba aplica el esquema y las migraciones reales de `supabase/` y levanta un adaptador HTTP local para las operaciones que usa el servidor. Incluye respuestas simuladas de Supabase Auth. La apertura de la ventana de Google, el consentimiento y el callback del navegador requieren una prueba por separado con un proyecto autorizado.
