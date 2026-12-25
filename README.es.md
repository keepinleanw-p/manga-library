<p align="center"><img src="docs/banner.png" alt="Manga Library: tus mangas, en un estante que se abre" width="100%"></p>

<p align="center"><a href="README.md">English</a> · <b>Español</b></p>

# Manga Library

Una app de Windows para leer los mangas que ya tenés en tu computadora. Cada archivo se convierte en un tomo en un estante, y se abre como un libro 3D que se lee de derecha a izquierda, como un tomo japonés.

> [!WARNING]
> **Es una beta muy temprana.** Puede tener errores y le faltan funciones. Conservá tus archivos originales: la app trabaja sobre su propia copia y nunca los modifica. Si algo falla, [contalo en un issue](../../issues).

## Qué hace

- Abre archivos **PDF, CBR y CBZ**.
- **Libro 3D** con hojas que se arrastran, o **vista plana** de una página por vez.
- Reconoce las páginas dobles y las mantiene juntas.
- Agrupa los tomos por **manga**: al agregarlos elegís cuál, o creás uno nuevo. Después podés filtrar el estante.
- Recuerda tu página, y te deja seguir leyendo o pasar al tomo siguiente.
- Favoritos y tomos leídos.
- **Español e inglés.** Se cambia al final del menú. La app arranca en español.
- Funciona sin internet. No pide cuenta, y tu biblioteca queda en tu computadora.

Manga Library no incluye ni descarga mangas.

## Instalar

1. Descargá `Manga Library Setup` desde [Releases](../../releases).
2. Abrilo, elegí tu idioma y aceptá los términos. Windows puede mostrar una advertencia porque el instalador todavía no está firmado: elegí **Más información** y después **Ejecutar de todas formas**.
3. Arrastrá tus archivos a la ventana.

Necesita Windows 10 o posterior, de 64 bits, y aceleración gráfica.

## Controles

| Acción | Cómo |
|---|---|
| Avanzar | Clic en la página izquierda, arrastrarla a la derecha, `←` o espacio |
| Retroceder | Clic en la página derecha, arrastrarla a la izquierda o `→` |
| Ir a una página | Clic en “Página 1 de 188”, escribir el número y `Enter` |
| Zoom | Rueda, `+`, `-`, `0` |
| Tapa / final | `Inicio` / `Fin` |
| Pantalla completa | `F11` |
| Volver a la biblioteca | `Esc` |

## Límites conocidos

- No abre archivos con contraseña ni RAR divididos en partes.
- La app guarda una copia de cada tomo, así que la biblioteca ocupa espacio extra. Está en `%APPDATA%\Manga Library\library`.

## Desarrollo

Hace falta [Node.js](https://nodejs.org) 24 o posterior.

```sh
npm install
npm run dev    # abrir con recarga en vivo
npm test       # correr las pruebas
npm run dist   # generar el instalador de Windows en dist/
```

Hecha con Electron, React, Three.js, PDF.js, yauzl y node-unrar-js, que incluye el código de UnRAR de Alexander Roshal.

## Licencia

[MIT](LICENSE). Cubre el código, no la imagen de perfil redonda de la portada.
