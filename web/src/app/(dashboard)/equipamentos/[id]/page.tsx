import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader } from "@/components/ui";
import {
  equipamentosApi,
  nucleosApi,
  objetosApi,
  type EquipamentoApi,
} from "@/lib/api/services";
import { createClient } from "@/lib/supabase/server";
import { conservacaoLabel, conservacaoTone } from "@/lib/status";
import { formatarData, getMensagemErro, isErroNaoEncontrado } from "@/lib/utils";
import type { ConservacaoEquipamento } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DetalhesEquipamentoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sb = await createClient();

  const podeVisualizar = await sb
    .rpc("has_permissao", { p_modulo: "equipamentos", p_acao: "visualizar" })
    .then((r) => Boolean(r.data), () => false);

  if (!podeVisualizar) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Equipamento"
          actions={
            <LinkButton href="/equipamentos" variant="outline">
              Voltar
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar equipamentos.</span>
          </div>
        </Card>
      </div>
    );
  }

  let e: EquipamentoApi | null = null;
  let erroPrincipal: string | null = null;

  try {
    e = await equipamentosApi.get(id);
  } catch (err: unknown) {
    if (isErroNaoEncontrado(err)) {
      notFound();
    }
    erroPrincipal = getMensagemErro(err, "Não foi possível carregar os dados do equipamento.");
  }

  if (!e) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Detalhes do equipamento"
          actions={
            <LinkButton href="/equipamentos" variant="outline">
              Voltar
            </LinkButton>
          }
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Erro ao carregar equipamento: {erroPrincipal ?? "Erro desconhecido"}</span>
          </div>
        </Card>
      </div>
    );
  }

  const [nucleo, objeto, podeEditar] = await Promise.all([
    e.nucleoId ? nucleosApi.get(e.nucleoId).catch(() => null) : Promise.resolve(null),
    e.objetoId ? objetosApi.get(e.objetoId).catch(() => null) : Promise.resolve(null),
    sb
      .rpc("has_permissao", { p_modulo: "equipamentos", p_acao: "editar" })
      .then((r) => Boolean(r.data), () => false),
  ]);

  const tone = conservacaoTone[e.conservacao as ConservacaoEquipamento] ?? "zinc";
  const label = conservacaoLabel[e.conservacao as ConservacaoEquipamento] ?? e.conservacao;
  const nomeNucleo = nucleo?.identificacao ?? e.nucleoNome;
  const nomeObjeto = objeto?.nome ?? e.objetoNome;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={e.nome}
        description={`Cadastrado em ${formatarData(e.criadoEm)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href="/equipamentos" variant="outline">
              Voltar
            </LinkButton>
            {podeEditar && (
              <LinkButton href={`/equipamentos/${e.id}/editar`} variant="outline">
                Editar
              </LinkButton>
            )}
          </div>
        }
      />

      <Card>
        <CardHeader>
          <h3 className="text-sm font-medium text-zinc-700">Informações gerais</h3>
        </CardHeader>
        <CardBody className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-zinc-500">Categoria</p>
            <p className="text-zinc-800">{e.categoria || "—"}</p>
          </div>
          <div>
            <p className="text-zinc-500">Quantidade</p>
            <p className="text-zinc-800">{e.quantidade}</p>
          </div>
          <div>
            <p className="text-zinc-500">Conservação</p>
            <Badge tone={tone}>{label}</Badge>
          </div>
          <div>
            <p className="text-zinc-500">Núcleo</p>
            {e.nucleoId && nomeNucleo ? (
              <Link href={`/nucleos/${e.nucleoId}`} className="text-sky-600 hover:underline font-medium">
                {nomeNucleo}
              </Link>
            ) : (
              <p className="text-zinc-800">—</p>
            )}
          </div>
          <div>
            <p className="text-zinc-500">Objeto vinculado</p>
            {e.objetoId && nomeObjeto ? (
              <Link href={`/objetos/${e.objetoId}`} className="text-sky-600 hover:underline font-medium">
                {nomeObjeto}
              </Link>
            ) : (
              <p className="text-zinc-800">—</p>
            )}
          </div>
          <div>
            <p className="text-zinc-500">Valor unitário</p>
            <p className="text-zinc-800">
              {e.valorUnitario != null
                ? `R$ ${Number(e.valorUnitario).toFixed(2).replace(".", ",")}`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-zinc-500">Nota Fiscal</p>
            <p className="text-zinc-800">{e.notaFiscal || "—"}</p>
          </div>
          <div>
            <p className="text-zinc-500">Data de aquisição</p>
            <p className="text-zinc-800">
              {e.dataAquisicao ? formatarData(e.dataAquisicao) : "—"}
            </p>
          </div>
          {e.observacao && (
            <div className="sm:col-span-2 lg:col-span-3">
              <p className="text-zinc-500">Observação</p>
              <p className="text-zinc-800">{e.observacao}</p>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
