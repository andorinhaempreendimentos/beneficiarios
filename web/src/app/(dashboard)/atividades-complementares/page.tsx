"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Download,
  Eye,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  Badge,
  BulkActionsBar,
  Button,
  Card,
  CardBody,
  CardHeader,
  Field,
  FilterBar,
  Input,
  LinkButton,
  PageHeader,
  Pagination,
  Select,
  ViewToggle,
  type ViewMode,
} from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import {
  atividadesComplementaresApi,
  type AtividadeComplementarApi,
  type AtividadesComplementaresResumo,
  type TipoAtividadeComplementar,
} from "@/lib/api/atividadesComplementares";
import { nucleosApi, type NucleoApi, type Paginated } from "@/lib/api/services";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { baixarCsv, formatarData, getMensagemErro } from "@/lib/utils";

const PER_PAGE = 12;

const EMPTY = {
  busca: "",
  tipo: "",
  nucleoId: "",
  dataInicio: "",
  dataFim: "",
};

type Filtros = typeof EMPTY;

const TIPO_LABEL: Record<TipoAtividadeComplementar, string> = {
  evento_esportivo: "Evento Esportivo / Festival",
  reuniao_familia: "Reunião com Famílias",
  capacitacao: "Capacitação de Equipe",
  oficina_socioeducativa: "Oficina Socioeducativa",
  outro: "Outra Ação",
};

const TIPO_TONE: Record<TipoAtividadeComplementar, "sky" | "green" | "amber" | "zinc" | "red"> = {
  evento_esportivo: "green",
  reuniao_familia: "sky",
  capacitacao: "amber",
  oficina_socioeducativa: "sky",
  outro: "zinc",
};

function formatarHoraCurta(hora?: string): string {
  if (!hora) return "";
  return hora.slice(0, 5);
}

function formatarIntervaloHorario(inicio?: string, fim?: string): string | null {
  const hIni = formatarHoraCurta(inicio);
  const hFim = formatarHoraCurta(fim);
  if (hIni && hFim) return `${hIni} às ${hFim}`;
  if (hIni) return `A partir das ${hIni}`;
  if (hFim) return `Até ${hFim}`;
  return null;
}

export default function AtividadesComplementaresPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const { t } = useDicionario();
  const {
    objetoId: locObjetoId,
    estado: locEstado,
    cidade: locCidade,
    organizacaoId: locOrganizacaoId,
    nucleoId: locNucleoId,
  } = useLocationFilter();

  const isCoordenador = Boolean(user?.isCoordenador);

  const termoLocal = t("local", "Núcleo");
  const termoLocais = t("local", "Núcleos", true);
  const termoObjeto = t("objeto", "Objeto");

  const [filtros, setFiltros] = useState<Filtros>(EMPTY);
  const [ativos, setAtivos] = useState<Filtros>(EMPTY);
  const [pagina, setPagina] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [detalheSelecionado, setDetalheSelecionado] = useState<AtividadeComplementarApi | null>(null);
  const [paraExcluir, setParaExcluir] = useState<AtividadeComplementarApi | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const [permissoes, setPermissoes] = useState({ criar: false, excluir: false });

  useEffect(() => {
    let ativo = true;
    if (authLoading || !user) {
      return () => {
        ativo = false;
      };
    }

    const sb = createClient();
    Promise.all([
      sb.rpc("has_permissao", { p_modulo: "atividades_complementares", p_acao: "criar" }),
      sb.rpc("has_permissao", { p_modulo: "atividades_complementares", p_acao: "excluir" }),
    ])
      .then(([resCriar, resExcluir]) => {
        if (!ativo) return;
        setPermissoes({
          criar: Boolean(resCriar.data),
          excluir: Boolean(resExcluir.data) && !user.isCoordenador,
        });
      })
      .catch(() => {
        if (!ativo) return;
        setPermissoes({ criar: false, excluir: false });
      });

    return () => {
      ativo = false;
    };
  }, [authLoading, user]);

  useEffect(() => {
    const mudou = (Object.keys(EMPTY) as Array<keyof Filtros>).some(
      (k) => filtros[k] !== ativos[k],
    );
    if (!mudou) return;
    const timer = setTimeout(() => {
      setPagina(1);
      setAtivos(filtros);
      setSelectedIds([]);
    }, 300);
    return () => clearTimeout(timer);
  }, [filtros, ativos]);

  const {
    data: meusNucleos,
    loading: loadingMeusNucleos,
    error: erroMeusNucleos,
  } = useQuery<NucleoApi[]>(
    () => (!authLoading && isCoordenador ? coordenadoresApi.getMeusNucleos() : Promise.resolve([])),
    [authLoading, isCoordenador],
  );
  const meusNucleosIds = useMemo(() => (meusNucleos ?? []).map((n) => n.id), [meusNucleos]);

  const temFiltroGeoOuOrg =
    locObjetoId !== "Todos" ||
    locOrganizacaoId !== "Todas" ||
    locEstado !== "Todos" ||
    locCidade !== "Todas";

  const {
    data: nucleosRes,
    loading: loadingNucleos,
    error: erroNucleos,
  } = useQuery<Paginated<NucleoApi>>(
    () =>
      nucleosApi.list({
        limit: 500,
        objetoId: locObjetoId !== "Todos" ? locObjetoId : undefined,
        organizacaoId: locOrganizacaoId !== "Todas" ? locOrganizacaoId : undefined,
        estado: locEstado !== "Todos" ? locEstado : undefined,
        cidadeExata: locCidade !== "Todas" ? locCidade : undefined,
      }),
    [locObjetoId, locOrganizacaoId, locEstado, locCidade],
  );

  const nucleosGlobais = useMemo(() => nucleosRes?.data ?? [], [nucleosRes]);
  const nucleosOpcoes = useMemo(() => {
    if (!isCoordenador) return nucleosGlobais;
    const meusIdsSet = new Set(meusNucleosIds);
    return nucleosGlobais.filter((n) => meusIdsSet.has(n.id));
  }, [isCoordenador, nucleosGlobais, meusNucleosIds]);

  const nucleosOpcoesIds = useMemo(() => nucleosOpcoes.map((n) => n.id), [nucleosOpcoes]);
  const hasRestricaoTerritorial =
    locOrganizacaoId !== "Todas" || locEstado !== "Todos" || locCidade !== "Todas";

  const filtrosQuery = useMemo(() => {
    let conflito = false;
    let nucleoIdEfetivo: string | undefined;
    let nucleoIdsEfetivo: string[] | undefined;
    let incluirGerais = false;

    const meusSet = new Set(meusNucleosIds);
    const opcoesSet = new Set(nucleosOpcoesIds);

    if (locNucleoId !== "Todos" && ativos.nucleoId) {
      if (ativos.nucleoId === "__geral__" || ativos.nucleoId !== locNucleoId) {
        conflito = true;
      } else {
        nucleoIdEfetivo = locNucleoId;
      }
    } else if (locNucleoId !== "Todos") {
      nucleoIdEfetivo = locNucleoId;
    } else if (ativos.nucleoId) {
      nucleoIdEfetivo = ativos.nucleoId;
    }

    if (nucleoIdEfetivo === "__geral__") {
      if (hasRestricaoTerritorial) conflito = true;
    } else if (nucleoIdEfetivo) {
      if (isCoordenador && !meusSet.has(nucleoIdEfetivo)) conflito = true;
      if (temFiltroGeoOuOrg && !opcoesSet.has(nucleoIdEfetivo)) conflito = true;
    } else if (isCoordenador) {
      if (hasRestricaoTerritorial) {
        nucleoIdsEfetivo = nucleosOpcoesIds;
        incluirGerais = false;
      } else if (locObjetoId !== "Todos") {
        nucleoIdsEfetivo = nucleosOpcoesIds;
        incluirGerais = true;
      } else {
        nucleoIdsEfetivo = meusNucleosIds;
        incluirGerais = true;
      }
    } else if (hasRestricaoTerritorial) {
      nucleoIdsEfetivo = nucleosOpcoesIds;
      incluirGerais = false;
    }

    return {
      conflito,
      objetoId: locObjetoId !== "Todos" ? locObjetoId : undefined,
      nucleoId: nucleoIdEfetivo,
      nucleoIds: nucleoIdsEfetivo,
      incluirGerais,
      tipo: ativos.tipo || undefined,
      dataInicio: ativos.dataInicio || undefined,
      dataFim: ativos.dataFim || undefined,
      busca: ativos.busca.trim() || undefined,
    };
  }, [
    ativos,
    locObjetoId,
    locNucleoId,
    isCoordenador,
    meusNucleosIds,
    nucleosOpcoesIds,
    hasRestricaoTerritorial,
    temFiltroGeoOuOrg,
  ]);

  const aguardandoDependencias =
    authLoading || (isCoordenador && loadingMeusNucleos) || loadingNucleos;

  const {
    data: ativRes,
    loading: loadingLista,
    error: erroLista,
    refetch: refetchLista,
  } = useQuery<Paginated<AtividadeComplementarApi>>(
    () => {
      if (aguardandoDependencias) {
        return Promise.resolve({ data: [], total: 0, page: pagina, limit: PER_PAGE });
      }
      if (filtrosQuery.conflito) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: PER_PAGE });
      }
      return atividadesComplementaresApi.list({
        objetoId: filtrosQuery.objetoId,
        nucleoId: filtrosQuery.nucleoId,
        nucleoIds: filtrosQuery.nucleoIds,
        incluirGerais: filtrosQuery.incluirGerais,
        tipo: filtrosQuery.tipo,
        dataInicio: filtrosQuery.dataInicio,
        dataFim: filtrosQuery.dataFim,
        busca: filtrosQuery.busca,
        page: pagina,
        limit: PER_PAGE,
      });
    },
    [aguardandoDependencias, filtrosQuery, pagina],
  );

  const {
    data: resumoData,
    loading: loadingResumo,
    error: erroResumo,
    refetch: refetchResumo,
  } = useQuery<AtividadesComplementaresResumo>(
    () => {
      if (aguardandoDependencias || filtrosQuery.conflito) {
        return Promise.resolve({ totalEventos: 0, totalParticipantes: 0 });
      }
      return atividadesComplementaresApi.resumo({
        objetoId: filtrosQuery.objetoId,
        nucleoId: filtrosQuery.nucleoId,
        nucleoIds: filtrosQuery.nucleoIds,
        incluirGerais: filtrosQuery.incluirGerais,
        tipo: filtrosQuery.tipo,
        dataInicio: filtrosQuery.dataInicio,
        dataFim: filtrosQuery.dataFim,
        busca: filtrosQuery.busca,
      });
    },
    [aguardandoDependencias, filtrosQuery],
  );

  const atividades = useMemo(() => ativRes?.data ?? [], [ativRes]);
  const total = ativRes?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));
  const carregando = aguardandoDependencias || loadingLista || loadingResumo;
  const erroAtual = erroLista || erroResumo || erroMeusNucleos || erroNucleos;

  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => atividades.some((a) => a.id === id)),
    [selectedIds, atividades],
  );

  function atualizarFiltroImediato(parcial: Partial<Filtros>) {
    const prox = { ...filtros, ...parcial };
    setFiltros(prox);
    setAtivos(prox);
    setPagina(1);
    setSelectedIds([]);
  }

  function aplicar() {
    setPagina(1);
    setAtivos(filtros);
    setSelectedIds([]);
  }

  function limpar() {
    setFiltros(EMPTY);
    setAtivos(EMPTY);
    setPagina(1);
    setSelectedIds([]);
  }

  function recarregarTudo() {
    refetchLista();
    refetchResumo();
  }

  async function confirmarExclusao() {
    if (!paraExcluir || !permissoes.excluir) return;
    setExcluindo(true);
    try {
      await atividadesComplementaresApi.remove(paraExcluir.id);
      toast.success(`"${paraExcluir.titulo}" excluída com sucesso.`);
      if (detalheSelecionado?.id === paraExcluir.id) setDetalheSelecionado(null);
      setParaExcluir(null);
      setSelectedIds((prev) => prev.filter((id) => id !== paraExcluir.id));
      recarregarTudo();
    } catch (err: unknown) {
      toast.error(getMensagemErro(err, "Erro ao excluir atividade especial."));
    } finally {
      setExcluindo(false);
    }
  }

  function toggleSelectAll() {
    if (validSelectedIds.length === atividades.length && atividades.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(atividades.map((a) => a.id));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  }

  function exportarSelecionadosCsv() {
    const selecionados = atividades.filter((a) => validSelectedIds.includes(a.id));
    if (selecionados.length === 0) return;

    baixarCsv(
      "atividades_especiais_selecionadas.csv",
      [
        "ID",
        "Título",
        "Tipo",
        termoObjeto,
        termoLocal,
        "Responsável",
        "Data",
        "Horário",
        "Participantes",
        "Fotos",
      ],
      selecionados.map((a) => [
        a.id,
        a.titulo,
        TIPO_LABEL[a.tipo] ?? a.tipo,
        a.objetoNome ?? "",
        a.nucleoNome ?? "Geral / Todos",
        a.responsavelNome ?? "",
        formatarData(a.data),
        formatarIntervaloHorario(a.horarioInicio, a.horarioFim) ?? "",
        a.quantidadeParticipantes,
        a.fotosUrls?.length ?? 0,
      ]),
    );
    toast.success(`${selecionados.length} registro(s) exportado(s).`);
  }

  const allSelected = atividades.length > 0 && validSelectedIds.length === atividades.length;

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Atividades Especiais Extra-Grade"
        description="Eventos esportivos, festivais, reuniões com famílias e capacitações registrados no projeto"
        actions={
          <div className="flex items-center gap-3">
            <ViewToggle mode={viewMode} onChange={setViewMode} />
            {permissoes.criar && (
              <LinkButton href="/atividades-complementares/nova">
                <Plus className="h-4 w-4 mr-1.5" />
                Nova Atividade / Evento
              </LinkButton>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Total de ações no filtro
          </p>
          <p className="mt-1 text-2xl font-bold text-zinc-900 tabular-nums">
            {carregando ? "—" : resumoData?.totalEventos ?? 0}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Participantes acumulados no filtro
          </p>
          <p className="mt-1 text-2xl font-bold text-sky-700 tabular-nums">
            {carregando ? "—" : resumoData?.totalParticipantes ?? 0}
          </p>
        </Card>
      </div>

      <FilterBar onFilter={aplicar} onClear={limpar} gridClassName="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Busca">
          <Input
            placeholder="Título ou descrição..."
            value={filtros.busca}
            onChange={(e) => setFiltros((f) => ({ ...f, busca: e.target.value }))}
          />
        </Field>

        <Field label="Tipo de ação">
          <Select
            value={filtros.tipo}
            onChange={(e) => atualizarFiltroImediato({ tipo: e.target.value })}
          >
            <option value="">Todos os tipos</option>
            <option value="evento_esportivo">Evento Esportivo / Festival</option>
            <option value="reuniao_familia">Reunião com Famílias</option>
            <option value="capacitacao">Capacitação de Equipe</option>
            <option value="oficina_socioeducativa">Oficina Socioeducativa</option>
            <option value="outro">Outra Ação</option>
          </Select>
        </Field>

        <Field label={termoLocal}>
          <Select
            value={filtros.nucleoId}
            onChange={(e) => atualizarFiltroImediato({ nucleoId: e.target.value })}
          >
            <option value="">{`Todos (${termoLocais.toLowerCase()} e gerais)`}</option>
            <option value="__geral__">{`Somente Geral (Todos os ${termoLocais})`}</option>
            {nucleosOpcoes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.identificacao}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Data início">
          <Input
            type="date"
            value={filtros.dataInicio}
            onChange={(e) => atualizarFiltroImediato({ dataInicio: e.target.value })}
          />
        </Field>

        <Field label="Data fim">
          <Input
            type="date"
            value={filtros.dataFim}
            onChange={(e) => atualizarFiltroImediato({ dataFim: e.target.value })}
          />
        </Field>
      </FilterBar>

      <Card>
        {erroAtual ? (
          <div className="flex flex-col items-center justify-center gap-3 px-5 py-10 text-center">
            <div className="flex items-center gap-2 text-sm font-medium text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar atividades especiais: {erroAtual}</span>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={recarregarTudo}>
              <RotateCcw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : carregando ? (
          <div className="px-5 py-10 text-center text-sm text-zinc-400">
            Carregando atividades especiais…
          </div>
        ) : atividades.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Calendar className="mx-auto h-8 w-8 text-zinc-400" />
            <h4 className="mt-2 text-sm font-semibold text-zinc-700">
              Nenhuma atividade especial encontrada
            </h4>
            <p className="mt-1 text-xs text-zinc-400">
              Ajuste os filtros aplicados ou cadastre um novo evento para comprovação nas metas.
            </p>
            {permissoes.criar && (
              <div className="mt-4">
                <LinkButton href="/atividades-complementares/nova" size="sm">
                  <Plus className="h-4 w-4 mr-1" />
                  Nova Atividade / Evento
                </LinkButton>
              </div>
            )}
          </div>
        ) : (
          <>
            {viewMode === "cards" ? (
              <div className="p-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {atividades.map((a) => {
                  const isSelected = validSelectedIds.includes(a.id);
                  const horarioTexto = formatarIntervaloHorario(a.horarioInicio, a.horarioFim);

                  return (
                    <Card
                      key={a.id}
                      className={`group relative flex flex-col justify-between overflow-hidden transition-all ${
                        isSelected
                          ? "border-sky-500 bg-sky-50/30 ring-2 ring-sky-500/20"
                          : "hover:border-zinc-300"
                      }`}
                    >
                      <label
                        className={`absolute top-0 left-0 z-10 flex h-8 w-9 items-center justify-center rounded-br-xl border-r border-b transition-all cursor-pointer ${
                          isSelected
                            ? "bg-sky-600 border-sky-600 text-white"
                            : "bg-zinc-100/90 border-zinc-200/80 text-zinc-400 group-hover:bg-zinc-200/80"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(a.id)}
                          className="sr-only"
                        />
                        <Check
                          className={`h-4 w-4 stroke-[3] ${
                            isSelected ? "text-white" : "text-zinc-400 opacity-60 group-hover:opacity-100"
                          }`}
                        />
                      </label>

                      <CardHeader className="border-b border-zinc-100 bg-zinc-50/50 pb-3 pl-11">
                        <div className="flex items-start justify-between gap-2">
                          <Badge tone={TIPO_TONE[a.tipo] ?? "zinc"}>
                            {TIPO_LABEL[a.tipo] ?? a.tipo}
                          </Badge>
                          <span className="flex items-center text-xs font-medium text-zinc-500 shrink-0">
                            <Calendar className="mr-1 h-3.5 w-3.5" />
                            {formatarData(a.data)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDetalheSelecionado(a)}
                          className="mt-2 text-left text-base font-semibold text-zinc-800 hover:text-sky-600 cursor-pointer"
                        >
                          {a.titulo}
                        </button>
                      </CardHeader>

                      <CardBody className="flex flex-1 flex-col justify-between gap-3 text-sm text-zinc-600">
                        <p className="line-clamp-3 text-xs text-zinc-500">
                          {a.descricao || "Sem descrição detalhada."}
                        </p>

                        <div className="flex flex-col gap-1.5 border-t border-zinc-100 pt-2 text-xs text-zinc-500">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            <span>{a.nucleoNome || `Geral / Todos os ${termoLocais}`}</span>
                          </div>
                          {horarioTexto && (
                            <div className="flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                              <span>{horarioTexto}</span>
                            </div>
                          )}
                          {a.responsavelNome && (
                            <div className="flex items-center gap-1.5">
                              <UserCheck className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                              <span>{a.responsavelNome}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            <span>
                              <strong className="font-semibold text-zinc-700">
                                {a.quantidadeParticipantes}
                              </strong>{" "}
                              participante(s)
                            </span>
                          </div>
                          {a.fotosUrls && a.fotosUrls.length > 0 && (
                            <span className="text-sky-600 font-medium">
                              {a.fotosUrls.length} foto(s) anexada(s)
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-2.5">
                          <button
                            type="button"
                            onClick={() => setDetalheSelecionado(a)}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Detalhes
                          </button>
                          {permissoes.excluir && (
                            <button
                              type="button"
                              onClick={() => setParaExcluir(a)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Excluir
                            </button>
                          )}
                        </div>
                      </CardBody>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 bg-zinc-50/50">
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                        />
                      </th>
                      <th className="px-5 py-3">Título</th>
                      <th className="px-5 py-3">Tipo</th>
                      <th className="px-5 py-3">{termoLocal}</th>
                      <th className="px-5 py-3">Data / Horário</th>
                      <th className="px-5 py-3">Responsável</th>
                      <th className="px-5 py-3 text-center">Participantes</th>
                      <th className="px-5 py-3 text-center">Fotos</th>
                      <th className="px-5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {atividades.map((a) => {
                      const isSelected = validSelectedIds.includes(a.id);
                      const horarioTexto = formatarIntervaloHorario(a.horarioInicio, a.horarioFim);

                      return (
                        <tr
                          key={a.id}
                          className={`border-b border-zinc-100 last:border-0 hover:bg-zinc-50 ${
                            isSelected ? "bg-sky-50/30" : ""
                          }`}
                        >
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectOne(a.id)}
                              className="h-4 w-4 rounded border-zinc-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
                            />
                          </td>
                          <td className="px-5 py-3 font-medium text-zinc-900">
                            <button
                              type="button"
                              onClick={() => setDetalheSelecionado(a)}
                              className="text-left hover:text-sky-600 cursor-pointer"
                            >
                              {a.titulo}
                            </button>
                          </td>
                          <td className="px-5 py-3">
                            <Badge tone={TIPO_TONE[a.tipo] ?? "zinc"}>
                              {TIPO_LABEL[a.tipo] ?? a.tipo}
                            </Badge>
                          </td>
                          <td className="px-5 py-3 text-zinc-600">
                            {a.nucleoNome || "Geral / Todos"}
                          </td>
                          <td className="px-5 py-3 text-zinc-600">
                            <div>{formatarData(a.data)}</div>
                            {horarioTexto && (
                              <div className="text-xs text-zinc-400">{horarioTexto}</div>
                            )}
                          </td>
                          <td className="px-5 py-3 text-zinc-600">
                            {a.responsavelNome || "—"}
                          </td>
                          <td className="px-5 py-3 text-center font-semibold text-zinc-800 tabular-nums">
                            {a.quantidadeParticipantes}
                          </td>
                          <td className="px-5 py-3 text-center text-zinc-600 tabular-nums">
                            {a.fotosUrls?.length ?? 0}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setDetalheSelecionado(a)}
                                className="text-xs font-semibold text-sky-600 hover:underline cursor-pointer"
                              >
                                Detalhes
                              </button>
                              {permissoes.excluir && (
                                <>
                                  <span className="text-zinc-300">|</span>
                                  <button
                                    type="button"
                                    onClick={() => setParaExcluir(a)}
                                    className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                                  >
                                    Excluir
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {total > 0 && (
              <Pagination
                currentPage={pagina}
                totalPages={totalPages}
                totalItems={total}
                itemsPerPage={PER_PAGE}
                onPageChange={(novaPagina) => {
                  setPagina(novaPagina);
                  setSelectedIds([]);
                }}
              />
            )}
          </>
        )}
      </Card>

      {detalheSelecionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-4">
              <div>
                <Badge tone={TIPO_TONE[detalheSelecionado.tipo] ?? "zinc"}>
                  {TIPO_LABEL[detalheSelecionado.tipo] ?? detalheSelecionado.tipo}
                </Badge>
                <h3 className="mt-2 text-lg font-bold text-zinc-900">
                  {detalheSelecionado.titulo}
                </h3>
                {detalheSelecionado.objetoNome && (
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {termoObjeto}: {detalheSelecionado.objetoNome}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetalheSelecionado(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-zinc-400">Data</p>
                <p className="font-medium text-zinc-800">{formatarData(detalheSelecionado.data)}</p>
              </div>
              <div>
                <p className="text-xs text-zinc-400">Horário</p>
                <p className="font-medium text-zinc-800">
                  {formatarIntervaloHorario(
                    detalheSelecionado.horarioInicio,
                    detalheSelecionado.horarioFim,
                  ) ?? "Não informado"}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-400">{termoLocal}</p>
                <p className="font-medium text-zinc-800">
                  {detalheSelecionado.nucleoNome || `Geral / Todos os ${termoLocais}`}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-400">Responsável</p>
                <p className="font-medium text-zinc-800">
                  {detalheSelecionado.responsavelNome || "Não informado"}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-400">Participantes</p>
                <p className="font-medium text-zinc-800">
                  {detalheSelecionado.quantidadeParticipantes}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-zinc-400">Descrição</p>
              <p className="mt-1 whitespace-pre-line text-sm text-zinc-700">
                {detalheSelecionado.descricao || "Sem descrição detalhada."}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-zinc-400 mb-2">
                Registro fotográfico ({detalheSelecionado.fotosUrls?.length ?? 0})
              </p>
              {!detalheSelecionado.fotosUrls || detalheSelecionado.fotosUrls.length === 0 ? (
                <p className="text-sm text-zinc-500">Nenhuma foto anexada.</p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {detalheSelecionado.fotosUrls.map((url, idx) => (
                    <a
                      key={url + idx}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="block aspect-video overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 hover:opacity-90"
                    >
                      <img
                        src={url}
                        alt={`Foto ${idx + 1} de ${detalheSelecionado.titulo}`}
                        className="h-full w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-zinc-100 pt-3">
              {permissoes.excluir && (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => setParaExcluir(detalheSelecionado)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDetalheSelecionado(null)}
              >
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}

      {paraExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-zinc-900">Excluir atividade especial</h3>
                <p className="text-xs text-zinc-500">O registro será removido da listagem ativa.</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600">
              Tem certeza que deseja excluir <strong>{paraExcluir.titulo}</strong>?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setParaExcluir(null)}
                disabled={excluindo}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={excluindo}
                onClick={confirmarExclusao}
              >
                Confirmar Exclusão
              </Button>
            </div>
          </div>
        </div>
      )}

      <BulkActionsBar
        selectedCount={validSelectedIds.length}
        totalCount={atividades.length}
        allSelected={allSelected}
        onSelectAll={toggleSelectAll}
        onClearSelection={() => setSelectedIds([])}
      >
        <button
          type="button"
          onClick={exportarSelecionadosCsv}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 transition-colors cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Exportar CSV</span>
        </button>
      </BulkActionsBar>
    </div>
  );
}
