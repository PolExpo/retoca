# Retoca

Web para retocar fotos desde el móvil: noche con flash, luces, cielo, colores y borrar objetos. Funciona en el propio dispositivo: no hay servidor, ni cuentas, ni coste por foto, y las fotos no se envían a ningún sitio. Tras la primera visita funciona sin internet.

- `index.html`, `estilo.css`, `app.js`: pantalla y botones. Los estilos están en la lista `ESTILOS` de `app.js`.
- `motor.js`: dibuja los efectos (WebGL2).
- `ia.js`: detecta a la persona, calcula distancias y borra objetos.
- `sw.js`: guarda la web para usarla sin internet. **Al cambiar cualquier archivo, sube el número de `V`**, o los móviles seguirán viendo la versión anterior.

No funciona abriendo `index.html` con doble clic; hace falta servirla, por ejemplo con `npx http-server` o `python -m http.server`.

## Componentes de terceros

| Archivo | Origen | Licencia |
|---|---|---|
| `modelos/persona.onnx` | [Xenova/modnet](https://huggingface.co/Xenova/modnet) (fp16) | Apache 2.0 |
| `modelos/profundidad.onnx` | [onnx-community/depth-anything-v2-small](https://huggingface.co/onnx-community/depth-anything-v2-small) | Apache 2.0 |
| `modelos/borrar.onnx` | [andraniksargsyan/migan](https://huggingface.co/andraniksargsyan/migan) | MIT |
| `lib/*` | [onnxruntime-web 1.31.1](https://www.npmjs.com/package/onnxruntime-web) | MIT |
