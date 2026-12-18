"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  Package,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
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
import { baixarCsv, getMensagemErro } from "@/lib/utils";

type SituacaoFiltro = "" | "alerta" | "ok" | "vazio";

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

function contarAlertasAtivos(itens: EstoqueNucleoApi[]): number {
  return itens.filter(
    (e) => e.material && e.material.ativo && e.quantidadeAtual < e.material.estoqueMinimo,
  ).length;
}

export default function EstoqueNucleosPage() {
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

  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<SituacaoFiltro>("");

  const {
    data: podeVerEstoque,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<boolean>(
    async () => {
      if (authLoading || !userId) return false;
      const sb = createClient();
      const { data, error } = await sb.rpc("has_permissao", {
        p_modulo: "estoque",
        p_acao: "listar",
      });
      if (error) throw new Error(getMensagemErro(error));
      return Boolean(data);
    },
    [authLoading, userId],
  );

  const permissaoLiberada = !authLoading && !loadingPermissoes && Boolean(podeVerEstoque);

  const {
    data: nucleosBase,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (!permissaoLiberada) return [];
      return comMensagemErro(async () => {
        if (isCoordenador) return coordenadoresApi.getMeusNucleos();
        const res = await nucleosApi.list({ limit: 500 });
        return res.data;
      });
    },
    [permissaoLiberada, isCoordenador, userId],
  );

  const temFiltroGlobal =
    objetoId !== "Todos" ||
    estado !== "Todos" ||
    cidade !== "Todas" ||
    organizacaoId !== "Todas" ||
    filtroNucleoGlobal !== "Todos";

  const prontoParaBuscar = permissaoLiberada && !loadingNucleos && !erroNucleos;

  const nucleosEscopo = useMemo<NucleoApi[]>(() => {
    if (!prontoParaBuscar) return [];
    return (nucleosBase ?? [])
      .filter((n) =>
        nucleoBateFiltroGlobal(n, {
          objetoId,
          estado,
          cidade,
          organizacaoId,
          nucleoIdGlobal: filtroNucleoGlobal,
        }),
      )
      .slice()
      .sort((a, b) => (a.identificacao || "").localeCompare(b.identificacao || "", "pt-BR"));
  }, [
    prontoParaBuscar,
    nucleosBase,
    objetoId,
    estado,
    cidade,
    organizacaoId,
    filtroNucleoGlobal,
  ]);

  const nucleoIdsEfetivos = useMemo<string[] | undefined>(() => {
    if (!prontoParaBuscar) return undefined;
    if (!isCoordenador && !temFiltroGlobal) return undefined;
    return nucleosEscopo.map((n) => n.id);
  }, [prontoParaBuscar, isCoordenador, temFiltroGlobal, nucleosEscopo]);

  const nucleoIdsKey = nucleoIdsEfetivos === undefined ? "*" : nucleoIdsEfetivos.join(",");

  const {
    data: estoqueLista,
    loading: loadingEstoque,
    error: erroEstoque,
    refetch: refetchEstoque,
  } = useQuery<EstoqueNucleoApi[]>(
    () => {
      if (!prontoParaBuscar) return Promise.resolve([]);
      return comMensagemErro(() => estoqueNucleosApi.list({ nucleoIds: nucleoIdsEfetivos }));
    },
    [prontoParaBuscar, nucleoIdsKey],
  );

  const estoquePorNucleo = useMemo(() => {
    const map = new Map<string, EstoqueNucleoApi[]>();
    for (const item of estoqueLista ?? []) {
      const arr = map.get(item.nucleoId) ?? [];
      arr.push(item);
      map.set(item.nucleoId, arr);
    }
    return map;
  }, [estoqueLista]);

  const resumo = useMemo(() => {
    let comAlerta = 0;
    let totalAlertas = 0;
    let totalItens = 0;
    for (const n of nucleosEscopo) {
      const itens = estoquePorNucleo.get(n.id) ?? [];
      const qtdAlertas = contarAlertasAtivos(itens);
      totalItens += itens.length;
      totalAlertas += qtdAlertas;
      if (qtdAlertas > 0) comAlerta += 1;
    }
    return {
      totalNucleos: nucleosEscopo.length,
      comAlerta,
      totalAlertas,
      totalItens,
    };
  }, [nucleosEscopo, estoquePorNucleo]);

  const nucleosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return nucleosEscopo.filter((n) => {
      const itens = estoquePorNucleo.get(n.id) ?? [];
      const qtdAlertas = contarAlertasAtivos(itens);

      if (situacao === "alerta" && qtdAlertas === 0) return false;
      if (situacao === "ok" && (qtdAlertas > 0 || itens.length === 0)) return false;
      if (situacao === "vazio" && itens.length > 0) return false;

      if (termo) {
        const alvo = `${n.identificacao ?? ""} ${n.nomeLocal ?? ""} ${n.cidade ?? ""}`.toLowerCase();
        if (!alvo.includes(termo)) return false;
      }
      return true;
    });
  }, [nucleosEscopo, estoquePorNucleo, busca, situacao]);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroNucleos) refetchNucleos();
    refetchEstoque();
  }, [erroPermissoes, refetchPermissoes, erroNucleos, refetchNucleos, refetchEstoque]);

  const exportarCsv = useCallback(() => {
    if (nucleosFiltrados.length === 0) return;
    baixarCsv(
      "estoque-por-nucleo.csv",
      ["Núcleo", "Cidade", "UF", "Itens em Estoque", "Alertas Ativos", "Situação"],
      nucleosFiltrados.map((n) => {
        const itens = estoquePorNucleo.get(n.id) ?? [];
        const alertas = contarAlertasAtivos(itens);
        const statusTxt = alertas > 0 ? "Estoque baixo" : itens.length === 0 ? "Sem itens" : "OK";
        return [
          n.identificacao,
          n.cidade ?? "",
          n.estado ?? "",
          itens.length,
          alertas,
          statusTxt,
        ];
      }),
    );
  }, [nucleosFiltrados, estoquePorNucleo]);

  const erroAtual = erroPermissoes || erroNucleos || erroEstoque;
  const loadingDados =
    authLoading ||
    loadingPermissoes ||
    (permissaoLiberada && (loadingNucleos || loadingEstoque));

  if (!authLoading && !loadingPermissoes && !podeVerEstoque && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Estoque por Núcleo"
          description="Visão geral de materiais disponíveis em cada núcleo"
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar o estoque por núcleo.</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Estoque por Núcleo"
        description="Visão geral de materiais disponíveis em cada núcleo"
        actions={
          <div className="flex flex-wrap items-center gap-2">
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
              disabled={loadingDados || Boolean(erroAtual) || nucleosFiltrados.length === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Exportar (CSV)</span>
            </Button>
            <LinkButton href="/estoque" variant="secondary">
              Voltar ao estoque
            </LinkButton>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Núcleos no escopo"
          value={loadingDados ? "—" : resumo.totalNucleos}
          tone="sky"
          icon={Building2}
        />
        <StatCard
          label="Núcleos com alerta"
          value={loadingDados ? "—" : resumo.comAlerta}
          tone={resumo.comAlerta > 0 ? "red" : "green"}
          icon={AlertTriangle}
        />
        <StatCard
          label="Itens abaixo do mínimo"
          value={loadingDados ? "—" : resumo.totalAlertas}
          tone={resumo.totalAlertas > 0 ? "red" : "green"}
          icon={CheckCircle2}
        />
        <StatCard
          label="Registros em estoque"
          value={loadingDados ? "—" : resumo.totalItens}
          tone="zinc"
          icon={Package}
        />
      </div>

      <FilterBar
        gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
        onClear={
          busca || situacao
            ? () => {
                setBusca("");
                setSituacao("");
              }
            : undefined
        }
      >
        <Field label="Buscar núcleo">
          <Input
            placeholder="Nome do núcleo, local ou cidade…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </Field>
        <Field label="Situação do estoque">
          <Select
            value={situacao}
            onChange={(e) => setSituacao(e.target.value as SituacaoFiltro)}
          >
            <option value="">Todos</option>
            <option value="alerta">Com alerta de estoque</option>
            <option value="ok">Sem alertas (OK)</option>
            <option value="vazio">Sem itens lançados</option>
          </Select>
        </Field>
      </FilterBar>

      {erroAtual && (
        <Card className="p-4 border-red-200 bg-red-50">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar estoque por núcleo: {erroAtual}</span>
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

      {loadingDados ? (
        <Card className="px-5 py-10 text-center text-sm text-zinc-400">
          Carregando estoque por núcleo…
        </Card>
      ) : (
        !erroAtual && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {nucleosFiltrados.length === 0 ? (
              <Card className="col-span-full px-5 py-8 text-center text-sm text-zinc-400">
                {nucleosEscopo.length === 0
                  ? "Nenhum núcleo disponível para o filtro ou vínculo atual."
                  : "Nenhum núcleo encontrado para os critérios de busca."}
              </Card>
            ) : (
              nucleosFiltrados.map((nucleo) => {
                const itens = estoquePorNucleo.get(nucleo.id) ?? [];
                const qtdAlertas = contarAlertasAtivos(itens);
                return (
                  <Link
                    key={nucleo.id}
                    href={`/estoque/nucleos/${nucleo.id}`}
                    className="block rounded-2xl border border-zinc-200 bg-white p-5 hover:border-zinc-300 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-800">
                          {nucleo.identificacao}
                        </h3>
                        {(nucleo.cidade || nucleo.estado) && (
                          <p className="text-xs text-zinc-400 mt-0.5">
                            {[nucleo.cidade, nucleo.estado].filter(Boolean).join(" / ")}
                          </p>
                        )}
                      </div>
                      {qtdAlertas > 0 && (
                        <Badge tone="red">
                          {qtdAlertas} alerta{qtdAlertas > 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-xs text-zinc-500">
                      <span>
                        <strong className="text-zinc-700">{itens.length}</strong>{" "}
                        {itens.length === 1 ? "item" : "itens"}
                      </span>
                      {qtdAlertas > 0 ? (
                        <span className="text-red-500 font-medium">Estoque baixo</span>
                      ) : itens.length === 0 ? (
                        <span className="text-zinc-400">Sem itens lançados</span>
                      ) : (
                        <span className="text-green-600 font-medium">Estoque OK</span>
                      )}
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        )
      )}
    </div>
  );
}
