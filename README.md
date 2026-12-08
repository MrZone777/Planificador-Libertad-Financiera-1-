# Planificador de Libertad Financiera

Aplicación web limpia, moderna y responsiva desarrollada con **HTML5, CSS3 y JavaScript vanilla** (sin dependencias externas) para calcular, comparar y visualizar estrategias de liquidación de deudas personales.

## Características principales

- **Gestión de múltiples deudas:** Agrega deudas personalizadas con nombre, saldo total, tasa de interés anual (%) y pago mensual mínimo.
- **Presupuesto extra mensual:** Define un monto adicional mensual para acelerar la eliminación de deudas.
- **Comparativa de estrategias en tiempo real:**
  - **Método Bola de Nieve:** Prioriza liquidar primero la deuda con **menor saldo**, liberando flujo de caja y generando victorias rápidas.
  - **Método Avalancha:** Prioriza liquidar primero la deuda con **mayor tasa de interés**, minimizando el costo total en intereses.
  - **Escenario Base (Solo mínimos):** Referencia para calcular exactamente cuánto tiempo e intereses ahorras con cada estrategia.
- **Visualización gráfica nativa:** Gráfico de evolución de saldo mensual construido con la API **HTML5 Canvas** (adaptable a pantallas Retina/HiDPI).
- **Cronograma detallado:** Tabla con el orden de prioridad, intereses pagados por cuenta y mes estimado de liquidación de cada deuda.
- **Persistencia automática:** Todos tus datos se guardan automáticamente en `localStorage` para conservarlos al recargar o cerrar el navegador.

## Estructura del proyecto

```text
planificador-libertad-financiera/
├── index.html   # Estructura semántica de la aplicación
├── styles.css   # Estilos modernos, variables CSS y diseño responsivo
├── app.js       # Motor de cálculo financiero, gráfico Canvas y gestión de localStorage
└── README.md    # Documentación del proyecto
```

## Cómo ejecutarlo localmente

No requiere instalación de paquetes ni servidores complejos:

1. Clona este repositorio o descarga el archivo comprimido:
   ```bash
   git clone https://github.com/tu-usuario/planificador-libertad-financiera.git
   ```
2. Abre la carpeta del proyecto y haz doble clic en `index.html` para abrirlo en tu navegador web favorito (o usa una extensión como *Live Server* en VS Code).

## Despliegue en GitHub Pages

1. Sube los archivos a un repositorio en GitHub.
2. Ve a **Settings** > **Pages** en tu repositorio.
3. En **Source**, selecciona la rama `main` y la carpeta `/ (root)`, luego haz clic en **Save**.
4. En unos segundos tendrás tu aplicación publicada en línea.

## Licencia

Este proyecto es de código abierto bajo la licencia MIT.
