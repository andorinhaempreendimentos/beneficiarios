"use client";

import { Suspense, useState, useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  ListChecks,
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
  Pagination,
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

const PER_PAGE = 30;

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

const tipoLabel: Record<string, string> = {
  estrutura: "Estrutura",
  material: "Material",
  professor: "Professor",
  beneficiario: "Beneficiário",
  outro: "Outro",
};

type PermissoesPendencia = { listar: boolean; criar: boolean };
const PERMISSOES_VAZIAS: PermissoesPendencia = { listar: false, criar: false };

type ResumoPendencias = {
  total: number;
  abertas: number;
  emAndamento: number;
  resolvidas: number;
  canceladas: number;
};

const RESUMO_VAZIO: ResumoPendencias = {
  total: 0,
  abertas: 0,
  emAndamento: 0,
  resolvidas: 0,
  canceladas: 0,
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

function formatarTipoPendencia(tipo: string): string {
  if (tipo.startsWith("outro:") || tipo.includes("(manual)")) {
    return tipo.replace(/^outro:\s*/i, "").replace(/\s*\(manual\)/i, "");
  }
  return tipoLabel[tipo] ?? tipo;
}

function PendenciasGeraisConteudo() {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const nucleoInicialUrl = searchParams.get("nucleoId") ?? "";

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

  const [filtros, setFiltros] = useState(() => ({
    busca: "",
    nucleoId: nucleoInicialUrl,
    status: "",
    gravidade: "",
    tipo: "",
  }));
  const [ativos, setAtivos] = useState(() => ({
    busca: "",
    nucleoId: nucleoInicialUrl,
    status: "",
    gravidade: "",
    tipo: "",
  }));
  const [pagina, setPagina] = useState(1);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros]);

  const {
    data: permissoesData,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<PermissoesPendencia>(
    async () => {
      if (authLoading || !userId) return PERMISSOES_VAZIAS;
      const sb = createClient();
      const [resListar, resCriar] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "pendencias_gerais", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "pendencias_gerais", p_acao: "criar" }),
      ]);
      const erroRpc = [resListar.error, resCriar.error].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        listar: Boolean(resListar.data),
        criar: Boolean(resCriar.data),
      };
    },
    [authLoading, userId],
  );

  const perms = permissoesData ?? PERMISSOES_VAZIAS;
  const podeListar = !authLoading && !loadingPermissoes && perms.listar;
  const podeCriar = podeListar && perms.criar;

  const {
    data: nucleosBase,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (!podeListar) return [];
      return comMensagemErro(async () => {
        if (isCoordenador) return coordenadoresApi.getMeusNucleos();
        const res = await nucleosApi.list({ limit: 500 });
        return res.data;
      });
    },
    [podeListar, isCoordenador, userId],
  );

  const temFiltroGlobal =
    objetoId !== "Todos" ||
    estado !== "Todos" ||
    cidade !== "Todas" ||
    organizacaoId !== "Todas" ||
    filtroNucleoGlobal !== "Todos";

  const prontoParaBuscar = podeListar && !loadingNucleos && !erroNucleos;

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
    const permitidosIds = nucleosEscopo.map((n) => n.id);
    if (ativos.nucleoId) {
      return permitidosIds.includes(ativos.nucleoId) ? [ativos.nucleoId] : [];
    }
    if (isCoordenador || temFiltroGlobal) {
      return permitidosIds;
    }
    return undefined;
  }, [prontoParaBuscar, nucleosEscopo, ativos.nucleoId, isCoordenador, temFiltroGlobal]);

  const nucleoIdsKey = nucleoIdsEfetivos === undefined ? "*" : nucleoIdsEfetivos.join(",");

  const {
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<PendenciaGeralApi>>(
    () => {
      if (!prontoParaBuscar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return comMensagemErro(() =>
        pendenciasGeraisApi.list({
          nucleoIds: nucleoIdsEfetivos,
          status: ativos.status || undefined,
          gravidade: ativos.gravidade || undefined,
          tipo: ativos.tipo || undefined,
          busca: ativos.busca || undefined,
          page: pagina,
          limit: PER_PAGE,
        }),
      );
    },
    [
      prontoParaBuscar,
      nucleoIdsKey,
      ativos.status,
      ativos.gravidade,
      ativos.tipo,
      ativos.busca,
      pagina,
    ],
  );

  const {
    data: resumoData,
    error: erroResumo,
    refetch: refetchResumo,
  } = useQuery<ResumoPendencias>(
    () => {
      if (!prontoParaBuscar) return Promise.resolve(RESUMO_VAZIO);
      return comMensagemErro(() =>
        pendenciasGeraisApi.resumo({
          nucleoIds: nucleoIdsEfetivos,
          gravidade: ativos.gravidade || undefined,
          tipo: ativos.tipo || undefined,
          busca: ativos.busca || undefined,
        }),
      );
    },
    [prontoParaBuscar, nucleoIdsKey, ativos.gravidade, ativos.tipo, ativos.busca],
  );

  const resultado = pageData?.data ?? [];
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const resumo = resumoData ?? RESUMO_VAZIO;

  const aplicar = useCallback(() => {
    setPagina(1);
    setAtivos(filtros);
  }, [filtros]);

  const limpar = useCallback(() => {
    const vazio = { busca: "", nucleoId: "", status: "", gravidade: "", tipo: "" };
    setFiltros(vazio);
    setAtivos(vazio);
    setPagina(1);
  }, []);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroNucleos) refetchNucleos();
    refetchLista();
    refetchResumo();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroNucleos,
    refetchNucleos,
    refetchLista,
    refetchResumo,
  ]);

  const exportarCsv = useCallback(async () => {
    setExportando(true);
    try {
      const todos = await pendenciasGeraisApi.list({
        nucleoIds: nucleoIdsEfetivos,
        status: ativos.status || undefined,
        gravidade: ativos.gravidade || undefined,
        tipo: ativos.tipo || undefined,
        busca: ativos.busca || undefined,
        page: 1,
        limit: 1000,
      });
      if (todos.data.length === 0) {
        toast.info("Nenhuma pendência para exportar.");
        return;
      }
      baixarCsv(
        "pendencias-gerais.csv",
        [
          "Título",
          "Núcleo",
          "Tipo",
          "Gravidade",
          "Status",
          "Responsável",
          "Prazo",
          "Criado em",
          "Resolvida em",
          "Descrição",
        ],
        todos.data.map((p) => [
          p.titulo,
          p.nucleo?.identificacao ?? "",
          formatarTipoPendencia(p.tipo),
          gravidadeLabel[p.gravidade] ?? p.gravidade,
          statusLabel[p.status] ?? p.status,
          p.responsavel?.nome ?? "",
          p.prazo ? formatarData(p.prazo) : "",
          formatarData(p.criadoEm),
          p.dataResolucao ? formatarData(p.dataResolucao) : "",
          p.descricao,
        ]),
      );
    } catch (err) {
      toast.error(getMensagemErro(err, "Erro ao exportar pendências."));
    } finally {
      setExportando(false);
    }
  }, [
    nucleoIdsEfetivos,
    ativos.status,
    ativos.gravidade,
    ativos.tipo,
    ativos.busca,
    toast,
  ]);

  const abertas = resultado.filter((p) => p.status === "aberta");
  const emAndamento = resultado.filter((p) => p.status === "em_andamento");
  const resolvidas = resultado.filter((p) => p.status === "resolvida");
  const canceladas = resultado.filter((p) => p.status === "cancelada");
  const mostrarCanceladas = canceladas.length > 0 || ativos.status === "cancelada";

  const conflitoFiltrosNucleo = Boolean(
    ativos.nucleoId && !nucleosEscopo.some((n) => n.id === ativos.nucleoId),
  );
  const erroAtual = erroPermissoes || erroNucleos || erroLista || erroResumo;
  const loadingDados =
    authLoading || loadingPermissoes || (podeListar && (loadingNucleos || loadingLista));

  if (!authLoading && !loadingPermissoes && !podeListar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Pendências"
          description="Ocorrências e pendências gerais dos núcleos"
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar pendências gerais.</span>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Pendências"
        description="Ocorrências e pendências gerais dos núcleos"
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
              disabled={loadingDados || exportando || Boolean(erroAtual) || total === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{exportando ? "Exportando…" : "Exportar (CSV)"}</span>
            </Button>
            <LinkButton href="/pendencias-gerais/minhas" variant="secondary">
              Minhas pendências
            </LinkButton>
            {podeCriar && <LinkButton href="/pendencias-gerais/nova">Nova pendência</LinkButton>}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total de pendências"
          value={loadingDados ? "—" : resumo.total}
          tone="sky"
          icon={ListChecks}
        />
        <StatCard
          label="Abertas"
          value={loadingDados ? "—" : resumo.abertas}
          tone={resumo.abertas > 0 ? "red" : "green"}
          icon={AlertTriangle}
        />
        <StatCard
          label="Em andamento"
          value={loadingDados ? "—" : resumo.emAndamento}
          tone="zinc"
          icon={Clock}
        />
        <StatCard
          label={
            resumo.canceladas > 0
              ? `Resolvidas (+${resumo.canceladas} cancel.)`
              : "Resolvidas"
          }
          value={loadingDados ? "—" : resumo.resolvidas}
          tone="green"
          icon={CheckCircle2}
        />
      </div>

      <FilterBar
        gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5"
        onFilter={aplicar}
        onClear={limpar}
      >
        <Field label="Busca">
          <Input
            placeholder="Título, descrição ou providência"
            value={filtros.busca}
            onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
          />
        </Field>
        <Field label="Núcleo">
          <Select
            value={filtros.nucleoId}
            onChange={(e) => setFiltros((f) => ({ ...f, nucleoId: e.target.value }))}
          >
            <option value="">Todos ({nucleosEscopo.length})</option>
            {nucleosEscopo.map((n) => (
              <option key={n.id} value={n.id}>
                {n.identificacao}
              </option>
            ))}
          </Select>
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
        <Field label="Tipo">
          <Select
            value={filtros.tipo}
            onChange={(e) => setFiltros((f) => ({ ...f, tipo: e.target.value }))}
          >
            <option value="">Todos</option>
            <option value="estrutura">Estrutura</option>
            <option value="material">Material</option>
            <option value="professor">Professor</option>
            <option value="beneficiario">Beneficiário</option>
            <option value="outro">Outro</option>
          </Select>
        </Field>
      </FilterBar>

      {erroAtual && (
        <Card className="p-4 border-red-200 bg-red-50">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar pendências: {erroAtual}</span>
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

      {conflitoFiltrosNucleo && !loadingDados && !erroAtual && (
        <Card className="p-4 border-amber-200 bg-amber-50">
          <div className="flex items-center gap-2 text-sm text-amber-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>O núcleo selecionado não pertence ao filtro de localização ou vínculo ativo.</span>
          </div>
        </Card>
      )}

      {loadingDados && (
        <Card className="py-8 text-center text-sm text-zinc-400">Carregando pendências…</Card>
      )}

      {!loadingDados && !erroAtual && (
        <div
          className={`grid grid-cols-1 gap-4 ${
            mostrarCanceladas ? "lg:grid-cols-2 xl:grid-cols-4" : "lg:grid-cols-3"
          }`}
        >
          <KanbanColuna
            titulo="Abertas"
            tom="red"
            pendencias={abertas}
            total={ativos.status ? abertas.length : resumo.abertas}
            gravidadeTone={gravidadeTone}
          />
          <KanbanColuna
            titulo="Em andamento"
            tom="sky"
            pendencias={emAndamento}
            total={ativos.status ? emAndamento.length : resumo.emAndamento}
            gravidadeTone={gravidadeTone}
          />
          <KanbanColuna
            titulo="Resolvidas"
            tom="green"
            pendencias={resolvidas}
            total={ativos.status ? resolvidas.length : resumo.resolvidas}
            gravidadeTone={gravidadeTone}
          />
          {mostrarCanceladas && (
            <KanbanColuna
              titulo="Canceladas"
              tom="zinc"
              pendencias={canceladas}
              total={ativos.status ? canceladas.length : resumo.canceladas}
              gravidadeTone={gravidadeTone}
            />
          )}
        </div>
      )}

      <div className="flex justify-center">
        <Pagination
          currentPage={pagina}
          totalPages={totalPages}
          totalItems={total}
          itemsPerPage={PER_PAGE}
          onPageChange={setPagina}
        />
      </div>
    </div>
  );
}

export default function PendenciasGeraisPage() {
  return (
    <Suspense
      fallback={<div className="py-12 text-center text-sm text-zinc-400">Carregando…</div>}
    >
      <PendenciasGeraisConteudo />
    </Suspense>
  );
}

type KanbanProps = {
  titulo: string;
  tom: "red" | "sky" | "green" | "zinc";
  pendencias: PendenciaGeralApi[];
  total: number;
  gravidadeTone: Record<string, "zinc" | "amber" | "red">;
};

function KanbanColuna({ titulo, tom, pendencias, total, gravidadeTone }: KanbanProps) {
  const borderMap: Record<KanbanProps["tom"], string> = {
    red: "border-red-300",
    sky: "border-sky-300",
    green: "border-green-300",
    zinc: "border-zinc-300",
  };
  const bgMap: Record<KanbanProps["tom"], string> = {
    red: "bg-red-50",
    sky: "bg-sky-50",
    green: "bg-green-50",
    zinc: "bg-zinc-100",
  };
  const textMap: Record<KanbanProps["tom"], string> = {
    red: "text-red-700",
    sky: "text-sky-700",
    green: "text-green-700",
    zinc: "text-zinc-700",
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border ${borderMap[tom]} ${bgMap[tom]}`}
      >
        <span className={`text-sm font-bold ${textMap[tom]}`}>{titulo}</span>
        <span className={`ml-auto text-xs font-semibold ${textMap[tom]}`}>{total}</span>
      </div>
      {pendencias.length === 0 && (
        <div className="py-6 text-center text-sm text-zinc-400">Nenhuma pendência.</div>
      )}
      {pendencias.map((p) => (
        <Link
          key={p.id}
          href={`/pendencias-gerais/${p.id}`}
          className="block rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300 hover:shadow-sm transition-all"
        >
          <div className="flex items-start justify-between gap-2 mb-2">
            <span className="text-sm font-semibold text-zinc-800 leading-snug">{p.titulo}</span>
            <Badge tone={gravidadeTone[p.gravidade] ?? "zinc"}>
              {gravidadeLabel[p.gravidade] ?? p.gravidade}
            </Badge>
          </div>
          <p className="text-xs text-zinc-500 line-clamp-2 mb-3">{p.descricao}</p>
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-zinc-400">
            <span>
              {p.nucleo?.identificacao ?? "—"}
              {p.responsavel?.nome ? ` · ${p.responsavel.nome}` : ""}
            </span>
            {p.prazo && (
              <span className="text-amber-600 font-medium">Prazo: {formatarData(p.prazo)}</span>
            )}
          </div>
        </Link>
      ))}
    </div>
  );
}
