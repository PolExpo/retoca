# Retoca

Web para retocar fotos desde el móvil, pensada para que la use cualquiera: cambiar la luz, la cámara, la cara, la calidad, borrar cosas y ajustar. Gratis y sin cuentas.

## Cómo funciona

- **Luz.** Hay dos caminos y la app elige sola:
  1. **Con inteligencia artificial** (si el enlace lleva una clave y la persona ha dado permiso). Una copia reducida de la foto (de 1120 puntos como mucho) va a un Worker de Cloudflare con FLUX.2 klein, que imagina la misma foto con otra luz. De ahí solo se toma la luz: `fundir.js` la une, por capas de más gruesa a más fina, con el detalle de la foto original. En las personas (cara, pelo, ropa y manos), el dibujo es siempre el de la foto; de la imagen generada solo se usa la luz. Después se examina el resultado: cada cara se compara con la original, y también el cuerpo, las zonas quemadas y las caras a oscuras. Si no pasa el examen, se pide otro; si ninguno vale, la luz la calcula el móvil.
  2. **Dentro del móvil**, sin servidor y sin límite. Un modelo estima a qué distancia está cada punto y con eso se calcula cuánta luz le llega. Se usa si no hay clave, permiso, internet o cupo gratuito. Nunca se bloquea.
- **Cielo.** Sin inteligencia artificial, el móvil busca el cielo punto a punto (entre cables, ramas y pelo) y solo ahí pone el nuevo; lo demás recibe la luz de ese cielo.
- **Cara.** Detecta cada cara y separa la piel en capas: el poro no se toca; granitos, arrugas y tono se corrigen aparte. No cambia la forma ni borra los lunares marcados.
- **Borrar.** Entiende qué se ha señalado: si son nubes, calcula el cielo limpio; si es un objeto o una persona, lo reconoce entero aunque el trazo no lo cubra. Con inteligencia artificial, se imagina lo que hay detrás y se ajusta a la foto (posición, tono, nitidez y grano). Sin ella, el hueco se rellena copiando trozos de la propia foto. Al terminar, la app mira el resultado: si ve un objeto donde no debería haber nada, lo repite.
- **Cámara, Cara, Calidad y Ajustes.** Todo dentro del móvil; la foto no sale de él.
- Cada modelo se descarga la primera vez que hace falta; después funciona sin internet.

## Archivos

- `index.html`, `estilo.css`, `app.js`: pantalla y botones.
- `nube.js`: pide la imagen al Worker. `fundir.js`: une su luz con el detalle de la foto.
- `luces.js`: las luces y sus ajustes. `local.js`: calcula cómo cae cada luz sobre la foto. `luz.js`: busca el cielo. `cielos/`: los cielos nuevos.
- `camaras.js`: las cámaras (las de los 2000 pasan por un sensor pequeño y un JPEG de verdad). `acabados.js`: las cámaras profesionales de «Calidad». `cara.js`: el retoque de cara. `motor.js`: dibuja todo (WebGL2).
- `nitidez.js`: mejora de calidad (Real-ESRGAN en la gráfica del móvil).
- `ia.js`: detecta a la persona, las caras y la distancia, y reconoce objetos. `borrar.js`: decide qué borrar y rellena el hueco.
- `sw.js`: uso sin internet. **Al cambiar cualquier archivo, sube el número de `V`**, o los móviles seguirán viendo la versión anterior.

No funciona abriendo `index.html` con doble clic; hace falta servirla, por ejemplo con `npx http-server` o `python -m http.server`.

## Componentes de terceros

| Archivo | Origen | Licencia |
|---|---|---|
| `modelos/persona.onnx` | [Xenova/modnet](https://huggingface.co/Xenova/modnet) (fp16) | Apache 2.0 |
| `modelos/caras.onnx` | [YuNet](https://huggingface.co/opencv/face_detection_yunet), de OpenCV | MIT |
| `modelos/puntos.onnx` | MediaPipe Face Mesh V2, de Google, en ONNX | Apache 2.0 |
| `modelos/profundidad.onnx` | [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small), cuantizado | Apache 2.0 |
| `modelos/objeto.bin`, `modelos/elegir.bin` | [EdgeTAM](https://huggingface.co/onnx-community/EdgeTAM-ONNX), de Meta (fp16; grafo y pesos unidos en un archivo) | Apache 2.0 |
| `modelos/borrar.onnx` | [andraniksargsyan/migan](https://huggingface.co/andraniksargsyan/migan) | MIT |
| `modelos/nitidez.bin` | Pesos de realesr-general-x4v3, de [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN), pasados a fp16 | BSD 3-Clause |
| `lib/*` | [onnxruntime-web 1.31.1](https://www.npmjs.com/package/onnxruntime-web) | MIT |

Las personas de las miniaturas de `luces/` no existen: están generadas por ordenador. Los cielos de `cielos/` se generaron con [FLUX.2 klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) (Apache 2.0) y después se les cambió el color.
