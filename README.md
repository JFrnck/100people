# Ronda Familiar

El presentador controla cinco respuestas privadas, los marcadores y las X desde Safari. La laptop abre el tablero público y envía imagen y sonido por HDMI al televisor. La familia responde en voz alta.

## Ensayo local

Requisitos: Node 22.18 o superior, Java 21 o superior y Google Chrome para las pruebas de navegador. Instala las dependencias con `npm ci`. Sin variables de proyecto, usa dos terminales dentro de esta carpeta.

1. Ejecuta `npm run emulators` y espera a que Auth (9099) y Realtime Database (9011) estén listos.
2. En la segunda terminal ejecuta `npm run seed` y después `npm run dev`.
3. Abre [el mando](http://127.0.0.1:5173/control/familia) y [el tablero](http://127.0.0.1:5173/tv/familia) en ventanas distintas de la laptop. Los enlaces de desarrollo apuntan a la propia máquina. Para jugar con el iPhone por otra red usa el despliegue HTTPS.

El script crea cuentas ficticias locales `mando@ronda.test` e `invitado@ronda.test` con contraseña `ronda-local`. Solo el mando recibe permiso. La sesión de demostración se inicia automáticamente en desarrollo. La carga agrega diez ejemplos con puntos ficticios y prepara una ronda si falta en el emulador. Reiniciar los emuladores sin exportar borra la demostración. Para otra sala ejecuta `npm run seed -- mi-sala`.

## Publicación en Vercel con DNS en Cloudflare

1. Configura Firebase Authentication y Realtime Database según los pasos 1 y 2 de la sección siguiente. Publica las reglas con `npx firebase deploy --only database --project TU_PROYECTO`. Autoriza a cada presentador en roles/SALA/UID.
2. Configura en Vercel las cinco variables de .env.example para Production. El proyecto usa Vite y vercel.json dirige los enlaces de mando y tablero a index.html. Publica con `npx vercel --prod` desde esta carpeta una vez vinculada al proyecto correcto.
3. En Domains del proyecto añade el subdominio elegido. En Cloudflare crea el CNAME del subdominio con el destino exacto indicado por Vercel. Usa DNS only para la verificación. Añade el TXT de verificación si Vercel lo solicita.
4. Comprueba el certificado HTTPS y abre /control/SALA y /tv/SALA desde redes distintas. El enlace público se genera con el dominio desde el que se abre el mando.

## Publicación alternativa en Firebase

1. Crea un proyecto Firebase y una aplicación web. Habilita Authentication con correo y contraseña, Realtime Database y Hosting. Crea en Authentication una cuenta por presentador. Copia sus UID.
2. Copia `.env.example` a `.env.local`. Completa los cinco valores de la configuración web, con la URL exacta de la base de datos incluyendo su región. Las variables VITE se incluyen en la compilación. Mantén las credenciales de acceso fuera del proyecto.
3. Ejecuta `npx firebase login`, `npm run build` y `npx firebase deploy --only database,hosting --project TU_PROYECTO` en el proyecto dedicado a esta aplicación. El despliegue publica las reglas y la carpeta dist.
4. En la raíz, **Entrar al mando** abre `/control/familia` y **Abrir tablero TV** abre `/tv/familia`. En Realtime Database crea `roles/familia/UID` con el booleano true para cada presentador autorizado. Para retirar acceso elimina ese permiso. En `/control` pulsa **Unirse a familia**. También se puede entrar directamente en `/control/familia` con la cuenta de cada presentador.
5. Abre el enlace del mando en el iPhone, entra con la cuenta autorizada y crea o elige una pregunta. En **Pantalla TV** copia el enlace /tv/SALA. Solo comparte este último con la laptop. Cualquier persona que lo reciba podrá ver el tablero y conservar las respuestas ya reveladas.

### Importar ejemplos

En producción usa una terminal privada con BANK_URL (URL raíz HTTPS de Realtime Database) e ID_TOKEN (token Firebase Auth temporal de un presentador autorizado en esa sala). Ejecuta `npm run seed -- SALA` y después `unset ID_TOKEN BANK_URL`. El script importa solo las claves de ejemplo ausentes. Los ejemplos están fuera de dist. El mando permite crear un banco manualmente.

## Preparar la laptop

1. Conecta la laptop por HDMI. Selecciona la entrada HDMI correspondiente en el televisor. Duplica la pantalla o mueve la ventana pública al escritorio extendido del televisor.
2. Selecciona la salida HDMI del televisor en el sistema de la laptop. Abre /tv/SALA en el navegador de la laptop. Pulsa **Probar volumen** y después **Entrar con sonido**. Al entrar se reproduce la presentación de 10 segundos de `public/intro.mp4` en pantalla completa. Puedes pulsar **Saltar presentación** para ir directamente al marcador. Si recargas la pestaña, un clic o una tecla puede reactivar el audio. El modo en silencio se conserva en esa pestaña.
3. Desde el iPhone usa Ajustes para regular los efectos del juego. El navegador de la laptop sintetiza la campanilla y el zumbido. Si el televisor recorta los bordes, usa el ajuste de imagen completa y una salida 16:9.

### Panel de sonidos

Abre **Sonidos** en el mando o entra en `/family/sounds` para la sala familia. Las demás salas usan `/control/SALA/sounds`. **Probar aquí** reproduce el efecto en el teléfono. **Enviar a TV** requiere entrar con sonido en el tablero. Cada efecto sustituye al anterior y cualquier presentador de la sala puede detenerlo.

Publica las reglas actualizadas de `database.rules.json` en Realtime Database antes de enviar efectos a la TV. La ruta `sonidos/SALA` solo conserva el último efecto y su hora. La TV y el panel usan la misma sala y el volumen del juego. Los 18 efectos en `public/sonidos` se generaron con Sound para este proyecto y se recortaron y nivelaron con FFmpeg.


## Actualizar un proyecto existente

En Realtime Database → Reglas pega y publica el contenido completo de `database.rules.json`. Estas reglas permiten dos contadores de errores (de 0 a 2), nombres y la hora de fin del cronómetro. No es necesario importar datos ni cambiar los roles. Recarga mando y TV. Las partidas anteriores conservan preguntas y marcadores. Las X compartidas antiguas empiezan en cero al guardar el primer cambio porque carecían de equipo asignado.

## Partida

Toca Revelar u Ocultar en cualquier orden. Después de revelar una respuesta, toca el nombre o marcador del equipo para sumar sus puntos una vez. Deshacer permite corregir el equipo. Usa + o − y Aplicar para ajustar el total manualmente. Deshacer compensa el último ajuste vigente. En Ajustes → Nombres de equipos puedes editar los nombres sin cambiar los puntos. Cada equipo admite dos errores por ronda. Usa **Añadir X** en su tarjeta y pulsa su última X roja para retirarla. En TV se mantienen visibles las X de ambos equipos. Pulsa **Iniciar 15 s** para la cuenta regresiva sincronizada. Terminar el tiempo no añade errores ni detiene la ronda. Siguiente ofrece la siguiente pregunta del banco. Reiniciar ronda mantiene los marcadores. Nueva partida pone los dos a cero. Ambas conservan el banco. Las ediciones se reflejan al iniciar una nueva copia de la pregunta.

Los mandos autorizados usan transacciones sobre partidas/SALA. Cada ronda tiene un identificador y cada cambio efectivo una revisión. El historial conserva los últimos 50 identificadores de operación. El tablero lee solo partidas/SALA/publico. La copia de trabajo y el banco requieren permiso de sala. Si se pierde la conexión, espera a recuperar el estado confirmado antes de repetir una acción. Cerrar Safari puede perder una operación pendiente.

## Verificación

- `npm test` ejecuta las pruebas del reductor y las 120 permutaciones.
- `npm run integration` requiere los emuladores y el servidor de desarrollo local activos sin configuración de producción. Usa Chrome, dos mandos y una pantalla aislada. Genera una sala de prueba. Mide desde el clic simulado hasta que aparece la fila en el DOM de la pantalla.
- `npm run build` comprueba TypeScript y compila para Hosting. Configura Firebase antes de utilizar el resultado en producción.
- Ensayo físico pendiente: conectar la laptop por Wi-Fi y HDMI al televisor y usar Safari en un iPhone con datos móviles. Probar el sonido con un acierto y una X, bloquear y desbloquear el teléfono, recargar ambos enlaces y medir 20 revelaciones. Objetivo de al menos 19 por debajo de 500 ms. Las mediciones en emuladores excluyen la latencia de internet y la del TV.
