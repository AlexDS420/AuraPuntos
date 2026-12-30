# Desplegar AuraPuntos con HostGator (subdominio) + Render (gratis) + Supabase

Como el plan básico de HostGator solo ejecuta PHP estático (sin servidor Node.js ni WebSockets permanentes), la forma más estable y gratuita es:
- **Backend + Frontend + WebSockets en tiempo real:** [Render](https://render.com) (plan Free)
- **Base de datos:** tu proyecto **Supabase Free** (`uysubourrxqzbevpbvlo.supabase.co`)
- **Dominio/Subdominio:** apuntado desde tu **Zone Editor** de HostGator con un registro **CNAME** (con SSL automático gratis)

---

## Paso 1: Subir el proyecto a GitHub
1. Crea un repositorio privado en GitHub llamado `aurapuntos`.
2. Sube el proyecto (**`.gitignore` ya bloquea tu `.env` real**, así que tus claves nunca se subirán a GitHub).

```bash
git init
git add .
git commit -m "AuraPuntos produccion"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/aurapuntos.git
git push -u origin main
```

---

## Paso 2: Crear el servicio gratis en Render
1. Entra a [render.com](https://render.com) y crea una cuenta gratis (puedes ingresar con GitHub).
2. Haz clic en **New +** → **Web Service** y selecciona tu repositorio `aurapuntos`.
3. Render detectará automáticamente [render.yaml](./render.yaml) (o pon estos valores manualmente):
   - **Runtime:** `Node`
   - **Build Command:** `npm install --legacy-peer-deps && npm run build:prod`
   - **Start Command:** `npm start`
   - **Plan:** `Free`
4. En **Environment Variables**, agrega:
   - `NODE_ENV` = `production`
   - `APP_URL` = `https://puntos.tudominio.com` *(cámbialo por tu subdominio real)*
   - `SUPABASE_URL` = `https://uysubourrxqzbevpbvlo.supabase.co`
   - `SUPABASE_SECRET_KEY` = `sb_secret_...` *(tu clave secreta de Supabase)*
5. Haz clic en **Create Web Service**.

Al terminar el despliegue, Render te dará una URL temporal como `https://aurapuntos-xxxx.onrender.com` y en **Logs** verás:
```text
[AuraPuntos] Persistencia activa: Supabase PostgreSQL
[AuraPuntos] Servidor en tiempo real escuchando en http://localhost:...
```

---

## Paso 3: Conectar tu subdominio desde HostGator
1. En Render, abre tu servicio → **Settings** → **Custom Domains** → **Add Custom Domain**.
2. Escribe tu subdominio, por ejemplo: `puntos.tudominio.com`.
3. Render te mostrará un registro **CNAME** apuntando a `aurapuntos-xxxx.onrender.com`.
4. Ve a tu panel de **HostGator** → **Domains** → **Zone Editor** (o **Editor de zona DNS**):
   - Si ya creaste un registro `A` para ese subdominio, elimínalo o edítalo.
   - Agrega un registro **CNAME**:
     - **Name / Nombre:** `puntos` *(o `puntos.tudominio.com.` según te lo pida cPanel)*
     - **TTL:** `14400` (o automático)
     - **Record / Destino:** `aurapuntos-xxxx.onrender.com`
5. Espera 5–15 minutos a que propague el DNS y haz clic en **Verify** en Render. Render activará el certificado **HTTPS/SSL gratis** automáticamente.

> **Nota sobre el plan Free de Render:** si pasan 15 minutos sin tráfico, el servicio entra en reposo y tarda ~20–30 segundos en despertar en la primera visita. Tus datos nunca se pierden porque viven en Supabase.
