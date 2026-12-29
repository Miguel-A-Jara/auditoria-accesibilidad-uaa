# 0050. Sin cuotas pendientes, los pasos se auditan vacíos y T11-04 se omite

- **Estado:** aceptada
- **Fecha:** 2026-12-29
- **Origen:** cierre de T-08. El autor aprobó la propuesta. Completa los ADR [0047](0047-t9-con-una-cuota-pendiente.md) y [0048](0048-t11-04-cuota-seleccionada.md).

## Contexto

T9-01, T9-02 y T11-03 esperan una cuota. Cuando el autor no tiene ninguna pendiente, agotaban la espera y la ejecución fallaba, aunque la pantalla vacía es un estado real del portal. T11-04 no existe sin una cuota.

## Decisión

- `esperar.sinDatos` declara un selector que prueba la pantalla sin datos, y un motivo. Si no aparecen datos, el paso se audita vacío y la consola lo informa.
- La herramienta da la pantalla por vacía solo si los datos no llegan en los 5 segundos siguientes. Así, un aviso que se muestra antes que la cuota no engaña.
- `requiereDatosDe` nombra un paso anterior. Si ese paso quedó sin datos, este se omite. T11-04 requiere los de T11-03.
- Cada paso omitido se guarda en `pasosNoAlcanzados`, en `ejecucion.json`, con su flujo y su motivo: «sin cuota pendiente». La ejecución termina bien.
- T11-03 se reconoce vacío por el aviso «No se registran vencimientos».

## Consecuencias

- Una ejecución terminada puede no tener T11-04. Antes de comparar o contar hay que mirar `pasosNoAlcanzados`.
- Si la ventana de T11-03 no muestra ni una cuota ni el aviso, el paso sigue fallando.
- Si el portal mostrara el aviso y tardara más de 5 segundos en traer la cuota, T11-04 se omitiría por error.
- Con pantallas vacías, solo se comprobó en páginas locales. Falta una ejecución en los portales sin cuotas pendientes.
- Queda por decidir qué hacer con varias cuotas.
