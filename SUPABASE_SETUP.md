# Guía rápida: Conectar AuraPuntos a Supabase (Cuenta Free)

AuraPuntos ya está listo para producción con **Supabase PostgreSQL**. Cuando configuras las variables de entorno `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`, el servidor usa Supabase automáticamente para guardar:

- Negocios, plan, configuración, clientes, premios, puntos y promociones por `business_id` (`aurapuntos_tenants`)
- Cuentas de dueños (`aurapuntos_owners`)
- Índice de clientes por negocio (`aurapuntos_memberships_index`)
- Solicitudes comerciales de la landing (`aurapuntos_landing_inquiries`)

## 1. Crear tu proyecto gratuito en Supabase

1. Ingresa a [supabase.com](https://supabase.com) y crea una cuenta u organización nueva si ya alcanzaste el límite de 2 proyectos activos en el plan Free.
2. Haz clic en **New Project**.
3. Elige un nombre (por ejemplo, `aurapuntos-prod`), define una contraseña fuerte y selecciona la región más cercana a tus usuarios.

## 2. Ejecutar el esquema SQL

1. En tu proyecto de Supabase, ve a **SQL Editor** → **New query**.
2. Copia y pega todo el contenido de [`supabase/schema.sql`](./supabase/schema.sql).
3. Haz clic en **Run**.
4. Aplica los archivos de [`supabase/migrations/`](./supabase/migrations/) en orden de nombre. En un proyecto existente, aplica solo las migraciones pendientes antes de desplegar el servidor.

> El esquema habilita **Row Level Security (RLS)** en todas las tablas sin políticas públicas para `anon` ni `authenticated`. Solo el servidor Node/Express (con la `service_role` key) puede acceder a los datos.

## 3. Configurar las variables de entorno

1. En Supabase:
   - **`SUPABASE_URL`**: haz clic en el botón verde **Connect** arriba (o en **Integrations** → **Data API**).
   - **`SUPABASE_SECRET_KEY`**: ve a **Settings** → **API Keys** → **Secret keys** y copia la clave `default` (`sb_secret_...`). Esta reemplaza a la antigua `service_role` key (el servidor también acepta `SUPABASE_SERVICE_ROLE_KEY` si usas una clave legacy).
2. Copia `.env.example` a `.env` (o agrégalas en tu proveedor de hosting como Railway, Render, Fly.io o VPS):

```env
NODE_ENV=production
PORT=3000
APP_URL="https://tu-dominio.com"
SUPABASE_URL="https://tu-proyecto.supabase.co"
SUPABASE_SECRET_KEY="sb_secret_..."
```

> **Importante:** nunca subas tu `.env` a Git ni expongas `SUPABASE_SECRET_KEY` en variables `VITE_*`.

## 4. Compilar e iniciar en producción

```bash
npm install
npm run build:prod
npm start
```

Al iniciar, verás en consola:

```text
[AuraPuntos] Persistencia activa: Supabase PostgreSQL
[AuraPuntos] Servidor en tiempo real escuchando en http://localhost:3000
```

## 5. URLs en producción (sin vistas de prueba)

- **Portada / Registro / Panel del negocio:** `https://tu-dominio.com/`
- **Portal del cliente (desde QR o enlace):** `https://tu-dominio.com/?business=<ID>&vista=cliente`
- **Registro rápido de cliente (cartel QR):** `https://tu-dominio.com/?business=<ID>&vista=registro`
- **Tarjeta individual de cliente:** `https://tu-dominio.com/?business=<ID>&card=<CODIGO>`
- **Panel de superadmin:** `https://tu-dominio.com/superadmin`. En Render, configura `SUPERADMIN_EMAIL` con el correo autorizado. El superadmin crea o usa su cuenta de Supabase Auth con correo y contraseña; el servidor verifica el token de Supabase y solo permite el correo configurado.

## 6. Acceso con Google

El registro y acceso con Google se gestionan mediante **Supabase Auth**. En Render configura `SUPABASE_PUBLISHABLE_KEY` con la clave `sb_publishable_...` (o `SUPABASE_ANON_KEY` si el proyecto aún usa claves heredadas). La clave secreta de servidor nunca se expone al navegador.

En Supabase, habilita **Authentication → Sign In / Providers → Google** con el OAuth Client ID y Client Secret de Google. En Google Cloud, añade como URI de redireccionamiento autorizado del cliente web la URL de callback que muestra Supabase: `https://uysubourrxqzbevpbvlo.supabase.co/auth/v1/callback`. En Supabase **Authentication → URL Configuration → Redirect URLs**, permite `https://puntos.ds8.agency/google-callback.html*` y la URL local usada durante desarrollo; AuraPuntos usa un identificador temporal de canal en esa URL.

El acceso con Google para negocios y clientes se muestra solo si el proveedor de Supabase Auth está configurado y el servidor tiene `SUPABASE_GOOGLE_AUTH_ENABLED=true`. El valor predeterminado es `false`, así que los negocios pueden registrarse e iniciar sesión por correo y contraseña sin configurar Google. Si se habilita, AuraPuntos abre Google mediante Supabase Auth con PKCE y el servidor verifica cada access token contra Supabase Auth.

## 7. Separación de clientes y comprobación de datos

Cada negocio tiene una fila versionada en `aurapuntos_tenants`. La columna `business_id` debe coincidir con `state.config.businessId`. La columna `plan` determina el plan que guarda la configuración. El panel usa las siguientes secciones de `state`.

| Datos | Secciones |
| --- | --- |
| Negocio, dueño y reglas de puntos | `config` |
| Perfiles, contacto, consentimiento y saldos | `members` |
| Compras, importes, ajustes, canjes y anulaciones | `transactions`, `redemptions`, `rewards` |
| Sucursales, cajas y equipo | `branches`, `registers`, `staffMembers` |
| Promociones, reservas, avisos e historial mensual | `promotions`, `promoReservations`, `notifications`, `monthlyHistory` |

La clave del índice de clientes es el par `(business_id, member_id)`. Un teléfono y un correo pueden repetirse en negocios diferentes. Las consultas de clientes y movimientos deben filtrar por el negocio de la sesión. El servidor guarda el estado, su versión, el índice y los eventos de reintento mediante `aurapuntos_save_tenant_checked`. Los cambios de plan quedan en `aurapuntos_plan_history`.

Después de aplicar las migraciones, ejecuta [la prueba de aislamiento](./test/sql/business-isolation.sql) completa en una misma conexión SQL con permiso para usar el rol de servicio. Utiliza dos negocios sintéticos, verifica seis cambios de plan y revierte la transacción. Las pruebas de [flujos de producción](./test/production-flows.test.mjs) también comprueban la relectura tras reiniciar Node con PostgreSQL local.

## 8. Sesiones durante reinicios y despliegues

Aplica la migración `20270101000200_durable_sessions.sql` antes de publicar el servidor. Las sesiones nuevas se registran en `aurapuntos_sessions` con la huella SHA-256 del identificador aleatorio, el perfil, el negocio cuando corresponde, el titular y el vencimiento. Solo el servidor con el rol de servicio puede usar las funciones de sesión. La cookie HttpOnly de sesión permite restaurar el acceso en el mismo navegador después de reiniciar Node.

La vigencia máxima desde el inicio de sesión es de 12 horas para clientes y dueños, y 2 horas para superadmin. El navegador puede eliminar la cookie al cerrar. El cierre de sesión elimina el registro y cada alta purga los vencidos. Las sesiones previas a esta migración solo existían en la memoria del proceso anterior y requieren iniciar sesión una vez.
