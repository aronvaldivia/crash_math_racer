# Nuevos Poderes Globales: Meteoro y Trueno

Se incorporan dos poderes estratégicos de alcance global en todo el circuito —**Meteoro** y **Trueno**— que se obtienen en los paquetes aleatorios de 3 poderes al resolver ejercicios matemáticos y se lanzan eligiendo cualquier punto de la pista mediante el minimapa ampliado sin detener la carrera.

---

## Revisión del Usuario y Decisiones Confirmadas

> [!IMPORTANT]
> Se aplicarán exactamente las tres preferencias confirmadas durante la fase de aclaración:
> - **Apuntado en el minimapa**: Al pulsar `Q`, `E` o `R` sobre una ranura con `Meteoro` o `Trueno` (o hacer clic en esa ranura del HUD), el minimapa se amplía en modo de apuntado para hacer clic directo en la zona objetivo del circuito; pulsar `Esc` o repetir la tecla cancela el apuntado sin gastar el poder.
> - **Regla de repetición en recompensas (3 poderes)**: `Meteoro` y `Trueno` pueden aparecer hasta **2 veces como máximo** en la mochila al igual que Escudo, Reparar, Torpedo, Fuego y Salto; únicamente `Nitro` mantiene el límite de 1.
> - **Solo afectan a rivales y zona segura**: Los ataques de `Meteoro` y `Trueno` lanzados por el jugador **nunca dañan ni ralentizan al propio auto** y muestran un indicador de **zona segura** (verde/turquesa); en contraste, los ataques globales lanzados por los rivales sí afectan al jugador y muestran alertas de peligro (rojo/ámbar).

---

## 1. Visión General y Concepto Central

- **Qué aporta**: Amplía el combate táctico más allá del choque directo o el disparo frontal. Ahora puedes castigar al líder desde cualquier lugar de la pista, interceptar grupos de autos en una curva o frenar una remontada rival mientras sigues conduciendo.
- **Público y contexto**: Jugadores que ya dominan la conducción rápida con `WASD`/flechas y la resolución matemática en el panel derecho, sumando lectura del radar y anticipación espacial.
- **Valor principal**: Convierte el minimapa de radar pasivo en una herramienta táctica activa con ventanas claras de reacción (`2.0 s` para Meteoro y `1.5 s` para Trueno) para que tanto tú como los rivales puedan ver la amenaza en el asfalto y esquivarla.

---

## 2. Experiencia de Usuario y Diseño Visual

### Flujos Principales de Uso

1. **Obtención del poder**: Al recoger una caja en pista y responder correctamente la tarjeta matemática, la recompensa aleatoria de 3 poderes incluye `Meteoro` y `Trueno` (respetando el tope de 2 unidades por tipo).
2. **Activación del modo de apuntado (`Q` / `E` / `R`)**:
   - Si el jugador activa una ranura que contiene `Meteoro` o `Trueno` durante la carrera activa (tras el semáforo de salida), el juego entra en estado de apuntado sin pausar los autos.
   - La ranura seleccionada se ilumina con un marco activo, la tecla `ESC` se muestra como atajo rápido para cancelar y el minimapa se expande suavemente en su esquina inferior izquierda con una retícula interactiva (`crosshair`) y una etiqueta clara de destino (`Clic en la pista para lanzar Meteoro / Trueno`).
3. **Selección en el minimapa ampliado**:
   - Al hacer clic sobre el lienzo del minimapa ampliado, la coordenada del puntero se proyecta sobre la pista en coordenadas 3D del mundo, se consume la ranura correspondiente y el minimapa vuelve automáticamente a su tamaño compacto normal.
   - Si el jugador hace clic fuera del recorrido, se ajusta de forma inteligente al punto más cercano del corredor del circuito para evitar desperdiciar lanzamientos en los acantilados u océano.
4. **Telegrafiado e impacto en pista 3D y minimapa**:
   - **Meteoro (`2.0 s` de demora)**: Aparece al instante una marca circular amplia en el asfalto con borde animado que se cierra hacia el centro durante 2 segundos mientras un meteoro rocoso incandescente desciende desde lo alto del cielo dejando estela de brasas. Al impactar, genera onda expansiva, temblor de cámara cercano y **daño proporcional a la cercanía al epicentro** (impacto directo máximo en el centro y daño decreciente hacia el borde del radio).
   - **Trueno (`1.5 s` de demora)**: Aparece un sello eléctrico en la calzada durante 1.5 segundos con chispas ascendentes y anillo pulsante de cuenta regresiva. Al cumplirse el tiempo, cae un rayo vertical brillante sobre la marca y aplica **-30 % de velocidad durante 1.0 segundo** a los objetivos afectados dentro del área.

### Identidad Visual, Colores y Señalización Semántica

- **Codificación de amenaza vs. zona segura (sin depender solo del color)**:
  - **Tus ataques (Zona Segura)**: Anillos en tono verde/turquesa (`#10B981` / `#2DD4BF`) con etiqueta/ícono de seguridad en el minimapa (`SEGURA`) para confirmar visualmente que puedes atravesarlos sin peligro.
  - **Ataques rivales (Peligro)**: Anillos en rojo/ámbar intenso (`#EF4444` / `#F59E0B`) tanto sobre el asfalto 3D como pulsando en el minimapa para advertir que debes esquivar o usar `Salto (Blink)` / `Escudo`.
- **Integración con el HUD existente**:
  - Se mantiene la tipografía angular de carreras (`Chakra Petch` / `Orbitron` tabular) y superficies oscuras translúcidas de alto contraste sin añadir píldoras decorativas innecesarias ni bloquear la visión central de la carretera.
  - El banner de ralentización se adapta para reflejar correctamente impactos eléctricos de `Trueno` y `Torpedo` (`-30% VEL`).

---

## 3. Decisiones Clave de Producto y Compromisos

- **Apuntado en tiempo real sobre minimapa ampliado vs. pausa táctica**:
  - *Enfoque elegido*: Mantener la simulación en marcha mientras el minimapa se amplía en la esquina inferior izquierda al pulsar `Q`/`E`/`R`.
  - *Por qué*: Mantiene el mismo ritmo dinámico que el panel matemático lateral —el jugador sigue sintiendo la adrenalina de la carrera y puede abortar con `Esc` o clic de cancelación en cualquier instante.
  - *Alternativa descartada*: Congelar la carrera al apuntar habría roto la fluidez multijugador simulada contra la IA y restado tensión táctica.

- **Daño radial gradual en Meteoro y efecto de ralentización puro en Trueno**:
  - *Enfoque elegido*: `Meteoro` aplica una curva de caída lineal/suave desde daño alto en el núcleo hasta daño reducido en el perímetro (y respeto parcial si el rival lleva Escudo activo o inmunidad aérea por Salto); `Trueno` prioriza control de masas con `1.0 s` al `-30 %` de velocidad tras `1.5 s` de aviso.
  - *Por qué*: Premia la puntería predictiva en el minimapa (adelantar el clic respecto a la flecha rival en movimiento) y hace justo el margen de esquiva de `2.0 s` y `1.5 s`.

- **Uso inteligente por parte de los rivales (IA)**:
  - *Enfoque elegido*: Cuando los bots recogen `Meteoro` o `Trueno` de las cajas, apuntan con predicción hacia adelante sobre la trayectoria de un rival o del jugador para que las alertas de peligro también pongan a prueba los reflejos del jugador.
  - *Por qué*: Aprovecha al máximo el sistema simétrico de telegrafiado y hace la carrera más emocionante y variada.

- **Sincronización con la versión HTML autónoma**:
  - *Enfoque elegido*: Replicar ambos poderes, su telegrafiado 3D, el apuntado en minimapa ampliado y la regla de Zona Segura tanto en la aplicación principal como en el archivo HTML independiente del proyecto.

---

## 4. Arquitectura Técnica y Estrategia de Datos

### Diagrama de Arquitectura y Flujo de Apuntado

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Interfaz React (HUD y Controles)                     │
│  ┌──────────────────────┐      ┌─────────────────────────────────────┐  │
│  │ Ranuras Q / E / R    │      │ Lienzo Minimapa (Normal / Ampliado) │  │
│  │ - Meteoro / Trueno   │─────▶│ - Escala ampliada en modo apuntado  │  │
│  │ - Estado activo/ESC  │      │ - Convierte clic (u,v) a mundo 3D   │  │
│  └──────────────────────┘      └──────────────────┬──────────────────┘  │
└───────────────────────────────────────────────────┼─────────────────────┘
                                                    │
                                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     Motor de Simulación 3D (Engine)                     │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │ Gestor de Inventario y Modo Apuntado                              │  │
│  │ - targetingSlot (0..2 | null) + validación de fase y cuenta atrás │  │
│  │ - Proyección inversa minimapa -> pista más cercana (x, z)         │  │
│  └────────────────────────────────┬──────────────────────────────────┘  │
│                                   │ crea HazardZone                     │
│                                   ▼                                     │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │ Ciclo de Zonas de Peligro (HazardZones)                           │  │
│  │ ┌─────────────────────────────┐  ┌─────────────────────────────┐  │  │
│  │ │ Meteoro (delay = 2.0 s)     │  │ Trueno (delay = 1.5 s)      │  │  │
│  │ │ - Roca en caída + anillo    │  │ - Sello eléctrico + rayo 3D │  │  │
│  │ │ - Daño escalado por radio   │  │ - Ralentiza -30% por 1.0 s  │  │  │
│  │ └──────────────┬──────────────┘  └──────────────┬──────────────┘  │  │
│  │                └───────────────┬────────────────┘                 │  │
│  │                                ▼                                  │  │
│  │     Filtro de objetivos: jugador inmune a sus propios ataques     │  │
│  │     + comprobación de Salto aéreo + audio espacial + partículas   │  │
│  └───────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Modelo de Estado e Interacciones

- **Extensión de tipos de poder y HUD**:
  - Se agregan `'meteor'` y `'thunder'` al catálogo de poderes y a la generación aleatoria de recompensas (`máx. 2` por paquete/mochila).
  - La instantánea del HUD incorpora `targetingSlot` y `targetingPower` para sincronizar el estilo ampliado del minimapa, la retícula y el aviso de cancelación con `Esc`.
- **Entidad de peligro temporal en escena (`HazardZone`)**:
  - Almacena tipo (`'meteor' | 'thunder'`), identificador del lanzador (`ownerId`), marca `isPlayerOwned`, coordenadas mundiales `(x, z)`, radio de impacto, temporizador restante (`2.0 s` o `1.5 s`), duración total y mallas 3D asociadas (anillo de telegrafiado en pista, roca descendente para Meteoro o columna de rayo y descarga para Trueno).
  - Mientras el temporizador es mayor que cero, actualiza la animación de cierre del anillo, la caída del meteoro o las chispas eléctricas y dibuja la zona (segura en verde/turquesa para el jugador o peligro en rojo/ámbar para rivales) sobre el minimapa 2D.
  - Al llegar a cero, ejecuta la resolución única del impacto (ignorando al lanzador si `isPlayerOwned === true` y respetando coches elevados por `Salto`), reproduce el audio de impacto o trueno, dispara partículas y programa la limpieza de geometrías y materiales temporales.
- **Mapeo de interacciones**:
  - **Pulsar `Q`/`E`/`R` o clic en ranura**: Si es `meteor` o `thunder`, alterna `targetingSlot`; si ya estaba activa la misma ranura, cancela el apuntado; si era otro poder inmediato (`nitro`, `shield`, `repair`, `torpedo`, `fire`, `blink`), cancela cualquier apuntado previo y se ejecuta al instante.
  - **Clic en minimapa ampliado**: Calcula coordenadas normalizadas `(u, v)`, las convierte con la inversa exacta de los límites `bounds` de la pista y proyecta al corredor de carrera; lanza la `HazardZone`, consume la ranura y restaura el minimapa compacto.
  - **Pulsar `Esc`**: Cancela el apuntado activo primero (antes que abrir el menú de pausa), devolviendo el minimapa a su tamaño normal sin perder el poder.
