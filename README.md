# Retoca

Web para retocar fotos desde el móvil, pensada para que la use cualquiera: cambiar la luz, la cámara, la cara, la calidad, borrar cosas y ajustar. Gratis y sin cuentas.

## Cómo funciona

- **Luz.** Una copia pequeña de la foto va a un Worker gratuito de Cloudflare, que pide a FLUX.2 klein la misma escena con otra luz. El móvil saca de ahí **solo la luz** y la aplica a la foto original a tamaño completo: la persona nunca se redibuja. Donde el fondo cambia de verdad (cielo, farolas, bombillas) se usa el fondo nuevo.
- **Cielo** (en pruebas, aún no sale en la app). El móvil busca el cielo punto a punto (entre cables, ramas y pelo) y solo ahí pone el nuevo; lo demás recibe la luz.
- **Cara.** Detecta cada cara y separa la piel en capas: el poro no se toca; granitos, arrugas y tono se corrigen aparte. No cambia la forma ni borra los lunares marcados.
- **Cámara, Cara, Calidad, Borrar y Ajustes.** Todo dentro del móvil; la foto no sale de él.
- Tras la primera visita funciona sin internet, salvo las luces.

## Archivos

- `index.html`, `estilo.css`, `app.js`: pantalla y botones.
- `luces.js`: las luces y sus ajustes, y la conversación con el servidor. `luz.js`: pasa la luz de una foto a otra.
- `camaras.js`: las cámaras (las de los 2000 pasan por un sensor pequeño y un JPEG de verdad). `acabados.js`: las cámaras profesionales de «Calidad». `cara.js`: el retoque de cara. `motor.js`: dibuja todo (WebGL2).
- `nitidez.js`: mejora de calidad (Real-ESRGAN en la gráfica del móvil).
- `ia.js`: detecta a la persona y las caras, y borra objetos.
- `servidor/worker.js`: copia del Worker de Cloudflare. No lleva las claves: hay que poner la huella SHA-256 de cada una en `CLAVES` y enlazar Workers AI con el nombre `AI`.
- `sw.js`: uso sin internet. **Al cambiar cualquier archivo, sube el número de `V`**, o los móviles seguirán viendo la versión anterior.

Las luces solo funcionan con el enlace que lleva la clave (`#c=…`). La clave no se guarda en este repositorio.

No funciona abriendo `index.html` con doble clic; hace falta servirla, por ejemplo con `npx http-server` o `python -m http.server`.

## Componentes de terceros

| Archivo | Origen | Licencia |
|---|---|---|
| `modelos/persona.onnx` | [Xenova/modnet](https://huggingface.co/Xenova/modnet) (fp16) | Apache 2.0 |
| `modelos/caras.onnx` | [YuNet](https://huggingface.co/opencv/face_detection_yunet), de OpenCV | MIT |
| `modelos/puntos.onnx` | MediaPipe Face Mesh V2, de Google, en ONNX | Apache 2.0 |
| `modelos/borrar.onnx` | [andraniksargsyan/migan](https://huggingface.co/andraniksargsyan/migan) | MIT |
| `modelos/nitidez.bin` | Pesos de realesr-general-x4v3, de [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN), pasados a fp16 | BSD 3-Clause |
| `lib/*` | [onnxruntime-web 1.31.1](https://www.npmjs.com/package/onnxruntime-web) | MIT |
| (servidor) | [FLUX.2 klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) en Cloudflare Workers AI | Apache 2.0 |

Las personas de las miniaturas de `luces/` no existen: están generadas por ordenador.
