# Retoca

Web para retocar fotos desde el móvil, pensada para que la use cualquiera: cambiar la luz, la cámara, la cara, la calidad, borrar cosas y ajustar. Gratis y sin cuentas.

## Cómo funciona

- **Luz.** Se calcula dentro del móvil, sin servidor y sin límite de usos. Un modelo estima a qué distancia está cada punto de la foto; con eso se sabe hacia dónde mira cada superficie y cuánta luz le llegaría de una vela, un flash o el sol. La foto original solo se aclara, se oscurece y se tiñe: la persona nunca se redibuja.
- **Flash.** Imita el de un móvil: una luz blanca y pequeña junto a la cámara. Primero separa piel, pelo y cada tela y les quita la luz que traían (el sol de lado, los pliegues en sombra); después las ilumina de frente, igual que al fondo: cae con el cuadrado de la distancia (los metros salen del tamaño de la cara), se apaga hacia los bordes del cuerpo, brilla en la piel y alcanza lo que está cerca, como una barandilla. Toda la foto comparte el ruido, el contraste y la pérdida de detalle de un móvil de noche.
- **Cielo.** El móvil busca el cielo punto a punto (entre cables, ramas y pelo) y solo ahí pone el nuevo; lo demás recibe la luz de ese cielo.
- **Cara.** Detecta cada cara y separa la piel en capas: el poro no se toca; granitos, arrugas y tono se corrigen aparte. No cambia la forma ni borra los lunares marcados.
- **Borrar.** Entiende qué se ha señalado: si son nubes, calcula el cielo limpio; si es un objeto o una persona, lo reconoce entero aunque el trazo no lo cubra. El hueco se rellena copiando trozos de la propia foto a tamaño completo, así que conserva la nitidez y el grano.
- **Cámara, Cara, Calidad, Borrar y Ajustes.** Todo dentro del móvil; la foto no sale de él.
- Cada modelo se descarga la primera vez que hace falta; después funciona sin internet.

## Archivos

- `index.html`, `estilo.css`, `app.js`: pantalla y botones.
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
