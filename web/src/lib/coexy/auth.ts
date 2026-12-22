import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const PERFIL_COORDENADOR = "1bea5f77-95ef-4969-bf87-4cd4647f6c0a";

export interface AuthenticatedContext {
  userId: string;
  email: string | null;
  isAdmin: boolean;
  isCoordenador: boolean;
  funcionarioId: string | null;
  nucleosAutorizados: string[];
}

export async function getAuthenticatedContext(): Promise<AuthenticatedContext | null> {
  const sb = await createClient();
  const {
    data: { user },
    error,
  } = await sb.auth.getUser();

  if (error || !user) return null;

  const tipo = user.app_metadata?.tipo as string | undefined;
  const perfilId = user.app_metadata?.perfil_id as string | undefined;
  const refId = (user.app_metadata?.entidade_id ||
    user.app_metadata?.ref_id ||
    user.user_metadata?.entidade_id) as string | undefined;

  const isCoordenador = perfilId === PERFIL_COORDENADOR;
  const isFuncionarioSimples = tipo === "funcionario" && !isCoordenador;
  const isAdmin = !isCoordenador && !isFuncionarioSimples;

  let nucleosAutorizados: string[] = [];
  if (isCoordenador && refId) {
    const admin = createAdminClient() as any;
    const { data } = await admin
      .from("coordenador_nucleos")
      .select("nucleo_id")
      .eq("coordenador_id", refId)
      .eq("ativo", true);
    nucleosAutorizados = (data || []).map((r: any) => r.nucleo_id).filter(Boolean);
  }

  return {
    userId: user.id,
    email: user.email ?? null,
    isAdmin,
    isCoordenador,
    funcionarioId: refId || null,
    nucleosAutorizados,
  };
}

export function normalizePhoneDigits(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith("55") ? digits : `55${digits}`;
}

export function normalizePhoneCompare(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && digits.length >= 12) {
    return digits.slice(2);
  }
  return digits;
}

export function calcIdade(dataNascimento?: string | null): number | null {
  if (!dataNascimento) return null;
  const nasc = new Date(`${dataNascimento}T12:00:00Z`);
  if (Number.isNaN(nasc.getTime())) return null;
  const hoje = new Date();
  let idade = hoje.getUTCFullYear() - nasc.getUTCFullYear();
  const m = hoje.getUTCMonth() - nasc.getUTCMonth();
  if (m < 0 || (m === 0 && hoje.getUTCDate() < nasc.getUTCDate())) {
    idade -= 1;
  }
  return idade >= 0 && idade < 130 ? idade : null;
}
