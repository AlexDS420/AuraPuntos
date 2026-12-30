import apiPhpRaw from '../../public/php-backend/api.php?raw';
import htaccessRaw from '../../public/php-backend/.htaccess?raw';

export const PHP_API_CODE = apiPhpRaw;
export const HTACCESS_CODE = htaccessRaw;

export const HOSTING_README = `GUIA DE DESPLIEGUE EN PRODUCCION (HOSTING BASICO cPanel / PHP)
================================================================

1. Generar los archivos estaticos de la aplicacion:
   npm install
   npm run build
   Esto crea la carpeta /dist con HTML, CSS y JS optimizados (no requiere Node.js).

2. Subir a tu hosting:
   - Sube el contenido de /dist dentro de public_html/ (o public_html/puntos/).
   - Sube api.php y .htaccess junto a index.html (activa "Mostrar archivos ocultos").
   - Activa PHP 7.4 o 8.x y certificado SSL (HTTPS gratuito Let's Encrypt).

3. Configuracion inicial segura (una sola vez):
   - Abre https://tu-dominio.com/puntos/api.php?action=ping para confirmar "ok: true".
   - El sistema detectara que aun no hay PIN administrador y te pedira definir uno
     (se guarda cifrado con password_hash en /data/auth.json).
   - La carpeta /data/ queda protegida automaticamente por .htaccess (Require all denied).

4. Enlaces QR para imprimir y colocar en el local:
   - Registro de nuevos clientes: https://tu-dominio.com/?vista=registro
   - Tarjeta digital de cada cliente: https://tu-dominio.com/?card=AP-0248
   - Al escanear un codigo ?card=..., el cliente entra directo a su tarjeta sin ver el panel de caja.
`;

export function downloadTextFile(
  filename: string,
  content: string,
  mime = 'text/plain;charset=utf-8',
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
