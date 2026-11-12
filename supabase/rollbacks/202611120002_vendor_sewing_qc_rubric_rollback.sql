-- Manual only. Snapshot names/guidance in saved QC must never be rewritten.
BEGIN;
DO $$
DECLARE body text; definition text;
 validation constant text := $validation$
 IF (p_payload ? 'expected_rubric' AND p_payload->'expected_rubric' IS DISTINCT FROM rubric)
 OR (p_qc_id IS NULL AND EXISTS(SELECT FROM jsonb_array_elements(rubric) AS rubric_entry(value) WHERE rubric_entry.value ? 'guidance') AND NOT (p_payload ? 'expected_rubric')) THEN
  RAISE EXCEPTION 'Rubrik berubah; muat ulang formulir QC sebelum menyimpan' USING ERRCODE='40001';
 END IF;
$validation$;
BEGIN
 IF to_regclass('public.vendor_qc_parameter_guides') IS NOT NULL THEN
  IF obj_description('public.vendor_qc_parameter_guides'::regclass,'pg_class') IS DISTINCT FROM 'HARMAS sewing QC guidance 202611120002' THEN
   RAISE EXCEPTION 'Objek rubrik tidak dikenali';
  END IF;
  IF EXISTS(SELECT FROM public.vendor_sample_qc_runs q CROSS JOIN LATERAL jsonb_array_elements(q.parameter_snapshot) p WHERE p ? 'guidance') THEN
   RAISE EXCEPTION 'Rubrik sudah digunakan QC; pertahankan bukti dan lakukan review rollback';
  END IF;
  LOCK TABLE public.vendor_qc_parameter_guides IN ACCESS EXCLUSIVE MODE;
  IF md5(coalesce((SELECT string_agg(id::text||'|'||parameter_name||'|'||guidance||'|'||is_active::text,E'\n' ORDER BY id) FROM public.vendor_qc_parameter_guides),'')) <> '04a558d3ea382025659763218a709ff5' THEN
   RAISE EXCEPTION 'Panduan sudah disesuaikan administrator; ekspor dan review sebelum rollback';
  END IF;
 END IF;
 SELECT prosrc,pg_get_functiondef(oid) INTO body,definition FROM pg_proc WHERE oid='public.vendor_record_sample_qc(uuid,jsonb,uuid,timestamptz)'::regprocedure;
 body:=replace(replace(body,validation,''),'''reinspection_note'',''edit_reason'',''expected_rubric''','''reinspection_note'',''edit_reason''');
 definition:=replace(replace(definition,validation,''),'''reinspection_note'',''edit_reason'',''expected_rubric''','''reinspection_note'',''edit_reason''');
 body:=replace(body,'SELECT public.vendor_qc_rubric_snapshot(c.category_id,s.material_source) INTO rubric;',
  'SELECT coalesce(jsonb_agg(jsonb_build_object(''id'',id,''name'',parameter_name,''weight'',weight) ORDER BY display_order,id),''[]'') INTO rubric FROM public.vendor_qc_parameters WHERE is_active AND (category_id IS NULL OR category_id=c.category_id);');
 IF md5(replace(body,E'\r\n',E'\n'))<>'ea89bd5c5097c3114317ad2c603b16ba' THEN RAISE EXCEPTION 'Fungsi QC berubah; rollback otomatis ditolak'; END IF;
 EXECUTE replace(definition,'SELECT public.vendor_qc_rubric_snapshot(c.category_id,s.material_source) INTO rubric;',
  'SELECT coalesce(jsonb_agg(jsonb_build_object(''id'',id,''name'',parameter_name,''weight'',weight) ORDER BY display_order,id),''[]'') INTO rubric FROM public.vendor_qc_parameters WHERE is_active AND (category_id IS NULL OR category_id=c.category_id);');
END $$;
DROP FUNCTION IF EXISTS public.vendor_qc_rubric_snapshot(uuid,text);
DROP TABLE IF EXISTS public.vendor_qc_parameter_guides;
NOTIFY pgrst,'reload schema';
COMMIT;
