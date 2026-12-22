# Cálculos

Todos los cálculos de audio corren en el navegador, con los datos del catálogo. Están en `frontend/src/app/pages/dashboard/` y tienen tests en `calculos.test.ts` y `autoeq.test.ts`.

## Sensibilidad y potencia

### Conversión de sensibilidad
Los fabricantes publican la sensibilidad en dB SPL/mW o en dB SPL/V. Con la impedancia Z en ohmios:

$$S_{dB/mW} = S_{dB/V} - 10\log_{10}\left(\frac{1000}{Z}\right) \qquad S_{dB/V} = S_{dB/mW} + 10\log_{10}\left(\frac{1000}{Z}\right)$$

Ejemplo: 300 Ω y 103 dB/V → **97,77 dB/mW**.

En el backend están en `utils/catalogo.js` (`dbVaDbMw`, `dbMwaDbV`). Al editar un auricular, la unidad derivada se recalcula cuando cambia la impedancia o cuando se carga solo una de las dos.

### Potencia según la carga
`power_output_mw` guarda la potencia publicada por carga, por ejemplo `{ "32": 1000, "300": 120 }`. Para otra impedancia, `potenciaEnCarga` (`services/catalogService.ts`) interpola en **escala log-log** entre los dos puntos más cercanos.

Relaciones útiles:
- P = V² / Z: a alta impedancia manda la tensión (`max_output_vrms`).
- +3 dB de volumen = el doble de potencia; +10 dB = 10 veces la potencia.
- Un preamp de −6 dB en el EQ pide 4 veces más potencia para el mismo volumen.

## Sinergia (`sinergia.ts`)

`calcularSinergia(auricular, fuente, { splObjetivo, preampDb, amplificador })`.

### Potencia necesaria y disponible
Potencia necesaria para el volumen objetivo (85, 100, **110** por defecto, o 115 dB SPL), contando el preamp del EQ activo si se elige:

$$P_{req}\,[mW] = 10^{(SPL - preamp - S_{dB/mW})/10}$$

La potencia disponible sale de `potenciaEnCarga`. Si la fuente publica su tensión máxima, también se calcula $P = V^2/Z$ y se usa la menor.

$$\% = \frac{P_{disp}}{P_{req}} \cdot 100 \qquad \text{margen} = 10\log_{10}\frac{P_{disp}}{P_{req}}\ \text{dB}$$

| % | Nivel |
|---|---|
| < 60 | insuficiente |
| 60–89 | aceptable |
| 90–160 | ideal |
| > 160 | sobrada |

Con un margen de 25 dB o más se avisa que el volumen útil queda al principio de la perilla.

### Impedancia de salida (regla 8:1)
$$\text{relación} = \frac{Z_{auricular}}{Z_{salida}}$$

Si es menor que 8, se avisa: cambia la respuesta en frecuencia (sobre todo en IEMs multi-driver) y empeora el control de los graves.

### Ruido de fondo (hiss)
$$SPL_{ruido} \approx S_{dB/V} + 20\log_{10}(V_{ruido})$$

Inaudible por debajo de 0 dB SPL, leve entre 0 y 10, audible desde 10.

### Amplificador separado
Si la cadena tiene un amplificador entre el DAC y el auricular, el **amplificador** es la etapa analógica: potencia, tensión, impedancia de salida y ruido salen de él, y el DAC solo convierte. El resultado incluye `etapa: 'fuente' | 'amplificador'`.

### Casos sin cálculo
| Motivo | Mensaje |
|---|---|
| `dac_integrado` | El auricular trae su propio DAC y amplificador (USB o inalámbrico): suena conectado directo a la PC o al teléfono, sin fuente; no hay potencia que evaluar. Es el único caso que se calcula también sin fuente. Si se usa por cable con una fuente aparte (`porCable`), se calcula como un auricular común, con su impedancia y su sensibilidad |
| `energizador` | Auricular electrostático: necesita un energizador dedicado |
| `sin_sensibilidad` | El fabricante no publica la sensibilidad |
| `sin_potencia` | La fuente no publica su potencia |

Si la sensibilidad es dudosa, el resultado puede variar ±10–15 dB y se marca.

La pestaña Sinergia propone las 3 fuentes (o amplificadores) con mejor puntaje para ese auricular. `resumirSinergia` da la frase de la barra lateral, calculada con las mismas condiciones con las que arranca la calculadora: el volumen objetivo de Configuración y el preamp del EQ activo (`useEqActivo.ts`), que la frase aclara.

## Curvas de respuesta en frecuencia (`curvas.ts`)

- Grilla común de **240 puntos logarítmicos** entre 20 Hz y 20 kHz (≈ 1/24 de octava), normalizada a **0 dB en 1 kHz**.
- Interpolación lineal en log(f).
- Familias de rig: GRAS 45CA/45BC, IEC 711/GRAS 43AG, B&K 5128 y HMS II.3. Solo se comparan curvas de la misma familia; la app avisa si no.
- **Suavizado:** promedio móvil de 1/n de octava.
- **Ajustes del target:** shelf de graves en 105 Hz, shelf de agudos en 10 kHz e inclinación en dB/octava centrada en 1 kHz.
- **Desvío RMS:** entre 20 Hz y 10 kHz, alineando la curva con el target por su promedio.

## EQ paramétrico (`peq.ts`)

Banda: `{ band, type, frequency, gain, q_factor }`, con `type` en `Peak`, `LowShelf` o `HighShelf`.

- **Filtros:** biquads del *Audio EQ Cookbook* de R. Bristow-Johnson a 48 kHz (`coeficientesBiquad`), la misma familia que usan Equalizer APO y la mayoría de los DSP.
- `gananciaTotal()` suma las bandas en dB; `calcularPreamp()` da la ganancia negativa para que el pico no pase de 0 dB.
- Los faders de frecuencia usan escala logarítmica (`sliderAFrecuencia` / `frecuenciaASlider`).
- **Resultado previsto:** medición + EQ, renormalizada, contra el target.

### Importar
`importarTextoEq` lee `Preamp:` y `Filter N: ON PK|PEQ|LS|LSC|LSQ|HS|HSC|HSQ Fc … Hz Gain … dB Q …` (formato de Equalizer APO, AutoEQ y squig.link). Sin Q usa 0,71. Descarta y cuenta los filtros no soportados, apagados o fuera de rango; máximo 20 bandas.

### Exportar
| Destino | Formato | Cómo se carga |
|---|---|---|
| Equalizer APO / Peace | Paramétrico | `Include` en `config.txt` o pegado en Peace |
| EasyEffects (Linux) | Paramétrico | Importar preset APO en el ecualizador |
| Poweramp (Android) | Paramétrico | Abrir el `.txt` con Poweramp |
| Wavelet / GraphicEQ | GraphicEQ de 127 puntos (con el preamp incluido) | Wavelet o el GraphicEQ de Equalizer APO |

```
Preamp: -6.2 dB
Filter 1: ON PK Fc 105 Hz Gain 5.5 dB Q 0.7
Filter 2: ON LSC Fc 105 Hz Gain 3 dB Q 0.71
Filter 3: ON HSC Fc 10000 Hz Gain -2 dB Q 0.71
```

En la app de escritorio, el mismo texto se puede aplicar a todo el sistema con Equalizer APO. Ver [App de escritorio](app-de-escritorio.md).

## AutoEQ (`autoeq.ts`)

`calcularAutoEq(medicion, target, opciones)` busca las bandas que llevan la medición hacia el target, sobre la grilla de 240 puntos:

1. **Objetivo:** target − medición, alineado en su promedio y suavizado a 1/12 de octava hasta 6 kHz y a 1/3 desde 8 kHz (en agudos, las resonancias angostas dependen de la colocación).
2. **Peso:** 1 hasta 10 kHz, 0,25 por encima y 0,1 fuera del rango a corregir.
3. **Ubicación:** opcionalmente un shelf de graves (105 Hz) y uno de agudos (10 kHz); después filtros de pico donde el residuo ponderado es mayor, con el Q según el ancho de la zona.
4. **Ajuste fino:** búsqueda por coordenadas sobre frecuencia, ganancia y Q, minimizando el error cuadrático ponderado más una penalización por ganancia (los realces cuestan 3 veces más que los recortes, porque obligan a bajar el preamp).
5. **Límites:** ganancia máxima elegida, realces de hasta +6 dB por encima de 8 kHz y Q entre el mínimo y el máximo. Se redondea como en un ecualizador y se descartan los filtros que no hacen nada.

Opciones: cantidad de bandas (3 a 20), ganancia máxima, Q máximo, frecuencia máxima a corregir y uso de shelves. Tarda de 100 a 300 ms con 10 bandas.

**Probá antes de comprar** usa el mismo cálculo con la medición de otro auricular como target.

## Escuchar el EQ (`EscuchaEq.tsx`)

Archivo de audio local → `MediaElementSource` → preamp → un `IIRFilterNode` por banda (con los coeficientes de `coeficientesBiquad`, los mismos del gráfico) → salida, y en paralelo un camino sin EQ. "Con EQ / Sin EQ" alterna con fundidos de 15 ms; "Igualar volumen" aplica el preamp también al camino sin EQ. El archivo no sale de la computadora.

## Recomendador (`WizardModal.tsx`)

1. **Género musical:** sugiere una firma sonora.
2. **Firma y forma:** IEM, over-ear o indiferente.
3. **Dónde escuchás:** define el tipo de fuente (viajes y aire libre: dongles y portátiles; estudio: de escritorio).

Ordena los auriculares por cercanía a un desvío ideal por firma, evalúa los mejores con la fuente que mejor los alimenta, desempata por ruido y por potencia cercana al 130 % y muestra 2 alternativas con el porqué. Recuerda las respuestas del usuario.
