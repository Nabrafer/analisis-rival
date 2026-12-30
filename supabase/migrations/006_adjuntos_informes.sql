begin;

-- El cliente elige el UUID antes de subir las imágenes de un informe nuevo.
grant insert (id) on public.informes to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('adjuntos-informes', 'adjuntos-informes', false, 2097152, array['image/webp','image/png'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function public.permite_adjunto_informe(ruta text, operacion text)
returns boolean language sql stable security invoker set search_path = '' as $$
  with archivo as (
    select split_part(ruta, '/', 1) as informe, split_part(ruta, '/', 2) as titular
    where ruta ~ '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/){2}[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png)$'
  )
  select coalesce((
    select case operacion
      when 'leer' then relacionado or editable
      when 'subir' then archivo.titular = p.id::text and editable and not relacionado
      when 'quitar' then editable and not relacionado
      else false end
    from archivo
    join public.perfiles p on p.id = (select auth.uid()) and p.activo
    left join public.informes i on i.id::text = archivo.informe
    cross join lateral (
      select
        coalesce(jsonb_path_exists(i.contenido, '$.**.imagenes[*].ruta ? (@ == $ruta)',
          jsonb_build_object('ruta', ruta)), false) as relacionado,
        case when i.id is null then archivo.titular = p.id::text
             else i.autor_id = p.id or p.rol = 'administrador' end as editable
    ) permiso
  ), false);
$$;

revoke all on function public.permite_adjunto_informe(text,text) from public;
grant execute on function public.permite_adjunto_informe(text,text) to authenticated;

-- Las políticas restrictivas también protegen frente a permisos generales de otros buckets.
create policy limitar_lectura_adjuntos on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'adjuntos-informes' or public.permite_adjunto_informe(name,'leer'));
create policy limitar_subida_adjuntos on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'adjuntos-informes' or public.permite_adjunto_informe(name,'subir'));
create policy limitar_cambios_adjuntos on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'adjuntos-informes') with check (bucket_id <> 'adjuntos-informes');
create policy limitar_borrado_adjuntos on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'adjuntos-informes' or public.permite_adjunto_informe(name,'quitar'));

create policy leer_adjuntos_informe on storage.objects for select to authenticated
  using (bucket_id = 'adjuntos-informes');
create policy subir_adjuntos_informe on storage.objects for insert to authenticated
  with check (bucket_id = 'adjuntos-informes');
create policy quitar_adjuntos_informe on storage.objects for delete to authenticated
  using (bucket_id = 'adjuntos-informes');

commit;
