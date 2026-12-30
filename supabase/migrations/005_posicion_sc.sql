-- Un único ALTER conserva la validación de todas las inscripciones.
alter table public.plantillas
  drop constraint plantillas_posicion_principal_check,
  add constraint plantillas_posicion_principal_check
  check (posicion_principal in ('POR','LT','CT','MC','EXT','DC','SC'));
