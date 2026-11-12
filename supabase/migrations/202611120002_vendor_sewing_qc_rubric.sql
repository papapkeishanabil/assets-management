-- Contextual QC names/guidance; no updates to parameters, samples or historical QC.
BEGIN;
DO $$
DECLARE body text;
 validation constant text := $validation$
 IF (p_payload ? 'expected_rubric' AND p_payload->'expected_rubric' IS DISTINCT FROM rubric)
 OR (p_qc_id IS NULL AND EXISTS(SELECT FROM jsonb_array_elements(rubric) AS rubric_entry(value) WHERE rubric_entry.value ? 'guidance') AND NOT (p_payload ? 'expected_rubric')) THEN
  RAISE EXCEPTION 'Rubrik berubah; muat ulang formulir QC sebelum menyimpan' USING ERRCODE='40001';
 END IF;
$validation$;
BEGIN
 IF obj_description('public.vendor_qc_parameters'::regclass,'pg_class') IS DISTINCT FROM 'HARMAS vendor phase4 202611110001' THEN
  RAISE EXCEPTION 'Master rubrik Fase 4 tidak dikenali';
 END IF;
 SELECT prosrc INTO body FROM pg_proc WHERE oid='public.vendor_record_sample_qc(uuid,jsonb,uuid,timestamptz)'::regprocedure;
 body:=replace(replace(body,validation,''),'''reinspection_note'',''edit_reason'',''expected_rubric''','''reinspection_note'',''edit_reason''');
 IF md5(replace(replace(body,E'\r\n',E'\n'),'SELECT public.vendor_qc_rubric_snapshot(c.category_id,s.material_source) INTO rubric;',
  'SELECT coalesce(jsonb_agg(jsonb_build_object(''id'',id,''name'',parameter_name,''weight'',weight) ORDER BY display_order,id),''[]'') INTO rubric FROM public.vendor_qc_parameters WHERE is_active AND (category_id IS NULL OR category_id=c.category_id);')) <> 'ea89bd5c5097c3114317ad2c603b16ba' THEN
  RAISE EXCEPTION 'Fungsi QC berbeda dari baseline yang direview; hentikan untuk review';
 END IF;
 IF NOT EXISTS(SELECT FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner WHERE p.oid='public.vendor_record_sample_qc(uuid,jsonb,uuid,timestamptz)'::regprocedure AND r.rolname IN ('postgres','supabase_admin') AND p.prosecdef) THEN
  RAISE EXCEPTION 'Pemilik/security fungsi QC tidak dikenali';
 END IF;
 IF to_regclass('public.vendor_qc_parameter_guides') IS NOT NULL AND obj_description(to_regclass('public.vendor_qc_parameter_guides'),'pg_class') IS DISTINCT FROM 'HARMAS sewing QC guidance 202611120002' THEN
  RAISE EXCEPTION 'Tabel panduan rubrik sudah ada tanpa penanda';
 END IF;
 IF to_regprocedure('public.vendor_qc_rubric_snapshot(uuid,text)') IS NOT NULL AND obj_description(to_regprocedure('public.vendor_qc_rubric_snapshot(uuid,text)'),'pg_proc') IS DISTINCT FROM 'HARMAS sewing QC guidance 202611120002' THEN
  RAISE EXCEPTION 'Fungsi snapshot rubrik sudah ada tanpa penanda';
 END IF;
 IF EXISTS(SELECT FROM pg_policies WHERE schemaname='public' AND tablename='vendor_qc_parameter_guides' AND policyname NOT IN ('Vendor QC guides read','Vendor QC guides insert','Vendor QC guides update')) THEN
  RAISE EXCEPTION 'Policy panduan rubrik tidak dikenal';
 END IF;
 IF (SELECT count(*) FROM public.vendor_categories WHERE lower(btrim(name))='jahit')<>1 THEN
  RAISE EXCEPTION 'Kategori Jahit harus tunggal';
 END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.vendor_qc_parameter_guides(
 id uuid PRIMARY KEY,
 category_id uuid NOT NULL REFERENCES public.vendor_categories(id),
 material_source text NOT NULL CHECK(material_source='HARMAS'),
 parameter_id uuid NOT NULL REFERENCES public.vendor_qc_parameters(id),
 parameter_name text NOT NULL CHECK(length(btrim(parameter_name)) BETWEEN 2 AND 150),
 guidance text NOT NULL CHECK(length(btrim(guidance)) BETWEEN 5 AND 2000),
 is_active boolean NOT NULL DEFAULT true,
 UNIQUE(category_id,material_source,parameter_id)
);
COMMENT ON TABLE public.vendor_qc_parameter_guides IS 'HARMAS sewing QC guidance 202611120002';

-- Stable IDs make reapplying additive; administrator edits are never overwritten.
DO $$
DECLARE item record; category uuid; parameter uuid;
BEGIN
 SELECT id INTO STRICT category FROM public.vendor_categories WHERE lower(btrim(name))='jahit';
 FOR item IN SELECT * FROM (VALUES
 ('10000000-1200-4000-8000-000000000001'::uuid,'Kesesuaian Spek','Kesesuaian Model & Detail','Bandingkan model, kerah, manset, kantong, aksesori dan posisi logo dengan brief atau techpack HARMAS.'),
 ('10000000-1200-4000-8000-000000000002'::uuid,'Ukuran/Gramasi','Ketepatan Ukuran','Ukur hasil jadi sesuai tabel ukuran dan toleransi HARMAS: dada, panjang badan, lengan dan bagian relevan. Gramasi kain bukan penilaian jasa jahit.'),
 ('10000000-1200-4000-8000-000000000003'::uuid,'Hasil Pengerjaan','Kualitas Jahitan','Periksa kerapian, konsistensi tusuk, jahitan loncat, kampuh dan kekuatan sambungan sesuai ketentuan pengerjaan.'),
 ('10000000-1200-4000-8000-000000000004'::uuid,'Bahan/Warna','Penanganan Bahan HARMAS','Bahan disediakan HARMAS. Periksa noda atau kerusakan akibat pengerjaan serta bagian yang tertukar warna atau lot. Catat cacat bawaan kain secara terpisah; jangan dibebankan sebagai kesalahan vendor jahit.'),
 ('10000000-1200-4000-8000-000000000005'::uuid,'Finishing','Finishing','Periksa benang sisa, kebersihan, kerapian setrika dan bentuk akhir produk. Bedakan cacat bawaan kain dari akibat pengerjaan.'),
 ('10000000-1200-4000-8000-000000000006'::uuid,'Fungsi/Ketahanan','Ketepatan Pola & Potongan','Periksa potongan sesuai pola HARMAS, arah serat serta kesimetrisan bagian kanan dan kiri. Nilai hasil yang dapat diperiksa pada sampel.')
 ) AS seed(id,source_name,name,guidance) LOOP
  SELECT id INTO STRICT parameter FROM public.vendor_qc_parameters WHERE category_id IS NULL AND lower(parameter_name)=lower(item.source_name);
  IF EXISTS(SELECT FROM public.vendor_qc_parameter_guides WHERE id=item.id AND (category_id<>category OR parameter_id<>parameter OR material_source<>'HARMAS')) THEN
   RAISE EXCEPTION 'ID panduan rubrik berbenturan';
  END IF;
  INSERT INTO public.vendor_qc_parameter_guides(id,category_id,material_source,parameter_id,parameter_name,guidance)
  VALUES(item.id,category,'HARMAS',parameter,item.name,item.guidance) ON CONFLICT(id) DO NOTHING;
 END LOOP;
END $$;

ALTER TABLE public.vendor_qc_parameter_guides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vendor_qc_parameter_guides FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.vendor_qc_parameter_guides TO authenticated;
DROP POLICY IF EXISTS "Vendor QC guides read" ON public.vendor_qc_parameter_guides;
CREATE POLICY "Vendor QC guides read" ON public.vendor_qc_parameter_guides FOR SELECT TO authenticated
 USING(public.is_app_role(ARRAY['sourcing','hrd','super_admin','direksi']));
DROP POLICY IF EXISTS "Vendor QC guides insert" ON public.vendor_qc_parameter_guides;
CREATE POLICY "Vendor QC guides insert" ON public.vendor_qc_parameter_guides FOR INSERT TO authenticated
 WITH CHECK(public.is_app_role(ARRAY['hrd','super_admin']));
DROP POLICY IF EXISTS "Vendor QC guides update" ON public.vendor_qc_parameter_guides;
CREATE POLICY "Vendor QC guides update" ON public.vendor_qc_parameter_guides FOR UPDATE TO authenticated
 USING(public.is_app_role(ARRAY['hrd','super_admin'])) WITH CHECK(public.is_app_role(ARRAY['hrd','super_admin']));

-- Called inside the existing SECURITY DEFINER recording RPC; never callable by apps.
CREATE OR REPLACE FUNCTION public.vendor_qc_rubric_snapshot(p_category_id uuid,p_material_source text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_temp AS $$
 SELECT coalesce(jsonb_agg(
  jsonb_build_object('id',p.id,'name',coalesce(g.parameter_name,p.parameter_name),'weight',p.weight)
  || CASE WHEN g.id IS NOT NULL THEN jsonb_build_object('guidance',g.guidance) ELSE '{}'::jsonb END
  ORDER BY p.display_order,p.id),'[]'::jsonb)
 FROM public.vendor_qc_parameters p
 LEFT JOIN public.vendor_qc_parameter_guides g ON g.parameter_id=p.id AND g.category_id=p_category_id
  AND g.material_source=p_material_source AND g.is_active
 WHERE p.is_active AND (p.category_id IS NULL OR p.category_id=p_category_id);
$$;
COMMENT ON FUNCTION public.vendor_qc_rubric_snapshot(uuid,text) IS 'HARMAS sewing QC guidance 202611120002';
REVOKE ALL ON FUNCTION public.vendor_qc_rubric_snapshot(uuid,text) FROM PUBLIC,anon,authenticated;

-- Change new-round selection and validate the rubric actually shown to the examiner.
-- All authorization, locking, score validation,
-- correction snapshots, audit, ownership, ACL and vendor activation guards remain intact.
DO $$
DECLARE definition text; owner_name text;
 validation constant text := $validation$
 IF (p_payload ? 'expected_rubric' AND p_payload->'expected_rubric' IS DISTINCT FROM rubric)
 OR (p_qc_id IS NULL AND EXISTS(SELECT FROM jsonb_array_elements(rubric) AS rubric_entry(value) WHERE rubric_entry.value ? 'guidance') AND NOT (p_payload ? 'expected_rubric')) THEN
  RAISE EXCEPTION 'Rubrik berubah; muat ulang formulir QC sebelum menyimpan' USING ERRCODE='40001';
 END IF;
$validation$;
BEGIN
 SELECT r.rolname INTO owner_name FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner WHERE p.oid='public.vendor_record_sample_qc(uuid,jsonb,uuid,timestamptz)'::regprocedure;
 EXECUTE format('GRANT SELECT ON public.vendor_qc_parameter_guides TO %I',owner_name);
 EXECUTE format('GRANT EXECUTE ON FUNCTION public.vendor_qc_rubric_snapshot(uuid,text) TO %I',owner_name);
 SELECT pg_get_functiondef('public.vendor_record_sample_qc(uuid,jsonb,uuid,timestamptz)'::regprocedure) INTO definition;
 definition:=replace(definition,
  'SELECT coalesce(jsonb_agg(jsonb_build_object(''id'',id,''name'',parameter_name,''weight'',weight) ORDER BY display_order,id),''[]'') INTO rubric FROM public.vendor_qc_parameters WHERE is_active AND (category_id IS NULL OR category_id=c.category_id);',
  'SELECT public.vendor_qc_rubric_snapshot(c.category_id,s.material_source) INTO rubric;');
 IF position('''expected_rubric''' IN definition)=0 THEN
  definition:=replace(definition,'''reinspection_note'',''edit_reason''','''reinspection_note'',''edit_reason'',''expected_rubric''');
  definition:=replace(definition,' IF jsonb_array_length(rubric)=0',validation||' IF jsonb_array_length(rubric)=0');
 END IF;
 EXECUTE definition;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
