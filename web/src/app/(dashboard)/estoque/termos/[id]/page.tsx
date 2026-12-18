"use client";

import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { AlertCircle, CheckCircle2, Printer, RotateCcw } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Badge, Button, Card, LinkButton, PageHeader } from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import {
  termosEntregaApi,
  type NucleoApi,
  type TermoEntregaApi,
} from "@/lib/api/services";
import { formatarData, getMensagemErro, isErroNaoEncontrado } from "@/lib/utils";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const statusLabel: Record<string, string> = {
  pendente: "Pendente",
  entregue: "Entregue",
  devolvido: "Devolvido",
  atrasado: "Atrasado",
};

const statusTone: Record<string, "amber" | "sky" | "green" | "red"> = {
  pendente: "amber",
  entregue: "sky",
  devolvido: "green",
  atrasado: "red",
};

async function comMensagemErro<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new Error(getMensagemErro(err));
  }
}

export default function DetalheTermoPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const isCoordenador = Boolean(user?.isCoordenador);
  const idValido = typeof id === "string" && UUID_REGEX.test(id);

  const [modalDevolucao, setModalDevolucao] = useState(false);
  const [devolvendo, setDevolvendo] = useState(false);

  const {
    data: permissoes,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<{ listar: boolean; editar: boolean }>(
    async () => {
      if (authLoading || !userId) return { listar: false, editar: false };
      const sb = createClient();
      const [resListar, resEditar] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "termos", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "termos", p_acao: "editar" }),
      ]);
      const erroRpc = [resListar.error, resEditar.error].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        listar: Boolean(resListar.data),
        editar: Boolean(resEditar.data),
      };
    },
    [authLoading, userId],
  );

  const podeListar = !authLoading && !loadingPermissoes && Boolean(permissoes?.listar);
  const podeEditar = podeListar && Boolean(permissoes?.editar);

  const {
    data: meusNucleos,
    loading: loadingEscopoCoord,
    error: erroEscopoCoord,
    refetch: refetchEscopoCoord,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (!podeListar || !isCoordenador) return [];
      return comMensagemErro(() => coordenadoresApi.getMeusNucleos());
    },
    [podeListar, isCoordenador, userId],
  );

  const prontoParaBuscar =
    podeListar && idValido && (!isCoordenador || (!loadingEscopoCoord && !erroEscopoCoord));

  const {
    data: termoResultado,
    loading: loadingTermo,
    error: erroTermo,
    refetch: refetchTermo,
  } = useQuery<{ termo: TermoEntregaApi | null; naoEncontrado: boolean }>(
    async () => {
      if (!prontoParaBuscar) return { termo: null, naoEncontrado: false };
      try {
        const encontrado = await termosEntregaApi.get(id);
        return { termo: encontrado, naoEncontrado: false };
      } catch (err) {
        if (isErroNaoEncontrado(err)) return { termo: null, naoEncontrado: true };
        throw new Error(getMensagemErro(err));
      }
    },
    [prontoParaBuscar, id],
  );

  const termo = termoResultado?.termo ?? null;
  const naoEncontrado = !idValido || Boolean(termoResultado?.naoEncontrado);

  const nucleoAutorizadoCoord =
    !isCoordenador ||
    !termo?.movimentacao?.nucleoId ||
    (meusNucleos ?? []).some((n) => n.id === termo.movimentacao?.nucleoId);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroEscopoCoord) refetchEscopoCoord();
    refetchTermo();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroEscopoCoord,
    refetchEscopoCoord,
    refetchTermo,
  ]);

  const confirmarDevolucao = useCallback(async () => {
    if (!termo) return;
    setDevolvendo(true);
    try {
      await termosEntregaApi.devolver(termo.id);
      toast.success("Devolução registrada.");
      setModalDevolucao(false);
      refetchTermo();
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao registrar devolução."));
    } finally {
      setDevolvendo(false);
    }
  }, [termo, toast, refetchTermo]);

  const erroAtual = erroPermissoes || erroEscopoCoord || erroTermo;
  const loadingDados =
    authLoading ||
    loadingPermissoes ||
    (podeListar &&
      idValido &&
      ((isCoordenador && loadingEscopoCoord) || (prontoParaBuscar && loadingTermo)));

  if (!authLoading && !loadingPermissoes && !podeListar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Termo de Entrega"
          description="Detalhes do termo de entrega"
          actions={<LinkButton href="/estoque" variant="secondary">Voltar ao estoque</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar termos de entrega.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (loadingDados) {
    return <div className="py-16 text-center text-sm text-zinc-400">Carregando…</div>;
  }

  if (erroAtual) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Termo de Entrega"
          description="Detalhes do termo de entrega"
          actions={<LinkButton href="/estoque/termos" variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-4 border-red-200 bg-red-50">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar termo: {erroAtual}</span>
            </div>
            <Button
              variant="secondary"
              onClick={refetchTudo}
              className="flex items-center gap-1.5 text-xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tentar novamente</span>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (naoEncontrado || !termo) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Termo não encontrado"
          description="O termo informado não existe ou foi removido."
          actions={<LinkButton href="/estoque/termos" variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-zinc-600">
            <AlertCircle className="h-4 w-4 shrink-0 text-zinc-400" />
            <span>Não foi possível localizar os dados deste termo.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (!nucleoAutorizadoCoord) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Termo de Entrega"
          description="Detalhes do termo de entrega"
          actions={<LinkButton href="/estoque/termos" variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Este termo pertence a um núcleo não vinculado ao seu perfil de coordenação.</span>
          </div>
        </Card>
      </div>
    );
  }

  const podeDevolver =
    podeEditar &&
    (termo.status === "pendente" ||
      termo.status === "entregue" ||
      termo.status === "atrasado");

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Termo de Entrega"
        description={`Entrega em ${formatarData(termo.dataEntrega, true)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button
              variant="secondary"
              onClick={() => window.print()}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir</span>
            </Button>
            <LinkButton href="/estoque/termos" variant="secondary">
              Voltar
            </LinkButton>
            {podeDevolver && (
              <button
                type="button"
                onClick={() => setModalDevolucao(true)}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors cursor-pointer"
              >
                Registrar devolução
              </button>
            )}
          </div>
        }
      />

      <Card>
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5 text-sm">
          <div>
            <p className="text-xs text-zinc-400 mb-1">Status</p>
            <Badge tone={statusTone[termo.status] ?? "zinc"}>
              {statusLabel[termo.status] ?? termo.status}
            </Badge>
          </div>
          <div>
            <p className="text-xs text-zinc-400 mb-1">Material</p>
            <p className="font-medium text-zinc-800">
              {termo.movimentacao?.material?.nome ?? "—"}
              {termo.movimentacao?.quantidade !== undefined && (
                <span className="text-xs font-normal text-zinc-500 ml-1">
                  ({termo.movimentacao.quantidade}{" "}
                  {termo.movimentacao.material?.unidadeMedida ?? ""})
                </span>
              )}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400 mb-1">Núcleo</p>
            <p className="font-medium text-zinc-800">
              {termo.movimentacao?.nucleo?.identificacao ?? "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400 mb-1">Recebedor</p>
            <p className="font-medium text-zinc-800">
              {termo.recebedorNome ?? termo.recebedorId}
            </p>
            <p className="text-xs text-zinc-400">
              {termo.recebedorTipo === "funcionario" ? "Funcionário" : "Beneficiário"}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400 mb-1">Entregue por</p>
            <p className="font-medium text-zinc-800">{termo.entregador?.nome ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-400 mb-1">Data de entrega</p>
            <p className="font-medium text-zinc-800">
              {formatarData(termo.dataEntrega, true)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400 mb-1">Devolução prevista</p>
            <p className="font-medium text-zinc-800">
              {termo.dataDevolucaoPrev ? formatarData(termo.dataDevolucaoPrev) : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-400 mb-1">Devolução realizada</p>
            <p
              className={`font-medium ${
                termo.dataDevolucaoReal ? "text-green-700" : "text-zinc-400"
              }`}
            >
              {termo.dataDevolucaoReal ? formatarData(termo.dataDevolucaoReal, true) : "—"}
            </p>
          </div>
          {termo.observacoes && (
            <div className="sm:col-span-2 md:col-span-3">
              <p className="text-xs text-zinc-400 mb-1">Observações</p>
              <p className="text-zinc-700">{termo.observacoes}</p>
            </div>
          )}
          {termo.assinaturaUrl && (
            <div className="sm:col-span-2 md:col-span-3">
              <p className="text-xs text-zinc-400 mb-2">Assinatura</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={termo.assinaturaUrl}
                alt="Assinatura"
                className="max-h-32 rounded-lg border border-zinc-200"
              />
            </div>
          )}
        </div>
      </Card>

      {modalDevolucao && podeDevolver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shrink-0">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Registrar Devolução</h3>
                <p className="text-xs text-zinc-500">
                  A devolução será registrada com data e hora atuais.
                </p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Confirmar devolução do termo de{" "}
              <strong>{termo.recebedorNome ?? "recebedor"}</strong>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalDevolucao(false)}
                disabled={devolvendo}
                className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarDevolucao}
                disabled={devolvendo}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {devolvendo ? "Registrando…" : "Confirmar Devolução"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
