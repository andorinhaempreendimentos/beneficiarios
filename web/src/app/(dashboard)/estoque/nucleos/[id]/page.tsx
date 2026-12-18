"use client";

import { useParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Package,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  Badge,
  Button,
  Card,
  Field,
  FilterBar,
  Input,
  LinkButton,
  PageHeader,
  Select,
  StatCard,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import {
  estoqueNucleosApi,
  nucleosApi,
  type EstoqueNucleoApi,
  type NucleoApi,
} from "@/lib/api/services";
import { baixarCsv, getMensagemErro, isErroNaoEncontrado } from "@/lib/utils";

type NivelKey = "baixo" | "atencao" | "ok" | "inativo" | "sem_material";
type NivelTone = "red" | "amber" | "green" | "zinc";
type NivelFiltro = "" | "baixo" | "atencao" | "ok" | "inativo";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolverNivel(item: EstoqueNucleoApi): {
  key: NivelKey;
  tone: NivelTone;
  label: string;
} {
  if (!item.material) return { key: "sem_material", tone: "zinc", label: "—" };
  if (!item.material.ativo) return { key: "inativo", tone: "zinc", label: "Inativo" };
  if (item.quantidadeAtual < item.material.estoqueMinimo) {
    return { key: "baixo", tone: "red", label: "Baixo" };
  }
  if (
    item.material.estoqueMinimo > 0 &&
    item.quantidadeAtual < item.material.estoqueMinimo * 1.5
  ) {
    return { key: "atencao", tone: "amber", label: "Atenção" };
  }
  return { key: "ok", tone: "green", label: "OK" };
}

async function comMensagemErro<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new Error(getMensagemErro(err));
  }
}

export default function EstoqueNucleoPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const isCoordenador = Boolean(user?.isCoordenador);
  const idValido = typeof id === "string" && UUID_REGEX.test(id);

  const [busca, setBusca] = useState("");
  const [nivelFiltro, setNivelFiltro] = useState<NivelFiltro>("");

  const {
    data: permissoes,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<{ estoqueListar: boolean; movimentacoesCriar: boolean }>(
    async () => {
      if (authLoading || !userId) {
        return { estoqueListar: false, movimentacoesCriar: false };
      }
      const sb = createClient();
      const [resListar, resCriarMov] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "estoque", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "movimentacoes", p_acao: "criar" }),
      ]);
      const erroRpc = [resListar.error, resCriarMov.error].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        estoqueListar: Boolean(resListar.data),
        movimentacoesCriar: Boolean(resCriarMov.data),
      };
    },
    [authLoading, userId],
  );

  const podeVerEstoque = !authLoading && !loadingPermissoes && Boolean(permissoes?.estoqueListar);
  const podeCriarMovimentacao =
    podeVerEstoque && Boolean(permissoes?.movimentacoesCriar);

  const {
    data: meusNucleos,
    loading: loadingEscopoCoord,
    error: erroEscopoCoord,
    refetch: refetchEscopoCoord,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (!podeVerEstoque || !isCoordenador) return [];
      return comMensagemErro(() => coordenadoresApi.getMeusNucleos());
    },
    [podeVerEstoque, isCoordenador, userId],
  );

  const nucleoAutorizadoCoord =
    !isCoordenador || (meusNucleos ?? []).some((n) => n.id === id);

  const prontoParaCarregarDados =
    podeVerEstoque &&
    idValido &&
    (!isCoordenador || (!loadingEscopoCoord && !erroEscopoCoord && nucleoAutorizadoCoord));

  const {
    data: nucleoResultado,
    loading: loadingNucleo,
    error: erroNucleo,
    refetch: refetchNucleo,
  } = useQuery<{ nucleo: NucleoApi | null; naoEncontrado: boolean }>(
    async () => {
      if (!prontoParaCarregarDados) return { nucleo: null, naoEncontrado: false };
      try {
        const res = await nucleosApi.list({ nucleoId: id, limit: 1 });
        const encontrado = res.data[0] ?? null;
        return { nucleo: encontrado, naoEncontrado: !encontrado };
      } catch (err) {
        if (isErroNaoEncontrado(err)) return { nucleo: null, naoEncontrado: true };
        throw new Error(getMensagemErro(err));
      }
    },
    [prontoParaCarregarDados, id],
  );

  const nucleo = nucleoResultado?.nucleo ?? null;
  const naoEncontrado = !idValido || Boolean(nucleoResultado?.naoEncontrado);

  const {
    data: estoque,
    loading: loadingEstoque,
    error: erroEstoque,
    refetch: refetchEstoque,
  } = useQuery<EstoqueNucleoApi[]>(
    () => {
      if (!prontoParaCarregarDados) return Promise.resolve([]);
      return comMensagemErro(() => estoqueNucleosApi.listByNucleo(id));
    },
    [prontoParaCarregarDados, id],
  );

  const itens = useMemo(() => estoque ?? [], [estoque]);

  const resumo = useMemo(() => {
    let baixo = 0;
    let atencao = 0;
    let ok = 0;
    for (const item of itens) {
      const nivel = resolverNivel(item);
      if (nivel.key === "baixo") baixo += 1;
      else if (nivel.key === "atencao") atencao += 1;
      else if (nivel.key === "ok") ok += 1;
    }
    return { total: itens.length, baixo, atencao, ok };
  }, [itens]);

  const itensFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return itens.filter((item) => {
      const nivel = resolverNivel(item);
      if (nivelFiltro && nivel.key !== nivelFiltro) return false;
      if (termo) {
        const alvo = `${item.material?.nome ?? ""} ${item.material?.categoria ?? ""} ${item.localizacao ?? ""}`.toLowerCase();
        if (!alvo.includes(termo)) return false;
      }
      return true;
    });
  }, [itens, busca, nivelFiltro]);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroEscopoCoord) refetchEscopoCoord();
    if (erroNucleo) refetchNucleo();
    refetchEstoque();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroEscopoCoord,
    refetchEscopoCoord,
    erroNucleo,
    refetchNucleo,
    refetchEstoque,
  ]);

  const exportarCsv = useCallback(() => {
    if (itensFiltrados.length === 0) return;
    const slug = (nucleo?.identificacao ?? id)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    baixarCsv(
      `estoque-nucleo-${slug || "detalhe"}.csv`,
      ["Material", "Categoria", "Quantidade Atual", "Unidade", "Estoque Mínimo", "Nível", "Localização"],
      itensFiltrados.map((item) => {
        const nivel = resolverNivel(item);
        return [
          item.material?.nome ?? item.materialId,
          item.material?.categoria ?? "",
          item.quantidadeAtual,
          item.material?.unidadeMedida ?? "",
          item.material?.estoqueMinimo ?? 0,
          nivel.label,
          item.localizacao ?? "",
        ];
      }),
    );
  }, [itensFiltrados, nucleo?.identificacao, id]);

  const erroAtual = erroPermissoes || erroEscopoCoord || erroNucleo || erroEstoque;
  const loadingDados =
    authLoading ||
    loadingPermissoes ||
    (podeVerEstoque &&
      idValido &&
      ((isCoordenador && loadingEscopoCoord) ||
        (prontoParaCarregarDados && (loadingNucleo || loadingEstoque))));

  if (!authLoading && !loadingPermissoes && !podeVerEstoque && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Estoque do Núcleo"
          description="Materiais disponíveis neste núcleo"
          actions={<LinkButton href="/estoque" variant="secondary">Voltar ao estoque</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar estoque de núcleos.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (
    podeVerEstoque &&
    isCoordenador &&
    !loadingEscopoCoord &&
    !erroEscopoCoord &&
    !nucleoAutorizadoCoord
  ) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Estoque do Núcleo"
          description="Materiais disponíveis neste núcleo"
          actions={<LinkButton href="/estoque/nucleos" variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Este núcleo não está vinculado ao seu perfil de coordenação.</span>
          </div>
        </Card>
      </div>
    );
  }

  if (!loadingDados && !erroAtual && podeVerEstoque && naoEncontrado) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Núcleo não encontrado"
          description="O núcleo informado não existe ou foi removido."
          actions={<LinkButton href="/estoque/nucleos" variant="secondary">Voltar</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-zinc-600">
            <AlertCircle className="h-4 w-4 shrink-0 text-zinc-400" />
            <span>Não foi possível localizar os dados deste núcleo.</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title={nucleo?.identificacao ?? "Estoque do Núcleo"}
        description="Materiais disponíveis neste núcleo"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={refetchTudo}
              disabled={loadingDados}
              className="flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Atualizar</span>
            </Button>
            <Button
              variant="secondary"
              onClick={exportarCsv}
              disabled={loadingDados || Boolean(erroAtual) || itensFiltrados.length === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Exportar (CSV)</span>
            </Button>
            <LinkButton href="/estoque/nucleos" variant="secondary">
              Voltar
            </LinkButton>
            {podeCriarMovimentacao && (
              <LinkButton href={`/estoque/movimentacoes/nova?nucleoId=${id}`}>
                Registrar movimentação
              </LinkButton>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total de itens"
          value={loadingDados ? "—" : resumo.total}
          tone="sky"
          icon={Package}
        />
        <StatCard
          label="Abaixo do mínimo"
          value={loadingDados ? "—" : resumo.baixo}
          tone={resumo.baixo > 0 ? "red" : "green"}
          icon={AlertTriangle}
        />
        <StatCard
          label="Em atenção"
          value={loadingDados ? "—" : resumo.atencao}
          tone="zinc"
          icon={AlertCircle}
        />
        <StatCard
          label="Estoque OK"
          value={loadingDados ? "—" : resumo.ok}
          tone="green"
          icon={CheckCircle2}
        />
      </div>

      <FilterBar
        gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
        onClear={
          busca || nivelFiltro
            ? () => {
                setBusca("");
                setNivelFiltro("");
              }
            : undefined
        }
      >
        <Field label="Buscar material">
          <Input
            placeholder="Nome, categoria ou localização…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </Field>
        <Field label="Nível de estoque">
          <Select
            value={nivelFiltro}
            onChange={(e) => setNivelFiltro(e.target.value as NivelFiltro)}
          >
            <option value="">Todos</option>
            <option value="baixo">Abaixo do mínimo</option>
            <option value="atencao">Atenção</option>
            <option value="ok">OK</option>
            <option value="inativo">Inativo</option>
          </Select>
        </Field>
      </FilterBar>

      <Card>
        {erroAtual && (
          <div className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar estoque do núcleo: {erroAtual}</span>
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
        )}

        {loadingDados && (
          <div className="px-5 py-8 text-center text-sm text-zinc-400">Carregando…</div>
        )}

        {!loadingDados && !erroAtual && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 bg-zinc-50/50">
                  <th className="px-5 py-3">Material</th>
                  <th className="px-5 py-3">Categoria</th>
                  <th className="px-5 py-3">Qtd Atual</th>
                  <th className="px-5 py-3">Est. Mínimo</th>
                  <th className="px-5 py-3">Nível</th>
                  <th className="px-5 py-3">Localização</th>
                </tr>
              </thead>
              <tbody>
                {itensFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-sm text-zinc-400">
                      {itens.length === 0
                        ? "Nenhum material registrado neste núcleo."
                        : "Nenhum material encontrado para os filtros aplicados."}
                    </td>
                  </tr>
                ) : (
                  itensFiltrados.map((item) => {
                    const nivel = resolverNivel(item);
                    const emAlerta = nivel.key === "baixo";
                    return (
                      <tr
                        key={`${item.materialId}-${item.nucleoId}`}
                        className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                      >
                        <td className="px-5 py-3 font-medium text-zinc-800">
                          {item.material?.nome ?? item.materialId}
                        </td>
                        <td className="px-5 py-3 text-zinc-500">
                          {item.material?.categoria ?? "—"}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`font-bold tabular-nums ${
                              emAlerta ? "text-red-600" : "text-zinc-800"
                            }`}
                          >
                            {item.quantidadeAtual}
                          </span>
                          <span className="text-xs text-zinc-400 ml-1">
                            {item.material?.unidadeMedida}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-zinc-500">
                          {item.material?.estoqueMinimo ?? "—"}
                        </td>
                        <td className="px-5 py-3">
                          <Badge tone={nivel.tone}>{nivel.label}</Badge>
                        </td>
                        <td className="px-5 py-3 text-zinc-500">
                          {item.localizacao ?? "—"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
