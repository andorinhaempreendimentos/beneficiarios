"use client";

import Link from "next/link";
import { useCallback, useMemo } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  FileText,
  Package,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import {
  estoqueNucleosApi,
  materiaisApi,
  movimentacoesEstoqueApi,
  nucleosApi,
  termosEntregaApi,
  type EstoqueNucleoApi,
  type MaterialApi,
  type MovimentacaoEstoqueApi,
  type NucleoApi,
  type Paginated,
  type TermoEntregaApi,
} from "@/lib/api/services";
import { baixarCsv, getMensagemErro } from "@/lib/utils";

type PermissoesEstoque = {
  estoqueListar: boolean;
  materiaisListar: boolean;
  materiaisCriar: boolean;
  movimentacoesListar: boolean;
  movimentacoesCriar: boolean;
  termosListar: boolean;
  termosCriar: boolean;
};

const PERMISSOES_VAZIAS: PermissoesEstoque = {
  estoqueListar: false,
  materiaisListar: false,
  materiaisCriar: false,
  movimentacoesListar: false,
  movimentacoesCriar: false,
  termosListar: false,
  termosCriar: false,
};

async function comMensagemErro<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new Error(getMensagemErro(err));
  }
}

function nucleoBateFiltroGlobal(
  n: NucleoApi,
  filtros: {
    objetoId: string;
    estado: string;
    cidade: string;
    organizacaoId: string;
    nucleoIdGlobal: string;
  },
): boolean {
  const objId = n.organizacao?.objetoId;
  const uf = n.estado || n.organizacao?.estado;
  const cid = n.cidade || n.organizacao?.cidade;
  if (filtros.objetoId !== "Todos" && objId !== filtros.objetoId) return false;
  if (filtros.estado !== "Todos" && uf !== filtros.estado) return false;
  if (filtros.cidade !== "Todas" && cid !== filtros.cidade) return false;
  if (filtros.organizacaoId !== "Todas" && n.organizacaoId !== filtros.organizacaoId) return false;
  if (filtros.nucleoIdGlobal !== "Todos" && n.id !== filtros.nucleoIdGlobal) return false;
  return true;
}

export default function EstoquePage() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const isCoordenador = Boolean(user?.isCoordenador);

  const {
    objetoId,
    estado,
    cidade,
    organizacaoId,
    nucleoId: filtroNucleoGlobal,
  } = useLocationFilter();

  const {
    data: permissoesData,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<PermissoesEstoque>(
    async () => {
      if (authLoading || !userId) return PERMISSOES_VAZIAS;
      const sb = createClient();
      const [
        resEstoque,
        resMatListar,
        resMatCriar,
        resMovListar,
        resMovCriar,
        resTermosListar,
        resTermosCriar,
      ] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "estoque", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "materiais", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "materiais", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "movimentacoes", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "movimentacoes", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "termos", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "termos", p_acao: "criar" }),
      ]);
      const erroRpc = [
        resEstoque.error,
        resMatListar.error,
        resMatCriar.error,
        resMovListar.error,
        resMovCriar.error,
        resTermosListar.error,
        resTermosCriar.error,
      ].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));

      return {
        estoqueListar: Boolean(resEstoque.data),
        materiaisListar: Boolean(resMatListar.data),
        materiaisCriar: Boolean(resMatCriar.data),
        movimentacoesListar: Boolean(resMovListar.data),
        movimentacoesCriar: Boolean(resMovCriar.data),
        termosListar: Boolean(resTermosListar.data),
        termosCriar: Boolean(resTermosCriar.data),
      };
    },
    [authLoading, userId],
  );

  const perms = permissoesData ?? PERMISSOES_VAZIAS;
  const podeVerEstoque = !authLoading && !loadingPermissoes && perms.estoqueListar;
  const podeListarMateriais = podeVerEstoque && perms.materiaisListar;
  const podeCriarMaterial = podeVerEstoque && perms.materiaisCriar;
  const podeListarMovimentacoes = podeVerEstoque && perms.movimentacoesListar;
  const podeCriarMovimentacao = podeVerEstoque && perms.movimentacoesCriar;
  const podeListarTermos = podeVerEstoque && perms.termosListar;
  const podeCriarTermo = podeVerEstoque && perms.termosCriar;

  const {
    data: nucleosBase,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (!podeVerEstoque) return [];
      return comMensagemErro(async () => {
        if (isCoordenador) return coordenadoresApi.getMeusNucleos();
        const res = await nucleosApi.list({ limit: 500 });
        return res.data;
      });
    },
    [podeVerEstoque, isCoordenador, userId],
  );

  const temFiltroGlobal =
    objetoId !== "Todos" ||
    estado !== "Todos" ||
    cidade !== "Todas" ||
    organizacaoId !== "Todas" ||
    filtroNucleoGlobal !== "Todos";

  const prontoParaBuscar = podeVerEstoque && !loadingNucleos && !erroNucleos;

  const nucleoIdsEfetivos = useMemo<string[] | undefined>(() => {
    if (!prontoParaBuscar) return undefined;
    if (!isCoordenador && !temFiltroGlobal) return undefined;
    const filtrados = (nucleosBase ?? []).filter((n) =>
      nucleoBateFiltroGlobal(n, {
        objetoId,
        estado,
        cidade,
        organizacaoId,
        nucleoIdGlobal: filtroNucleoGlobal,
      }),
    );
    return filtrados.map((n) => n.id);
  }, [
    prontoParaBuscar,
    isCoordenador,
    temFiltroGlobal,
    nucleosBase,
    objetoId,
    estado,
    cidade,
    organizacaoId,
    filtroNucleoGlobal,
  ]);

  const nucleoIdsKey = nucleoIdsEfetivos === undefined ? "*" : nucleoIdsEfetivos.join(",");

  const {
    data: alertas,
    loading: loadingAlertas,
    error: erroAlertas,
    refetch: refetchAlertas,
  } = useQuery<EstoqueNucleoApi[]>(
    () => {
      if (!prontoParaBuscar) return Promise.resolve([]);
      return comMensagemErro(() => estoqueNucleosApi.listAlertas({ nucleoIds: nucleoIdsEfetivos }));
    },
    [prontoParaBuscar, nucleoIdsKey],
  );

  const {
    data: materiais,
    loading: loadingMateriais,
    error: erroMateriais,
    refetch: refetchMateriais,
  } = useQuery<Paginated<MaterialApi>>(
    () => {
      if (!prontoParaBuscar || !podeListarMateriais) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: 1 });
      }
      return comMensagemErro(() => materiaisApi.list({ limit: 1 }));
    },
    [prontoParaBuscar, podeListarMateriais],
  );

  const {
    data: movimentacoes,
    loading: loadingMovimentacoes,
    error: erroMovimentacoes,
    refetch: refetchMovimentacoes,
  } = useQuery<Paginated<MovimentacaoEstoqueApi>>(
    () => {
      if (!prontoParaBuscar || !podeListarMovimentacoes) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: 1 });
      }
      return comMensagemErro(() =>
        movimentacoesEstoqueApi.list({ limit: 1, nucleoIds: nucleoIdsEfetivos }),
      );
    },
    [prontoParaBuscar, podeListarMovimentacoes, nucleoIdsKey],
  );

  const {
    data: termos,
    loading: loadingTermos,
    error: erroTermos,
    refetch: refetchTermos,
  } = useQuery<Paginated<TermoEntregaApi>>(
    () => {
      if (!prontoParaBuscar || !podeListarTermos) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: 1 });
      }
      return comMensagemErro(() =>
        termosEntregaApi.list({ limit: 1, nucleoIds: nucleoIdsEfetivos }),
      );
    },
    [prontoParaBuscar, podeListarTermos, nucleoIdsKey],
  );

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroNucleos) refetchNucleos();
    refetchAlertas();
    refetchMateriais();
    refetchMovimentacoes();
    refetchTermos();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroNucleos,
    refetchNucleos,
    refetchAlertas,
    refetchMateriais,
    refetchMovimentacoes,
    refetchTermos,
  ]);

  const exportarAlertasCsv = useCallback(() => {
    const lista = alertas ?? [];
    if (lista.length === 0) return;
    baixarCsv(
      "alertas-estoque.csv",
      ["Material", "Unidade", "Núcleo", "Quantidade Atual", "Estoque Mínimo"],
      lista.map((item) => [
        item.material?.nome ?? item.materialId,
        item.material?.unidadeMedida ?? "",
        item.nucleo?.identificacao ?? item.nucleoId,
        item.quantidadeAtual,
        item.material?.estoqueMinimo ?? 0,
      ]),
    );
  }, [alertas]);

  const erroAtual =
    erroPermissoes ||
    erroNucleos ||
    erroAlertas ||
    erroMateriais ||
    erroMovimentacoes ||
    erroTermos;

  const loadingDados =
    authLoading ||
    loadingPermissoes ||
    (podeVerEstoque &&
      (loadingNucleos ||
        loadingAlertas ||
        (podeListarMateriais && loadingMateriais) ||
        (podeListarMovimentacoes && loadingMovimentacoes) ||
        (podeListarTermos && loadingTermos)));

  if (!authLoading && !loadingPermissoes && !podeVerEstoque && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Estoque"
          description="Controle de materiais consumíveis por núcleo"
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar o estoque.</span>
          </div>
        </Card>
      </div>
    );
  }

  const alertasLista = alertas ?? [];
  const totalMateriais = materiais?.total ?? 0;
  const totalMovimentacoes = movimentacoes?.total ?? 0;
  const totalTermos = termos?.total ?? 0;
  const totalAlertas = alertasLista.length;
  const temEscopoRestrito = isCoordenador || temFiltroGlobal;

  const cards = [
    podeListarMateriais
      ? {
          href: "/estoque/materiais",
          icon: Package,
          label: "Materiais",
          valor: loadingDados ? "—" : totalMateriais,
          descricao: "cadastrados",
          cor: "text-sky-600",
          bg: "bg-sky-50",
        }
      : null,
    podeListarMovimentacoes
      ? {
          href: "/estoque/movimentacoes",
          icon: ArrowRightLeft,
          label: "Movimentações",
          valor: loadingDados ? "—" : totalMovimentacoes,
          descricao: temEscopoRestrito ? "no filtro selecionado" : "registradas",
          cor: "text-violet-600",
          bg: "bg-violet-50",
        }
      : null,
    podeListarTermos
      ? {
          href: "/estoque/termos",
          icon: FileText,
          label: "Termos de Entrega",
          valor: loadingDados ? "—" : totalTermos,
          descricao: temEscopoRestrito ? "no filtro selecionado" : "registrados",
          cor: "text-amber-600",
          bg: "bg-amber-50",
        }
      : null,
    {
      href: "/estoque/nucleos",
      icon: AlertTriangle,
      label: "Alertas de Estoque",
      valor: loadingDados ? "—" : totalAlertas,
      descricao: totalAlertas === 1 ? "item abaixo do mínimo" : "itens abaixo do mínimo",
      cor: totalAlertas > 0 ? "text-red-600" : "text-green-600",
      bg: totalAlertas > 0 ? "bg-red-50" : "bg-green-50",
    },
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  const gridColsCards =
    cards.length === 1
      ? "grid-cols-1"
      : cards.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : cards.length === 3
          ? "grid-cols-1 sm:grid-cols-3"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  const acoesRapidas = [
    { href: "/estoque/materiais/novo", label: "Cadastrar Material", permitido: podeCriarMaterial },
    {
      href: "/estoque/movimentacoes/nova",
      label: "Registrar Movimentação",
      permitido: podeCriarMovimentacao,
    },
    { href: "/estoque/termos/novo", label: "Novo Termo de Entrega", permitido: podeCriarTermo },
    { href: "/estoque/nucleos", label: "Ver Estoque por Núcleo", permitido: podeVerEstoque },
    {
      href: "/estoque/movimentacoes",
      label: "Histórico de Movimentações",
      permitido: podeListarMovimentacoes,
    },
    { href: "/estoque/termos", label: "Termos Pendentes", permitido: podeListarTermos },
  ].filter((a) => a.permitido);

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Estoque"
        description="Controle de materiais consumíveis por núcleo"
        actions={
          <Button
            variant="secondary"
            onClick={refetchTudo}
            disabled={loadingDados}
            className="flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Atualizar</span>
          </Button>
        }
      />

      {erroAtual && (
        <Card className="p-4 border-red-200 bg-red-50">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar painel de estoque: {erroAtual}</span>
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
      )}

      {/* Cards de resumo */}
      <div className={`grid ${gridColsCards} gap-4`}>
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.href}
              href={c.href}
              className="group block rounded-2xl border border-zinc-200 bg-white p-5 hover:border-zinc-300 hover:shadow-sm transition-all"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-zinc-500">{c.label}</span>
                <div className={`${c.bg} p-2 rounded-xl`}>
                  <Icon className={`h-4 w-4 ${c.cor}`} />
                </div>
              </div>
              <div className={`text-3xl font-bold tabular-nums ${c.cor}`}>{c.valor}</div>
              <div className="text-xs text-zinc-400 mt-1">{c.descricao}</div>
            </Link>
          );
        })}
      </div>

      {/* Alertas */}
      {loadingDados ? (
        <Card className="px-5 py-8 text-center text-sm text-zinc-400">
          Carregando alertas de estoque…
        </Card>
      ) : (
        !erroAtual &&
        (totalAlertas > 0 ? (
          <Card>
            <div className="px-5 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-500" />
                <h2 className="text-sm font-semibold text-zinc-800">Alertas de Estoque Baixo</h2>
                <Badge tone="red">{totalAlertas}</Badge>
              </div>
              <Button
                variant="secondary"
                onClick={exportarAlertasCsv}
                className="flex items-center gap-1.5 text-xs cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exportar alertas (CSV)</span>
              </Button>
            </div>
            <div className="divide-y divide-zinc-100">
              {alertasLista.map((item) => (
                <div
                  key={`${item.materialId}-${item.nucleoId}`}
                  className="px-5 py-3 flex items-center justify-between"
                >
                  <div>
                    <span className="text-sm font-medium text-zinc-800">
                      {item.material?.nome ?? item.materialId}
                    </span>
                    {item.nucleo && (
                      <span className="text-xs text-zinc-400 ml-2">
                        · {item.nucleo.identificacao}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-zinc-500">
                      Atual: <strong className="text-red-600">{item.quantidadeAtual}</strong>
                      {item.material && (
                        <span className="text-zinc-400">
                          {" "}/ mín. {item.material.estoqueMinimo}
                        </span>
                      )}
                    </span>
                    <Link
                      href={`/estoque/nucleos/${item.nucleoId}`}
                      className="text-xs font-semibold text-sky-600 hover:underline"
                    >
                      Ver núcleo
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <Card className="p-5">
            <div className="flex items-center gap-2 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                {temEscopoRestrito && (nucleoIdsEfetivos?.length ?? 0) === 0
                  ? "Nenhum núcleo corresponde ao filtro ou vínculo atual."
                  : "Nenhum material abaixo do estoque mínimo."}
              </span>
            </div>
          </Card>
        ))
      )}

      {/* Ações rápidas */}
      {acoesRapidas.length > 0 && (
        <Card>
          <div className="px-5 py-4 border-b border-zinc-100">
            <h2 className="text-sm font-semibold text-zinc-800">Ações Rápidas</h2>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {acoesRapidas.map((a) => (
              <Link
                key={a.href}
                href={a.href}
                className="flex items-center gap-2 rounded-xl border border-zinc-200 px-4 py-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50 hover:border-zinc-300 transition-all"
              >
                {a.label}
              </Link>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
