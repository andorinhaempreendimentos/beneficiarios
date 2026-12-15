import { notFound } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import { DetalhesAtividadeView } from "@/components/atividades/DetalhesAtividadeView";
import {
  atividadesApi,
  type AtividadeApi,
  type AtividadeDetalhesVinculos,
} from "@/lib/api/services";
import { createClient } from "@/lib/supabase/server";
import { getMensagemErro, isErroNaoEncontrado } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DetalhesAtividadePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let atividade: AtividadeApi | null = null;
  let erroAtividade: string | null = null;

  try {
    atividade = await atividadesApi.get(id);
  } catch (err: unknown) {
    if (isErroNaoEncontrado(err)) {
      notFound();
    }
    erroAtividade = getMensagemErro(err, "Não foi possível carregar os dados da atividade.");
  }

  if (!atividade) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Detalhes da atividade"
          actions={
            <LinkButton href="/atividades" variant="outline">
              Voltar
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Erro ao carregar atividade: {erroAtividade ?? "Erro desconhecido"}</span>
          </div>
        </Card>
      </div>
    );
  }

  const sb = await createClient();
  const [vinculosRes, permissaoRes] = await Promise.all([
    atividadesApi.detalhesVinculos(id).catch((err: unknown) => ({
      erro: getMensagemErro(err, "Erro ao carregar vínculos."),
      data: null as AtividadeDetalhesVinculos | null,
    })),
    sb
      .rpc("has_permissao", { p_modulo: "atividades", p_acao: "editar" })
      .then((r) => Boolean(r.data), () => false),
  ]);

  if ("erro" in vinculosRes && vinculosRes.data === null) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title={atividade.nome}
          actions={
            <LinkButton href="/atividades" variant="outline">
              Voltar
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Erro ao carregar vínculos da atividade: {vinculosRes.erro}</span>
          </div>
        </Card>
      </div>
    );
  }

  const vinculos: AtividadeDetalhesVinculos =
    "data" in vinculosRes && vinculosRes.data
      ? vinculosRes.data
      : (vinculosRes as AtividadeDetalhesVinculos);

  return (
    <DetalhesAtividadeView
      atividade={atividade}
      vinculos={vinculos}
      podeEditar={permissaoRes}
    />
  );
}
