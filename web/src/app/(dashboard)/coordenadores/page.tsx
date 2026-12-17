"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  MapPin,
  Phone,
  RotateCcw,
  UserCog,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Field,
  FilterBar,
  Input,
  PageHeader,
  Pagination,
  Select,
} from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useQuery } from "@/lib/hooks/useQuery";
import { coordenadoresApi, type CoordenadorApi } from "@/lib/api/coordenadores";
import {
  funcoesApi,
  nucleosApi,
  type FuncaoApi,
  type NucleoApi,
  type Paginated,
} from "@/lib/api/services";
import { statusFuncionarioLabel, statusFuncionarioTone } from "@/lib/status";
import type { StatusFuncionario } from "@/lib/types";
import { baixarCsv, formatarTelefone } from "@/lib/utils";

const PER_PAGE = 12;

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

export default function CoordenadoresPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const isCoordenador = Boolean(user?.isCoordenador);

  const {
    objetoId,
    estado,
    cidade,
    organizacaoId,
    nucleoId: filtroNucleoGlobal,
  } = useLocationFilter();

  const [buscaInput, setBuscaInput] = useState("");
  const [buscaDebounced, setBuscaDebounced] = useState("");
  const [funcaoFiltroId, setFuncaoFiltroId] = useState("");
  const [nucleoFiltroId, setNucleoFiltroId] = useState("");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setBuscaDebounced(buscaInput.trim());
      setPagina(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [buscaInput]);

  const {
    data: meusNucleos,
    loading: loadingMeusNucleos,
    error: erroMeusNucleos,
    refetch: refetchMeusNucleos,
  } = useQuery<NucleoApi[]>(
    () => (!authLoading && isCoordenador ? coordenadoresApi.getMeusNucleos() : Promise.resolve([])),
    [authLoading, isCoordenador],
  );

  const {
    data: nucleosData,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<Paginated<NucleoApi>>(() => nucleosApi.list({ limit: 500 }), []);

  const { data: funcoesData } = useQuery<FuncaoApi[]>(() => funcoesApi.list(), []);

  const rawNucleos = useMemo(() => nucleosData?.data ?? [], [nucleosData]);
  const meusNucleosIds = useMemo(() => (meusNucleos ?? []).map((n) => n.id), [meusNucleos]);

  const funcoesCoordenacao = useMemo(
    () =>
      (funcoesData ?? []).filter((f) =>
        f.nome.toLowerCase().includes("coordenador"),
      ),
    [funcoesData],
  );

  const nucleosDisponiveisSelect = useMemo(() => {
    const meusSet = new Set(meusNucleosIds);
    return rawNucleos
      .filter((n) => !isCoordenador || meusSet.has(n.id))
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
  }, [rawNucleos, isCoordenador, meusNucleosIds, objetoId, estado, cidade, organizacaoId, filtroNucleoGlobal]);

  const temFiltroGlobal =
    objetoId !== "Todos" ||
    estado !== "Todos" ||
    cidade !== "Todas" ||
    organizacaoId !== "Todas" ||
    filtroNucleoGlobal !== "Todos";

  const prontoParaBuscar =
    !authLoading && !loadingNucleos && (!isCoordenador || !loadingMeusNucleos);

  const nucleoIdsEfetivos = useMemo<string[] | undefined>(() => {
    if (!prontoParaBuscar) return undefined;
    const permitidosIds = nucleosDisponiveisSelect.map((n) => n.id);
    if (nucleoFiltroId) {
      return permitidosIds.includes(nucleoFiltroId) ? [nucleoFiltroId] : [];
    }
    if (temFiltroGlobal) {
      return permitidosIds;
    }
    return undefined;
  }, [prontoParaBuscar, nucleosDisponiveisSelect, nucleoFiltroId, temFiltroGlobal]);

  const nucleoIdsKey = nucleoIdsEfetivos === undefined ? "*" : nucleoIdsEfetivos.join(",");

  const {
    data: pageData,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<CoordenadorApi>>(
    () => {
      if (!prontoParaBuscar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return coordenadoresApi.list({
        busca: buscaDebounced || undefined,
        funcaoId: funcaoFiltroId || undefined,
        nucleoIds: nucleoIdsEfetivos,
        coordenadorId: isCoordenador ? (user?.entidadeId ?? undefined) : undefined,
        page: pagina,
        limit: PER_PAGE,
      });
    },
    [
      prontoParaBuscar,
      buscaDebounced,
      funcaoFiltroId,
      nucleoIdsKey,
      isCoordenador,
      user?.entidadeId,
      pagina,
    ],
  );

  const coordenadores = useMemo(() => pageData?.data ?? [], [pageData]);
  const loading = !prontoParaBuscar || loadingLista;
  const erroAtual = erroMeusNucleos || erroNucleos || erroLista;
  const total = pageData?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));

  const limpar = useCallback(() => {
    setBuscaInput("");
    setBuscaDebounced("");
    setFuncaoFiltroId("");
    setNucleoFiltroId("");
    setPagina(1);
  }, []);

  const refetchComErro = useCallback(() => {
    if (erroMeusNucleos) refetchMeusNucleos();
    if (erroNucleos) refetchNucleos();
    refetchLista();
  }, [erroMeusNucleos, erroNucleos, refetchMeusNucleos, refetchNucleos, refetchLista]);

  function exportarCsv() {
    if (coordenadores.length === 0) {
      toast.info("Nenhum coordenador para exportar.");
      return;
    }
    const headers = [
      "Matrícula",
      "Nome Completo",
      "Cargo / Função",
      "E-mail",
      "Celular",
      "Status",
      "Qtd. Núcleos",
      "Núcleos Vinculados",
    ];
    const linhas = coordenadores.map((c) => [
      c.matricula ?? "",
      c.nomeCompleto,
      c.funcao ?? "Coordenador",
      c.email ?? "",
      c.celular ? formatarTelefone(c.celular) : "",
      statusFuncionarioLabel[c.status as StatusFuncionario] ?? c.status,
      c.nucleos.length,
      c.nucleos.map((n) => n.identificacao).join(", "),
    ]);
    const hoje = new Date().toISOString().slice(0, 10);
    baixarCsv(`coordenadores-${hoje}.csv`, headers, linhas);
    toast.success(`${coordenadores.length} coordenador(es) exportado(s) em CSV!`);
  }

  const conflitoFiltrosNucleo = Boolean(
    nucleoFiltroId && !nucleosDisponiveisSelect.some((n) => n.id === nucleoFiltroId),
  );

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Coordenadores"
        description="Gerencie os coordenadores e seus núcleos de atuação"
        actions={
          <Button
            variant="secondary"
            onClick={exportarCsv}
            disabled={loading || coordenadores.length === 0}
            className="flex items-center gap-2 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Exportar página (CSV)</span>
          </Button>
        }
      />

      <FilterBar onClear={limpar}>
        <Field label="Buscar">
          <Input
            placeholder="Nome, matrícula, e-mail ou telefone"
            value={buscaInput}
            onChange={(e) => setBuscaInput(e.target.value)}
          />
        </Field>
        <Field label="Cargo / Função">
          <Select
            value={funcaoFiltroId}
            onChange={(e) => {
              setFuncaoFiltroId(e.target.value);
              setPagina(1);
            }}
          >
            <option value="">Todos os cargos</option>
            {funcoesCoordenacao.map((fn) => (
              <option key={fn.id} value={fn.id}>
                {fn.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Núcleo">
          <Select
            value={nucleoFiltroId}
            onChange={(e) => {
              setNucleoFiltroId(e.target.value);
              setPagina(1);
            }}
          >
            <option value="">Todos os núcleos ({nucleosDisponiveisSelect.length})</option>
            {nucleosDisponiveisSelect.map((n) => (
              <option key={n.id} value={n.id}>
                {n.identificacao}
              </option>
            ))}
          </Select>
        </Field>
      </FilterBar>

      {erroAtual && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Erro ao carregar coordenadores: {erroAtual}</span>
          </div>
          <Button
            variant="secondary"
            onClick={refetchComErro}
            className="flex items-center gap-1.5 text-xs cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Tentar novamente</span>
          </Button>
        </div>
      )}

      {loading && <div className="py-12 text-center text-sm text-zinc-400">Carregando…</div>}

      {!loading && !erroAtual && coordenadores.length === 0 && (
        <div className="py-12 text-center text-sm text-zinc-400">
          {conflitoFiltrosNucleo
            ? "O núcleo selecionado não pertence ao filtro de localização ativo."
            : "Nenhum coordenador encontrado para os filtros aplicados."}
        </div>
      )}

      {!loading && !erroAtual && coordenadores.length > 0 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {coordenadores.map((coord) => {
              const tone = statusFuncionarioTone[coord.status as StatusFuncionario] ?? "zinc";
              const label = statusFuncionarioLabel[coord.status as StatusFuncionario] ?? coord.status;

              return (
                <Link key={coord.id} href={`/coordenadores/${coord.id}`}>
                  <Card className="hover:border-sky-300 hover:shadow-sm transition-all cursor-pointer h-full">
                    <div className="p-5 flex flex-col gap-4 h-full justify-between">
                      <div className="flex flex-col gap-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            {coord.fotoUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={coord.fotoUrl}
                                alt={coord.nomeCompleto}
                                className="h-10 w-10 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-100 shrink-0">
                                <UserCog className="h-5 w-5 text-violet-600" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-zinc-800 truncate">
                                {coord.nomeCompleto}
                              </p>
                              <p className="text-xs text-sky-700 font-medium truncate">
                                {coord.funcao || "Coordenador"}
                              </p>
                              {coord.matricula && (
                                <p className="text-[11px] font-mono text-zinc-400">
                                  {coord.matricula}
                                </p>
                              )}
                            </div>
                          </div>
                          <Badge tone={tone}>{label}</Badge>
                        </div>

                        {(coord.email || coord.celular) && (
                          <div className="text-xs text-zinc-500 space-y-1 border-t border-zinc-100 pt-2.5">
                            {coord.email && <p className="truncate">{coord.email}</p>}
                            {coord.celular && (
                              <p className="flex items-center gap-1.5">
                                <Phone className="h-3 w-3 text-zinc-400" />
                                <span>{formatarTelefone(coord.celular)}</span>
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="border-t border-zinc-100 pt-3">
                        <p className="text-xs font-medium text-zinc-400 uppercase tracking-wide mb-2">
                          Núcleos atribuídos ({coord.nucleos.length})
                        </p>
                        {coord.nucleos.length === 0 ? (
                          <p className="text-xs text-zinc-400 italic">Nenhum núcleo atribuído</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {coord.nucleos.map((n) => (
                              <span
                                key={n.id}
                                className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-xs font-medium text-sky-700"
                              >
                                <MapPin className="h-2.5 w-2.5" />
                                {n.identificacao}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>

          <Pagination
            currentPage={pagina}
            totalPages={totalPages}
            totalItems={total}
            itemsPerPage={PER_PAGE}
            onPageChange={setPagina}
          />
        </>
      )}
    </div>
  );
}
