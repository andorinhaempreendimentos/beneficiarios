import { notFound } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import { TurmaInscricoesView } from "@/components/turmas/TurmaInscricoesView";
import { turmasApi, type TurmaApi } from "@/lib/api/services";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function isErroNaoEncontrado(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code ?? "") : "";
  return code === "PGRST116" || code === "22P02";
}

function getMensagemErro(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === "object" && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return "Não foi possível carregar os dados da turma.";
}

export default async function TurmaInscricoesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let turma: TurmaApi | null = null;
  let erroTurma: string | null = null;

  try {
    turma = await turmasApi.get(id);
  } catch (err: unknown) {
    if (isErroNaoEncontrado(err)) {
      notFound();
    }
    erroTurma = getMensagemErro(err);
  }

  if (!turma) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Inscrições da turma"
          actions={
            <LinkButton href="/turmas" variant="outline">
              Voltar às turmas
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Erro ao carregar turma: {erroTurma ?? "Erro desconhecido"}</span>
          </div>
        </Card>
      </div>
    );
  }

  let podeEditar = false;
  let erroPermissao: string | null = null;

  try {
    const sb = await createClient();
    const { data, error } = await sb.rpc("has_permissao", {
      p_modulo: "inscricoes",
      p_acao: "editar",
    });
    if (error) {
      erroPermissao = error.message;
    } else {
      podeEditar = Boolean(data);
    }
  } catch (err: unknown) {
    erroPermissao = getMensagemErro(err);
  }

  return (
    <TurmaInscricoesView
      turma={turma}
      podeEditar={podeEditar}
      erroInicial={erroPermissao}
    />
  );
}
