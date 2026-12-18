"use client";

import { useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  RotateCcw,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Field,
  FilterBar,
  LinkButton,
  PageHeader,
  Select,
  StatCard,
} from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import {
  coordenadoresApi,
  type CoordenadorApi,
} from "@/lib/api/coordenadores";
import {
  funcionariosApi,
  nucleosApi,
  supervisoesApi,
  turmasApi,
  type FuncionarioApi,
  type NucleoApi,
  type Paginated,
  type SupervisaoApi,
  type TurmaApi,
} from "@/lib/api/services";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { ModalGerarRelatorioMensal } from "@/components/supervisoes/ModalGerarRelatorioMensal";
import { PreviaRelatorioMensal } from "@/components/supervisoes/PreviaRelatorioMensal";
import { baixarCsv, formatarData, getMensagemErro } from "@/lib/utils";

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const avaliacaoScore: Record<string, number> = {
  otima: 5,
  boa: 4,
  regular: 3,
  ruim: 2,
  critica: 1,
};

const avaliacaoLabel: Record<string, string> = {
  otima: "Ótima",
  boa: "Boa",
  regular: "Regular",
  ruim: "Ruim",
  critica: "Crítica",
};

const avaliacaoTone: Record<string, "green" | "sky" | "amber" | "red" | "zinc"> = {
  otima: "green",
  boa: "sky",
  regular: "amber",
  ruim: "amber",
  critica: "red",
};

function mediaAvaliacao(sups: SupervisaoApi[], campo: keyof SupervisaoApi): string {
  const vals = sups
    .map((s) => s[campo] as string | null)
    .filter((v): v is string => !!v && !!avaliacaoScore[v]);
  if (vals.length === 0) return "—";
  const avg = vals.reduce((a, v) => a + avaliacaoScore[v], 0) / vals.length;
  if (avg >= 4.5) return "otima";
  if (avg >= 3.5) return "boa";
  if (avg >= 2.5) return "regular";
  if (avg >= 1.5) return "ruim";
  return "critica";
}

function calcularPercentualPresenca(sups: SupervisaoApi[]): string {
  const validas = sups.filter(
    (s) => (s.beneficiariosEsperados ?? 0) > 0 && s.beneficiariosPresentes != null,
  );
  if (validas.length === 0) return "—";
  const soma = validas.reduce(
    (acc, s) => acc + s.beneficiariosPresentes! / s.beneficiariosEsperados!,
    0,
  );
  return `${((soma / validas.length) * 100).toFixed(0)}%`;
}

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

export default function RelatorioMensalPage() {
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

  const anoAtual = new Date().getFullYear();
  const mesAtual = new Date().getMonth() + 1;

  const [filtros, setFiltros] = useState({
    ano: String(anoAtual),
    mes: String(mesAtual),
    nucleoId: "",
    coordenadorId: "",
  });
  const [modalAberto, setModalAberto] = useState(false);

  const {
    data: permissoes,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<{ supervisoesListar: boolean; relatoriosCriar: boolean }>(
    async () => {
      if (authLoading || !userId) {
        return { supervisoesListar: false, relatoriosCriar: false };
      }
      const sb = createClient();
      const [resSupListar, resRelCriar] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "supervisoes", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "relatorios", p_acao: "criar" }),
      ]);
      const erroRpc = [resSupListar.error, resRelCriar.error].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        supervisoesListar: Boolean(resSupListar.data),
        relatoriosCriar: Boolean(resRelCriar.data),
      };
    },
    [authLoading, userId],
  );

  const podeListar = !authLoading && !loadingPermissoes && Boolean(permissoes?.supervisoesListar);
  const podeCriarRelatorio = podeListar && Boolean(permissoes?.relatoriosCriar);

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

  const {
    data: funcsData,
    loading: loadingFuncs,
    error: erroFuncs,
    refetch: refetchFuncs,
  } = useQuery<Paginated<FuncionarioApi>>(
    () => {
      if (!podeListar) return Promise.resolve({ data: [], total: 0, page: 1, limit: 500 });
      return comMensagemErro(() => funcionariosApi.list({ limit: 500 }));
    },
    [podeListar],
  );

  const {
    data: turmasData,
    loading: loadingTurmas,
    error: erroTurmas,
    refetch: refetchTurmas,
  } = useQuery<Paginated<TurmaApi>>(
    () => {
      if (!podeListar) return Promise.resolve({ data: [], total: 0, page: 1, limit: 500 });
      return comMensagemErro(() => turmasApi.list({ limit: 500 }));
    },
    [podeListar],
  );

  const {
    data: coordenadoresData,
    error: erroCoords,
    refetch: refetchCoords,
  } = useQuery<Paginated<CoordenadorApi>>(
    () => {
      if (!podeListar || isCoordenador) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: 500 });
      }
      return comMensagemErro(() => coordenadoresApi.list({ limit: 500 }));
    },
    [podeListar, isCoordenador],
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

  const nucleoMap = useMemo(
    () => new Map(nucleosEscopo.map((n) => [n.id, n])),
    [nucleosEscopo],
  );

  const nucleoIdsEfetivos = useMemo<string[] | undefined>(() => {
    if (!prontoParaBuscar) return undefined;
    const permitidosIds = nucleosEscopo.map((n) => n.id);
    if (filtros.nucleoId) {
      return permitidosIds.includes(filtros.nucleoId) ? [filtros.nucleoId] : [];
    }
    if (isCoordenador || temFiltroGlobal) {
      return permitidosIds;
    }
    return undefined;
  }, [prontoParaBuscar, nucleosEscopo, filtros.nucleoId, isCoordenador, temFiltroGlobal]);

  const nucleoIdsKey = nucleoIdsEfetivos === undefined ? "*" : nucleoIdsEfetivos.join(",");

  const dataInicio = `${filtros.ano}-${String(filtros.mes).padStart(2, "0")}-01`;
  const ultimoDia = new Date(Number(filtros.ano), Number(filtros.mes), 0).getDate();
  const dataFim = `${filtros.ano}-${String(filtros.mes).padStart(2, "0")}-${String(
    ultimoDia,
  ).padStart(2, "0")}`;

  const {
    data: pageData,
    loading: loadingSups,
    error: erroSups,
    refetch: refetchSups,
  } = useQuery<Paginated<SupervisaoApi>>(
    () => {
      if (!prontoParaBuscar) {
        return Promise.resolve({ data: [], total: 0, page: 1, limit: 500 });
      }
      return comMensagemErro(() =>
        supervisoesApi.list({
          dataInicio,
          dataFim,
          nucleoIds: nucleoIdsEfetivos,
          coordenadorId: !isCoordenador && filtros.coordenadorId ? filtros.coordenadorId : undefined,
          status: "finalizada",
          limit: 500,
        }),
      );
    },
    [
      prontoParaBuscar,
      dataInicio,
      dataFim,
      nucleoIdsKey,
      isCoordenador,
      filtros.coordenadorId,
    ],
  );

  const professoresMap = useMemo(
    () =>
      (funcsData?.data ?? []).reduce<Record<string, string>>((acc, f) => {
        acc[f.id] = f.nomeCompleto;
        return acc;
      }, {}),
    [funcsData],
  );

  const turmasMap = useMemo(
    () =>
      (turmasData?.data ?? []).reduce<Record<string, TurmaApi[]>>((acc, t) => {
        if (!acc[t.nucleoId]) acc[t.nucleoId] = [];
        acc[t.nucleoId].push(t);
        return acc;
      }, {}),
    [turmasData],
  );

  const coordenadoresOpcoes = useMemo(
    () =>
      (coordenadoresData?.data ?? [])
        .slice()
        .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR")),
    [coordenadoresData],
  );

  const finalizadas = useMemo(
    () => (pageData?.data ?? []).filter((s) => s.status === "finalizada"),
    [pageData],
  );

  const coordenadorNome = useMemo(() => {
    if (isCoordenador) return user?.nome || "Coordenador";
    if (filtros.coordenadorId) {
      const escolhido = coordenadoresOpcoes.find((c) => c.id === filtros.coordenadorId);
      if (escolhido) return escolhido.nomeCompleto;
    }
    const nomesPeriodo = Array.from(
      new Set(finalizadas.map((s) => s.coordenador?.nome).filter(Boolean) as string[]),
    );
    if (nomesPeriodo.length === 1) return nomesPeriodo[0];
    return user?.nome || "Coordenação";
  }, [isCoordenador, user?.nome, filtros.coordenadorId, coordenadoresOpcoes, finalizadas]);

  const nucleoSelecionado = nucleosEscopo.find((n) => n.id === filtros.nucleoId);
  const regioesSugeridas = useMemo(
    () =>
      Array.from(
        new Set(
          finalizadas
            .map((s) => nucleoMap.get(s.nucleoId)?.regiao || s.nucleo?.regiao)
            .filter(Boolean) as string[],
        ),
      ),
    [finalizadas, nucleoMap],
  );
  const regiaoAtual = nucleoSelecionado?.regiao || regioesSugeridas.join(" / ") || "Palmas - TO";

  const porNucleo = useMemo(
    () =>
      finalizadas.reduce<Record<string, SupervisaoApi[]>>((acc, s) => {
        if (!acc[s.nucleoId]) acc[s.nucleoId] = [];
        acc[s.nucleoId].push(s);
        return acc;
      }, {}),
    [finalizadas],
  );

  const mediaPresencaLabel = useMemo(
    () => calcularPercentualPresenca(finalizadas),
    [finalizadas],
  );
  const gradeCumprida = finalizadas.filter((s) => s.gradeCumprida).length;
  const professorPresente = finalizadas.filter((s) => s.professorPresente).length;

  const limparFiltros = useCallback(() => {
    setFiltros({
      ano: String(anoAtual),
      mes: String(mesAtual),
      nucleoId: "",
      coordenadorId: "",
    });
  }, [anoAtual, mesAtual]);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroNucleos) refetchNucleos();
    if (erroFuncs) refetchFuncs();
    if (erroTurmas) refetchTurmas();
    if (erroCoords) refetchCoords();
    refetchSups();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroNucleos,
    refetchNucleos,
    erroFuncs,
    refetchFuncs,
    erroTurmas,
    refetchTurmas,
    erroCoords,
    refetchCoords,
    refetchSups,
  ]);

  const exportarCsv = useCallback(() => {
    if (finalizadas.length === 0) return;
    const mesPad = String(filtros.mes).padStart(2, "0");
    baixarCsv(
      `relatorio-mensal-supervisoes-${mesPad}-${filtros.ano}.csv`,
      [
        "Data",
        "Entrada",
        "Saída",
        "Núcleo",
        "Coordenador",
        "Presentes",
        "Esperados",
        "Percentual Presença",
        "Professor Presente",
        "Grade Cumprida",
        "Estrutura",
        "Materiais",
        "Uniformes",
        "Providências",
      ],
      finalizadas.map((s) => {
        const pct =
          (s.beneficiariosEsperados ?? 0) > 0 && s.beneficiariosPresentes != null
            ? `${((s.beneficiariosPresentes / s.beneficiariosEsperados!) * 100).toFixed(0)}%`
            : "";
        return [
          formatarData(s.dataSupervisao),
          s.horaEntrada,
          s.horaSaida ?? "",
          s.nucleo?.identificacao ?? "",
          s.coordenador?.nome ?? "",
          s.beneficiariosPresentes ?? "",
          s.beneficiariosEsperados ?? "",
          pct,
          s.professorPresente == null ? "" : s.professorPresente ? "Sim" : "Não",
          s.gradeCumprida == null ? "" : s.gradeCumprida ? "Sim" : "Não",
          s.estruturaAvaliacao ? avaliacaoLabel[s.estruturaAvaliacao] ?? s.estruturaAvaliacao : "",
          s.materiaisAvaliacao ? avaliacaoLabel[s.materiaisAvaliacao] ?? s.materiaisAvaliacao : "",
          s.uniformesAvaliacao ? avaliacaoLabel[s.uniformesAvaliacao] ?? s.uniformesAvaliacao : "",
          s.providenciasNecessarias ?? s.observacoesGerais ?? "",
        ];
      }),
    );
  }, [finalizadas, filtros.mes, filtros.ano]);

  const conflitoFiltrosNucleo = Boolean(
    filtros.nucleoId && !nucleosEscopo.some((n) => n.id === filtros.nucleoId),
  );
  const erroAtual = erroPermissoes || erroNucleos || erroSups || erroFuncs || erroTurmas || erroCoords;
  const loadingDados =
    authLoading ||
    loadingPermissoes ||
    (podeListar && (loadingNucleos || loadingSups || loadingFuncs || loadingTurmas));

  if (!authLoading && !loadingPermissoes && !podeListar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Relatório Mensal de Supervisões"
          description="Consolidado de supervisões finalizadas por período"
          actions={<LinkButton href="/supervisoes" variant="secondary">Voltar às supervisões</LinkButton>}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar o relatório mensal de supervisões.</span>
          </div>
        </Card>
      </div>
    );
  }

  const anosOpcoes = [anoAtual - 2, anoAtual - 1, anoAtual, anoAtual + 1];

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        title="Relatório Mensal de Supervisões"
        description={
          isCoordenador
            ? `Supervisões aos núcleos de ${coordenadorNome}`
            : "Consolidado de supervisões finalizadas por período"
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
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
              disabled={loadingDados || Boolean(erroAtual) || finalizadas.length === 0}
              className="flex items-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Exportar (CSV)</span>
            </Button>
            <LinkButton href="/supervisoes" variant="secondary">
              Voltar às supervisões
            </LinkButton>
            {podeCriarRelatorio && (
              <Button
                variant="primary"
                onClick={() => setModalAberto(true)}
                disabled={loadingDados || Boolean(erroAtual)}
                className="flex items-center gap-2"
              >
                <FileText className="h-4 w-4" />
                <span>GERAR RELATÓRIO MENSAL</span>
              </Button>
            )}
          </div>
        }
      />

      <div className="print:hidden">
        <FilterBar
          gridClassName={
            isCoordenador
              ? "grid grid-cols-1 gap-3.5 sm:grid-cols-3"
              : "grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
          }
          onClear={limparFiltros}
        >
          <Field label="Mês">
            <Select
              value={filtros.mes}
              onChange={(e) => setFiltros((f) => ({ ...f, mes: e.target.value }))}
            >
              {MESES.map((m, i) => (
                <option key={i + 1} value={String(i + 1)}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ano">
            <Select
              value={filtros.ano}
              onChange={(e) => setFiltros((f) => ({ ...f, ano: e.target.value }))}
            >
              {anosOpcoes.map((a) => (
                <option key={a} value={String(a)}>
                  {a}
                </option>
              ))}
            </Select>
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
          {!isCoordenador && (
            <Field label="Coordenador">
              <Select
                value={filtros.coordenadorId}
                onChange={(e) => setFiltros((f) => ({ ...f, coordenadorId: e.target.value }))}
              >
                <option value="">Todos</option>
                {coordenadoresOpcoes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nomeCompleto}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </FilterBar>
      </div>

      {erroAtual && (
        <Card className="p-4 border-red-200 bg-red-50 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao carregar relatório mensal: {erroAtual}</span>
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
        <Card className="p-4 border-amber-200 bg-amber-50 print:hidden">
          <div className="flex items-center gap-2 text-sm text-amber-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>O núcleo selecionado não pertence ao filtro de localização ou vínculo ativo.</span>
          </div>
        </Card>
      )}

      {loadingDados && (
        <Card className="py-10 text-center text-sm text-zinc-400">
          Carregando relatório mensal…
        </Card>
      )}

      {!loadingDados && !erroAtual && (
        <>
          {/* Cards de resumo */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
            <StatCard
              label={`Supervisões em ${MESES[Number(filtros.mes) - 1]} ${filtros.ano}`}
              value={finalizadas.length}
              tone="sky"
              icon={FileText}
            />
            <StatCard
              label="Média de presença"
              value={mediaPresencaLabel}
              tone="green"
              icon={Users}
            />
            <StatCard
              label="Grade cumprida"
              value={`${gradeCumprida}/${finalizadas.length}`}
              tone="zinc"
              icon={ClipboardCheck}
            />
            <StatCard
              label="Professor presente"
              value={`${professorPresente}/${finalizadas.length}`}
              tone="green"
              icon={CheckCircle2}
            />
          </div>

          {/* Pré-visualização do Relatório Oficial (Visível mesmo sem supervisões) */}
          <PreviaRelatorioMensal
            mes={Number(filtros.mes)}
            ano={Number(filtros.ano)}
            coordenadorNome={coordenadorNome}
            regiao={regiaoAtual}
            supervisoes={finalizadas}
            professoresMap={professoresMap}
            turmasMap={turmasMap}
            onGerarRelatorio={podeCriarRelatorio ? () => setModalAberto(true) : undefined}
          />

          {/* Detalhamento por Núcleo (quando houver supervisões no período) */}
          {Object.keys(porNucleo).length > 0 && (
            <Card className="print:hidden">
              <div className="px-5 py-4 border-b border-zinc-100">
                <h2 className="text-sm font-semibold text-zinc-800">Detalhamento por Núcleo</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 bg-zinc-50/50">
                      <th className="px-5 py-3">Núcleo</th>
                      <th className="px-5 py-3">Supervisões</th>
                      <th className="px-5 py-3">Média presença</th>
                      <th className="px-5 py-3">Estrutura</th>
                      <th className="px-5 py-3">Materiais</th>
                      <th className="px-5 py-3">Uniformes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(porNucleo).map(([nucleoId, sups]) => {
                      const nome =
                        nucleoMap.get(nucleoId)?.identificacao ??
                        sups[0]?.nucleo?.identificacao ??
                        nucleoId;
                      const avgPresenca = calcularPercentualPresenca(sups);
                      const estrutura = mediaAvaliacao(sups, "estruturaAvaliacao");
                      const materiais = mediaAvaliacao(sups, "materiaisAvaliacao");
                      const uniformes = mediaAvaliacao(sups, "uniformesAvaliacao");
                      return (
                        <tr
                          key={nucleoId}
                          className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                        >
                          <td className="px-5 py-3 font-medium text-zinc-800">{nome}</td>
                          <td className="px-5 py-3 text-zinc-600">{sups.length}</td>
                          <td className="px-5 py-3 font-semibold text-zinc-700">{avgPresenca}</td>
                          {[estrutura, materiais, uniformes].map((av, i) => (
                            <td key={i} className="px-5 py-3">
                              {av === "—" ? (
                                <span className="text-zinc-300">—</span>
                              ) : (
                                <Badge tone={avaliacaoTone[av] ?? "zinc"}>
                                  {avaliacaoLabel[av] ?? av}
                                </Badge>
                              )}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Lista completa */}
          {finalizadas.length > 0 && (
            <Card className="print:hidden">
              <div className="px-5 py-4 border-b border-zinc-100">
                <h2 className="text-sm font-semibold text-zinc-800">
                  Todas as supervisões ({finalizadas.length})
                </h2>
              </div>
              <div className="divide-y divide-zinc-100">
                {finalizadas.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-zinc-50"
                  >
                    <div>
                      <Link
                        href={`/supervisoes/${s.id}`}
                        className="text-sm font-medium text-sky-600 hover:underline"
                      >
                        {s.nucleo?.identificacao ?? "—"}
                      </Link>
                      <p className="text-xs text-zinc-400">
                        {formatarData(s.dataSupervisao)} · {s.coordenador?.nome ?? "—"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-zinc-500">
                      {s.beneficiariosPresentes != null && s.beneficiariosEsperados != null && (
                        <span>
                          {s.beneficiariosPresentes}/{s.beneficiariosEsperados} presentes
                        </span>
                      )}
                      <Badge tone="green">Finalizada</Badge>
                      <Link
                        href={`/supervisoes/${s.id}`}
                        className="text-sky-600 hover:underline font-medium"
                      >
                        Detalhes
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Modal de geração do Relatório Mensal em DOCX */}
          <ModalGerarRelatorioMensal
            isOpen={modalAberto}
            onClose={() => setModalAberto(false)}
            mes={Number(filtros.mes)}
            ano={Number(filtros.ano)}
            coordenadorNome={coordenadorNome}
            supervisoes={finalizadas}
            regioesSugeridas={regioesSugeridas}
            professoresMap={professoresMap}
            turmasMap={turmasMap}
          />
        </>
      )}
    </div>
  );
}
