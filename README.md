# Aplicativo Deportista del Año 2026

Abre el sitio en Chrome e ingresa la clave de control de Ably. La opción de recordar conserva la sesión en ese navegador hasta por 24 horas.

## En el controlador

- **Rol.** Escribe el nombre y cargo, pulsa **Agregar** y activa el suiche de la fila para mostrarlo. El título sale a los 10 segundos y el suiche vuelve a apagarse.
- **Banners.** Escribe el texto, elige una o dos líneas, pulsa **Agregar** y activa el suiche. El banner se sostiene hasta sacarlo manualmente o activar otro título.
- **Mosca.** El suiche activa y desactiva el ciclo de logos y destellos del evento.
- **Marco.** El contador empieza en 30:00. Edita los minutos antes de activarlo o pulsa **Reiniciar conteo** para aplicar una nueva duración. El tiempo restante se ve en la pestaña Marco del controlador durante toda la cuenta. El contador del overlay entra desde la derecha y se mantiene visible durante el ciclo del marco. Al reiniciar, se retira y vuelve a entrar cinco segundos después con la nueva duración. Al apagar el marco, primero sale el contador.
- **Ticker.** Conserva el diseño de Elecciones con el nombre del evento y actualiza su posición hasta 30 veces por segundo.
- **Fondo de prueba.** Activa la foto en la vista previa y en los nuevos enlaces de overlay. Apágalo antes de copiar la URL que llevará la señal transparente a vMix.

Los títulos usan texto vivo y cargan LFT Etica Condensed y Compressed desde Adobe Fonts. JavaScript aplica los tiempos, posiciones, escalas y opacidades de las composiciones originales. Los logos, los reflejos laterales y los artes fijos se cargan como imágenes con transparencia.

## Publicar y abrir en vMix

1. Sube el contenido de esta carpeta a la raíz del repositorio, con `index.html`, `control.html`, `overlay.html`, `assets/` y `fonts/` al mismo nivel.
2. En **Settings → Pages**, selecciona **Deploy from a branch** y elige `main` y `/(root)`.
3. Abre la dirección HTTPS que muestra GitHub Pages. La página principal abre el controlador.

El controlador y el overlay usan Ably para transmitir los cambios.

Inicia sesión en el controlador con tu API Key de Ably. Desde ahí puedes usar **Abrir overlay** o **Copiar URL para vMix**. Pega la URL completa, incluido el fragmento que empieza por `#`, en una entrada **Web Browser** de 1920 × 1080.

Guarda la URL en el equipo de vMix y trátala como una credencial privada. Contiene la clave de Ably que usaste al iniciar sesión y sigue funcionando mientras esa clave esté activa. Las 24 horas de **Recordar en este equipo** solo se aplican al controlador. Cerrar sesión en el controlador no interrumpe vMix.
