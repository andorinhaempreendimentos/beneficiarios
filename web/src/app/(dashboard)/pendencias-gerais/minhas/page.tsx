"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useToast } from "@/components/providers/ToastProvider";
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
  nucleosApi,
  pendenciasGeraisApi,
  type NucleoApi,
  type Paginated,
  type PendenciaGeralApi,
} from "@/lib/api/services";
import { baixarCsv, formatarData, getMensagemErro } from "@/lib/utils";

const EMPTY = { busca: "", status: "", gravidade: "" };

const gravidadeTone: Record<string, "zinc" | "amber" | "red"> = {
  baixa: "zinc",
  media: "amber",
  alta: "amber",
  critica: "red",
};

const gravidadeLabel: Record<string, string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  critica: "Crítica",
};

const statusLabel: Record<string, string> = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  resolvida: "Resolvida",
  cancelada: "Cancelada",
};

const statusTone: Record<string, "zinc" | "sky" | "green" | "red"> = {
  aberta: "red",
  em_andamento: "sky",
  resolvida: "green",
  cancelada: "zinc",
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

export default function MinhasPendenciasPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const funcionarioId = user?.entidadeId ?? null;
  const isCoordenador = Boolean(user?.isCoordenador);

  const {
    objetoId,
    estado,
    cidade,
    organizacaoId,
    nucleoId: filtroNucleoGlobal,
  } = useLocationFilter();

  const [filtros, setFiltros] = useState(EMPTY);
  const [ativos, setAtivos] = useState(EMPTY);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAtivos(filtros);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros]);

  const {
    data: podeListarData,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<boolean>(
    async () => {
      if (authLoading || !userId) return false;
      const sb = createClient();
      const { data, error } = await sb.rpc("has_permissao", {
        p_modulo: "pendencias_gerais",
        p_acao: "listar",
      });
      if (error) throw new Error(getMensagemErro(error));
      return Boolean(data);
    },
    [authLoading, userId],
  );

  const podeListar = !authLoading && !loadingPermissoes && Boolean(podeListarData);

  const temFiltroGlobal =
    objetoId !== "Todos" ||
    estado !== "Todos" ||
    cidade !== "Todas" ||
    organizacaoId !== "Todas" ||
    filtroNucleoGlobal !== "Todos";

  const {
    data: nucleosBase,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (!podeListar || !funcionarioId) return [];
      return comMensagemErro(async () => {
        if (isCoordenador) return coordenadoresApi.getMeusNucleos();
        if (!temFiltroGlobal) return [];
        const res = await nucleosApi.list({ limit: 500 });
        return res.data;
      });
    },
    [podeListar, funcionarioId, isCoordenador, temFiltroGlobal, userId],
  );

  const prontoParaBuscar =
    podeListar && Boolean(funcionarioId) && !loadingNucleos && !erroNucleos;

  const nucleoIdsEfetivos = useMemo<string[] | undefined>(() => {
    if (!prontoParaBuscar) return undefined;
    if (!isCoordenador && !temFiltroGlobal) return undefined;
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
      .map((n) => n.id);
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
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<PendenciaGeralApi>>(
    () => {
      if (!prontoParaBuscar || !funcionarioId) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: 200 });
      }
      return comMensagemErro(() =>
        pendenciasGeraisApi.list({
          responsavelId: funcionarioId,
          nucleoIds: nucleoIdsEfetivos,
          status: ativos.status || undefined,
          gravidade: ativos.gravidade || undefined,
          busca: ativos.busca || undefined,
          limit: 200,
        }),
      );
    },
    [
      prontoParaBuscar,
      funcionarioId,
      nucleoIdsKey,
      ativos.status,
      ativos.gravidade,
      ativos.busca,
    ],
  );

  const pendencias = useMemo(() => pageData?.data ?? [], [pageData]);
  const abertas = pendencias.filter(
    (p) => p.status === "aberta" || p.status === "em_andamento",
  );
  const resolvidas = pendencias.filter((p) => p.status === "resolvida");
  const canceladas = pendencias.filter((p) => p.status === "cancelada");
  const criticasAbertas = abertas.filter(
    (p) => p.gravidade === "alta" || p.gravidade === "critica",
  ).length;

  const limpar = useCallback(() => {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
  }, []);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroNucleos) refetchNucleos();
    refetchLista();
  }, [erroPermissoes, refetchPermissoes, erroNucleos, refetchNucleos, refetchLista]);

  const exportarCsv = useCallback(() => {
    if (pendencias.length === 0) {
      toast.info("Nenhuma pendência para exportar.");
      return;
    }
    baixarCsv(
      "minhas-pendencias.csv",
      ["Título", "Núcleo", "Gravidade", "Status", "Prazo", "Criado em", "Descrição"],
      pendencias.map((p) => [
        p.titulo,
        p.nucleo?.identificacao ?? "",
        gravidadeLabel[p.gravidade] ?? p.gravidade,
        statusLabel[p.status] ?? p.status,
        p.prazo ? formatarData(p.prazo) : "",
        formatarData(p.criadoEm),
        p.descricao,
      ]),
    );
  }, [pendencias, toast]);

  const erroAtual = erroPermissoes || erroNucleos || erroLista;
  const loadingDados =
    authLoading ||
    loadingPermissoes ||
    (podeListar && Boolean(funcionarioId) && (loadingNucleos || loadingLista));

  if (!authLoading && !loadingPermissoes && !podeListar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader title="Minhas Pendências" description="Pendências atribuídas a você" />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar pendências.</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Minhas Pendências"
        description="Pendências atribuídas a você"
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
              disabled={loadingDados || Boolean(erroAtual) || pendencias.length === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Exportar (CSV)</span>
            </Button>
            <LinkButton href="/pendencias-gerais">Ver todas</LinkButton>
          </div>
        }
      />

      {!authLoading && user && !funcionarioId && (
        <Card className="p-5 border-amber-200 bg-amber-50">
          <div className="flex items-center gap-2 text-sm text-amber-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Seu usuário não está vinculado a um cadastro de funcionário para atribuição direta.
              Use <strong>Ver todas</strong> para acompanhar todas as pendências do projeto.
            </span>
          </div>
        </Card>
      )}

      {funcionarioId && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Em aberto"
              value={loadingDados ? "—" : abertas.length}
              tone={abertas.length > 0 ? "sky" : "green"}
              icon={Clock}
            />
            <StatCard
              label="Altas / Críticas em aberto"
              value={loadingDados ? "—" : criticasAbertas}
              tone={criticasAbertas > 0 ? "red" : "green"}
              icon={AlertTriangle}
            />
            <StatCard
              label="Resolvidas"
              value={loadingDados ? "—" : resolvidas.length}
              tone="green"
              icon={CheckCircle2}
            />
          </div>

          <FilterBar
            gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-3"
            onClear={limpar}
          >
            <Field label="Busca">
              <Input
                placeholder="Título ou descrição"
                value={filtros.busca}
                onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
              />
            </Field>
            <Field label="Status">
              <Select
                value={filtros.status}
                onChange={(e) => setFiltros((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="">Todos</option>
                <option value="aberta">Aberta</option>
                <option value="em_andamento">Em andamento</option>
                <option value="resolvida">Resolvida</option>
                <option value="cancelada">Cancelada</option>
              </Select>
            </Field>
            <Field label="Gravidade">
              <Select
                value={filtros.gravidade}
                onChange={(e) => setFiltros((f) => ({ ...f, gravidade: e.target.value }))}
              >
                <option value="">Todas</option>
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
                <option value="critica">Crítica</option>
              </Select>
            </Field>
          </FilterBar>
        </>
      )}

      {erroAtual && (
        <Card className="p-4 border-red-200 bg-red-50">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar suas pendências: {erroAtual}</span>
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

      {loadingDados && (
        <Card className="py-8 text-center text-sm text-zinc-400">Carregando…</Card>
      )}

      {!loadingDados && !erroAtual && funcionarioId && (
        <>
          {abertas.length > 0 && (
            <Card>
              <div className="px-5 py-4 border-b border-zinc-100">
                <h2 className="text-sm font-semibold text-zinc-800">
                  Em aberto ({abertas.length})
                </h2>
              </div>
              <div className="divide-y divide-zinc-100">
                {abertas.map((p) => (
                  <Link
                    key={p.id}
                    href={`/pendencias-gerais/${p.id}`}
                    className="flex items-start justify-between px-5 py-4 hover:bg-zinc-50 transition-colors"
                  >
                    <div className="flex flex-col gap-1">
                      <span className="text-sm font-medium text-zinc-800">{p.titulo}</span>
                      <span className="text-xs text-zinc-400">
                        {p.nucleo?.identificacao ?? "—"}
                      </span>
                      {p.prazo && (
                        <span className="text-xs text-amber-600 font-medium">
                          Prazo: {formatarData(p.prazo)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge tone={gravidadeTone[p.gravidade] ?? "zinc"}>
                        {gravidadeLabel[p.gravidade] ?? p.gravidade}
                      </Badge>
                      <Badge tone={statusTone[p.status] ?? "zinc"}>
                        {statusLabel[p.status] ?? p.status}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            </Card>
          )}

          {abertas.length === 0 && (
            <Card className="py-10 text-center text-sm text-zinc-400">
              Nenhuma pendência em aberto atribuída a você.
            </Card>
          )}

          {resolvidas.length > 0 && (
            <Card>
              <div className="px-5 py-4 border-b border-zinc-100">
                <h2 className="text-sm font-semibold text-zinc-500">
                  Resolvidas ({resolvidas.length})
                </h2>
              </div>
              <div className="divide-y divide-zinc-100">
                {resolvidas.map((p) => (
                  <Link
                    key={p.id}
                    href={`/pendencias-gerais/${p.id}`}
                    className="flex items-start justify-between px-5 py-4 hover:bg-zinc-50 opacity-75 transition-colors"
                  >
                    <div className="flex flex-col gap-1">
                      <span className="text-sm text-zinc-600 line-through">{p.titulo}</span>
                      <span className="text-xs text-zinc-400">
                        {p.nucleo?.identificacao ?? "—"}
                      </span>
                    </div>
                    <Badge tone="green">Resolvida</Badge>
                  </Link>
                ))}
              </div>
            </Card>
          )}

          {canceladas.length > 0 && (
            <Card>
              <div className="px-5 py-4 border-b border-zinc-100">
                <h2 className="text-sm font-semibold text-zinc-500">
                  Canceladas ({canceladas.length})
                </h2>
              </div>
              <div className="divide-y divide-zinc-100">
                {canceladas.map((p) => (
                  <Link
                    key={p.id}
                    href={`/pendencias-gerais/${p.id}`}
                    className="flex items-start justify-between px-5 py-4 hover:bg-zinc-50 opacity-70 transition-colors"
                  >
                    <div className="flex flex-col gap-1">
                      <span className="text-sm text-zinc-600">{p.titulo}</span>
                      <span className="text-xs text-zinc-400">
                        {p.nucleo?.identificacao ?? "—"}
                      </span>
                    </div>
                    <Badge tone="zinc">Cancelada</Badge>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
