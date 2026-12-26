# 0041. Los valores de la sesión solo se buscan en los portales que la abren

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** revisión del pull request D de T-08. Precisa el [ADR 0030](0030-zonas-y-valores-de-la-sesion.md).

## Contexto

Al declarar las zonas de T2-02, el sitio institucional pasó a recibir también las credenciales y `UAA_CURSO_ID`. Ejecutado junto con flujos con sesión, esos valores se buscaban en sus páginas públicas: un número igual al del curso podía cambiar una imagen o detener la ejecución. Con `--flujo T1` solo, no. El resultado dependía de qué otros flujos se pidieran.

## Decisión

Las credenciales y el curso se pasan a la anonimización de un portal solo si alguno de sus flujos por recorrer requiere sesión. Las zonas se aplican siempre.

## Consecuencias

- T1 y T2 dan el mismo resultado solos o junto con otros flujos.
- En eCampus, T3 se anonimiza con esos valores si se ejecuta con T4 o T5, y sin ellos si se ejecuta solo. Sus páginas son públicas y se abren antes de iniciar sesión.
