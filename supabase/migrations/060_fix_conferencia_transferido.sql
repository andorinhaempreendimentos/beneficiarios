-- ==============================================================================
-- Migração 060: Classificar transferências entre turmas como 'transferido' (não 'evadido')
-- e corrigir registros históricos falsamente marcados como 'evadido' quando o aluno
-- permanece ativo em outra turma do mesmo núcleo.
-- ==============================================================================

-- 1. Corrigir RPC de conferência/enturmação do professor (transferências dentro do núcleo -> 'transferido')
CREATE OR REPLACE FUNCTION public.conferir_e_enturmar_beneficiarios(
  p_turma_id uuid,
  p_beneficiario_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_nucleo_id uuid;
  v_b_id uuid;
  v_total_enturmados integer := 0;
  v_total_transferidos integer := 0;
  v_total_desvinculados integer := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  -- 1. Obter o núcleo da turma de destino
  SELECT nucleo_id INTO v_nucleo_id
  FROM public.grupos
  WHERE id = p_turma_id;

  IF v_nucleo_id IS NULL THEN
    RAISE EXCEPTION 'Turma não encontrada ou sem núcleo associado.';
  END IF;

  -- 2. Processar cada aluno da lista de confirmação
  IF p_beneficiario_ids IS NOT NULL AND array_length(p_beneficiario_ids, 1) > 0 THEN
    FOREACH v_b_id IN ARRAY p_beneficiario_ids
    LOOP
      -- 2.1 Transferir matrículas ativas em OUTRAS turmas deste mesmo núcleo
      UPDATE public.beneficiario_grupos
      SET status = 'transferido',
          data_evasao = CURRENT_DATE,
          updated_at = NOW()
      WHERE beneficiario_id = v_b_id
        AND grupo_id != p_turma_id
        AND grupo_id IN (SELECT id FROM public.grupos WHERE nucleo_id = v_nucleo_id)
        AND status = 'ativo';

      IF FOUND THEN
        v_total_transferidos := v_total_transferidos + 1;
      END IF;

      -- 2.2 Inserir ou reativar matrícula na turma alvo
      INSERT INTO public.beneficiario_grupos (beneficiario_id, grupo_id, status, data_matricula, updated_at)
      VALUES (v_b_id, p_turma_id, 'ativo', CURRENT_DATE, NOW())
      ON CONFLICT (beneficiario_id, grupo_id) DO UPDATE
      SET status = 'ativo',
          data_matricula = CURRENT_DATE,
          data_evasao = NULL,
          deleted_at = NULL,
          updated_at = NOW();

      v_total_enturmados := v_total_enturmados + 1;
    END LOOP;

    -- 2.3 Desvincular alunos ativos que estavam nesta turma mas NÃO foram conferidos pelo professor
    UPDATE public.beneficiario_grupos
    SET status = 'evadido',
        data_evasao = CURRENT_DATE,
        updated_at = NOW()
    WHERE grupo_id = p_turma_id
      AND status = 'ativo'
      AND NOT (beneficiario_id = ANY(p_beneficiario_ids));

    GET DIAGNOSTICS v_total_desvinculados = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'sucesso', true,
    'turma_id', p_turma_id,
    'nucleo_id', v_nucleo_id,
    'total_confirmados', v_total_enturmados,
    'total_transferidos', v_total_transferidos,
    'total_desvinculados', v_total_desvinculados
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.conferir_e_enturmar_beneficiarios(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conferir_e_enturmar_beneficiarios(uuid, uuid[]) TO authenticated, service_role;

-- 2. Corrigir RPC migrar_beneficiario_turma para marcar a origem como 'transferido' (não 'evadido')
CREATE OR REPLACE FUNCTION public.migrar_beneficiario_turma(
  p_beneficiario_id uuid,
  p_turma_origem uuid,
  p_turma_destino uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT has_permissao('beneficiarios', 'editar') THEN
    RAISE EXCEPTION 'Sem permissão para transferir beneficiário.';
  END IF;

  PERFORM matricular_beneficiario(p_turma_destino, p_beneficiario_id);

  UPDATE public.beneficiario_grupos
  SET status = 'transferido',
      data_evasao = CURRENT_DATE,
      updated_at = NOW()
  WHERE grupo_id = p_turma_origem
    AND beneficiario_id = p_beneficiario_id
    AND status = 'ativo';
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.migrar_beneficiario_turma(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.migrar_beneficiario_turma(uuid, uuid, uuid) TO authenticated, service_role;

-- 3. Corrigir histórico: registros marcados como 'evadido' cujo aluno permanece ativo em outra turma do mesmo núcleo
UPDATE public.beneficiario_grupos bg
SET status = 'transferido',
    updated_at = NOW()
WHERE bg.status = 'evadido'
  AND EXISTS (
    SELECT 1
    FROM public.beneficiario_grupos bg2
    JOIN public.grupos g1 ON g1.id = bg.grupo_id
    JOIN public.grupos g2 ON g2.id = bg2.grupo_id
    WHERE bg2.beneficiario_id = bg.beneficiario_id
      AND bg2.status = 'ativo'
      AND bg2.deleted_at IS NULL
      AND g2.nucleo_id = g1.nucleo_id
  );
