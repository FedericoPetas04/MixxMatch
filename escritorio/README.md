# MixxMatch: app de escritorio

App de Electron con el mismo frontend que la web, más lo que necesita acceso al sistema: aplicar el EQ a todo el audio de Windows con [Equalizer APO](https://sourceforge.net/projects/equalizerapo/), EQ automático al cambiar de auricular o DAC, control de las salidas de audio, ícono en la bandeja, atajos globales, archivos `.mixxeq` y enlaces `mixxmatch://`.

```bash
npm install
npm start            # arma el frontend y abre la app (necesita npm install en ../frontend)
npm test             # no necesita Electron ni Windows
npm run dist:win     # instalador y zip para Windows, en dist/
```

- El catálogo y la cuenta usan la API de `backend/`. Sin ella, el EQ del sistema y los perfiles guardados en la PC siguen funcionando.
- `npm run dist:win` compila antes el ayudante de audio (`nativo/MixxMatchAudio.cs`) con el compilador de C# que trae Windows, así que se corre en Windows o en WSL.
- El instalador no tiene firma de Windows: SmartScreen puede avisar la primera vez que se abre.
- En Linux la app abre y se puede desarrollar, pero el EQ de todo el sistema es solo para Windows.

Más detalle: [app de escritorio](../docs/app-de-escritorio.md) y [tests](../docs/tests.md).
