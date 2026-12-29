# 0049. En el portal de pagos solo se permiten lecturas después de iniciar sesión

- **Estado:** aceptada
- **Fecha:** 2026-12-29
- **Origen:** cierre de T-08. El autor pidió una segunda barrera, además de los controles prohibidos, porque T11-04 deja habilitados los botones de pago.

## Contexto

Antes de decidir se registraron los pedidos de T11 en el portal, de T11-01 a T11-03. Después del inicio de sesión hubo solo pedidos `GET`: a `https://pagos.uaa.edu.py/` y a `https://pagos.uaa.edu.py:8043/api/alumno/GetVencimientosPendientes`. El cierre de sesión no hizo ninguno. La página carga un archivo de Bancard, pero antes de iniciar sesión.

## Decisión

`SesionDeclarada` admite `lecturasPermitidas`, una lista de direcciones. Desde que la sesión queda abierta hasta que se cierra, cualquier pedido que no sea `GET`, `HEAD` u `OPTIONS` a una de ellas **se corta antes de salir**, y la ejecución falla. Vale para todos los sitios, así que alcanza a cualquier medio de pago sin tener que nombrarlo.

- Una dirección que termina en `/` admite todo lo que cuelga de ella. Las demás tienen que coincidir enteras.
- Se comprueba entre una acción y la siguiente, al terminar cada paso, después de capturarlo y después de cerrar la sesión. El paso en que ocurre no se guarda.
- El mensaje dice el método y la dirección sin la consulta, y con las cifras de la ruta en cero. La consulta de vencimientos lleva un identificador en `id`.
- En los portales que lo declaran se bloquean los *service workers*, porque sus pedidos no pasan por el corte.

## Consecuencias

- La herramienta no guarda pedidos de red ni trazas, así que ese identificador no llega a ningún archivo.
- Si el portal agrega una lectura nueva, T11 falla hasta que se la revise y se la declare. Es el costo de no dejar pasar algo desconocido.
- Una redirección no se puede cortar, porque Playwright solo intercepta el primer pedido. Se detecta y la ejecución falla.
- Los `WebSocket` no se interceptan. En T11 no se registró ninguno, pero la observación solo miró pedidos HTTP.
