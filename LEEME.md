# Mi Súper — Lista de compras (PWA)

Lista de compras rápida para usar dentro del súper o la bodega. Funciona sin internet y guarda todo en el propio teléfono.

## Qué hace
- Agrega artículos escribiendo y tocando **+**. Escribe «3 manzanas» o «manzanas x3» para poner cantidad; separa con comas para agregar varios a la vez («leche, pan, huevos»).
- Toca un artículo para **tacharlo** (pasa a «En el carrito»); tócalo otra vez para regresarlo.
- Botones **– / +** para ajustar cantidad y **×** para quitar (con opción de *Deshacer*).
- **Sugerencias** con tus artículos frecuentes para volver a agregarlos de un toque.
- Barra de progreso: «5 de 12 en el carrito».
- Menú ⋮: desmarcar todo (reusar la lista), quitar lo comprado, compartir la lista (WhatsApp, etc.), mantener la pantalla encendida, vaciar lista, borrar sugerencias.
- Modo oscuro automático, botón **Instalar** en Android/Chrome e indicación para iPhone.
- Los datos se guardan en `localStorage` del dispositivo; nada sale del teléfono.

## Cómo probarla en tu computadora
Un service worker necesita servirse por `http://localhost` o `https://` (no funciona abriendo el archivo con doble clic).

```bash
cd mi-super-pwa
python3 -m http.server 8080
# abre http://localhost:8080
```

## Cómo publicarla (para instalarla en el celular)
Sube la carpeta tal cual a cualquier hosting estático con HTTPS: GitHub Pages, Netlify (arrastrar y soltar la carpeta), Vercel o Cloudflare Pages. Luego abre la URL en el celular:
- **Android (Chrome):** toca «Instalar» en la app o en el menú del navegador.
- **iPhone (Safari):** Compartir → «Agregar a inicio».

## Estructura
```
index.html              Página principal
css/styles.css          Estilos (claro/oscuro)
js/app.js               Lógica de la lista
sw.js                   Service worker (modo sin conexión)
manifest.webmanifest    Datos para instalar la app (incluye el widget)
icons/                  Íconos de la app
widgets/
  misuper-template.json   Plantilla (tarjeta adaptable) del widget
  misuper-data.json       Datos por defecto del widget
  misuper-screenshot.png  Vista previa del widget (300 × 304)
```

## Widget en el panel de widgets de Windows 11
Implementa la guía de [Microsoft Learn](https://learn.microsoft.com/es-es/microsoft-edge/progressive-web-apps/how-to/widgets). La app instalada ofrece el widget **Lista de compras**: muestra el avance («5 de 12 en el carrito»), hasta 4 artículos pendientes con su cantidad y cuántos más faltan. Sus botones abren la app: **Abrir lista** y **Agregar** (con el cursor ya en el campo de texto).

| Pieza | Dónde | Qué hace |
|---|---|---|
| `widgets[]` | `manifest.webmanifest` | Declara el widget: nombre, `tag`, plantilla, datos por defecto y captura para el selector. |
| Plantilla de tarjeta adaptable | `widgets/misuper-template.json` | Define la interfaz; los `${...}` se rellenan con los datos. El `verb` de cada botón es `abrir` o `agregar`. |
| Datos por defecto | `widgets/misuper-data.json` | Lo que se ve con la lista vacía. |
| Captura | `widgets/misuper-screenshot.png` | Vista previa de 300 × 304 px en el selector de widgets. |
| `widgetinstall`, `widgetresume`, `activate`, `message`, `widgetclick` | `sw.js` | Dibuja el widget con `self.widgets.updateByTag()` y atiende los botones. |
| `publicarWidget()` | `js/app.js` | Cada vez que la lista cambia, copia los datos del widget a la caché `misuper-widget` y avisa al service worker. |

El service worker no puede leer `localStorage`, por eso `js/app.js` publica los datos ya listos para la plantilla en una caché propia (`misuper-widget`, que `activate` no borra). El nombre de la caché y la clave deben coincidir en `js/app.js` y `sw.js`.

Para probarlo (solo **Windows 11** con **Edge**; en otros sistemas el código no hace nada):
1. Instala [WinAppSDK 1.2](https://learn.microsoft.com/es-es/windows/apps/windows-app-sdk/older-downloads#windows-app-sdk-12) y activa el **Modo de desarrollador** (Configuración → Para programadores).
2. Sirve la app (`python3 -m http.server 8080`) e instálala desde Edge en `http://localhost:8080`. Si ya la tenías instalada, desinstálala (`edge://apps`) y vuelve a instalarla para que Windows lea el widget del manifest.
3. Abre el panel de widgets con **Win + W** → **Agregar widgets** → *Lista de compras*.

El widget solo muestra la lista; para tachar artículos hay que abrir la app. No se usa `update` ni sincronización periódica: los datos son locales y el widget se actualiza en cuanto la lista cambia.

## Actualizar
Si cambias archivos, sube el número en `VERSION` dentro de `sw.js` (por ejemplo `misuper-v3`) para que los teléfonos descarguen la versión nueva.
