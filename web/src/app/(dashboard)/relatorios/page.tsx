"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  Archive,
  History,
  RotateCcw,
} from "lucide-react";
import { Button, Card, CardBody, PageHeader, Select, Input } from "@/components/ui";
import { FiltrosRelatorio, type FiltrosState } from "@/components/relatorios/FiltrosRelatorio";
import { TabelaPresenca } from "@/components/relatorios/TabelaPresenca";
import { TabelaRH } from "@/components/relatorios/TabelaRH";
import { TabelaCidade } from "@/components/relatorios/TabelaCidade";
import { PainelProntidao } from "@/components/relatorios/PainelProntidao";
import {
  RelatorioPrestacaoContasView,
  type PareceresPrestacaoContas,
  type SignatariosPrestacaoContas,
} from "@/components/relatorios/RelatorioPrestacaoContasView";
import {
  HistoricoRelatoriosModal,
  type RelatorioHistoricoItem,
} from "@/components/relatorios/HistoricoRelatoriosModal";
import { useAuth } from "@/components/providers/AuthProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useQuery } from "@/lib/hooks/useQuery";
import { createClient } from "@/lib/supabase/client";
import { cn, formatarData, getMensagemErro } from "@/lib/utils";
import {
  objetosApi,
  prestacaoContasApi,
  type ObjetoApi,
  type AlertaProntidao,
  type DadosRelatorioPrestacaoContas,
  type Paginated,
} from "@/lib/api/services";

type TipoRelatorio = "prestacao_contas" | "presenca" | "rh" | "cidade";

const TIPOS: { id: TipoRelatorio; label: string; desc: string; destaque?: boolean }[] = [
  {
    id: "prestacao_contas",
    label: "Prestação de Contas",
    desc: "Relatório de Execução Oficial (16 Seções)",
    destaque: true,
  },
  { id: "presenca", label: "Presença", desc: "Frequência individual e Diário de Classe" },
  { id: "rh", label: "Recursos Humanos", desc: "Pessoal por função e escala de trabalho" },
  { id: "cidade", label: "Por cidade", desc: "Distribuição geográfica e territorial" },
];

const FILTROS_INICIAL: FiltrosState = {
  objetoId: "",
  nucleoId: "",
  atividadeId: "",
  turmaId: "",
  status: "",
  dataInicio: "2026-01-01",
  dataFim: "2026-03-31",
};

export default function RelatoriosPage() {
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;

  const { t } = useDicionario();
  const termoObjeto = t("termoObjeto", "Objeto");

  const { objetoId: objetoGlobal } = useLocationFilter();

  const [tipo, setTipo] = useState<TipoRelatorio>("prestacao_contas");
  const [filtrosAux, setFiltrosAux] = useState<FiltrosState>(FILTROS_INICIAL);

  const [escolhaObjeto, setEscolhaObjeto] = useState<{ globalRef: string; id: string }>(() => ({
    globalRef: objetoGlobal,
    id: "",
  }));
  const [dataInicio, setDataInicio] = useState<string>("2026-01-01");
  const [dataFim, setDataFim] = useState<string>("2026-03-31");
  const [tipoPeriodo, setTipoPeriodo] = useState<string>("trimestral");

  const [snapshotAtivo, setSnapshotAtivo] = useState<RelatorioHistoricoItem | null>(null);
  const [salvandoRelatorio, setSalvandoRelatorio] = useState<boolean>(false);
  const [modalHistoricoAberto, setModalHistoricoAberto] = useState<boolean>(false);

  const {
    data: permissoes,
    loading: loadingPermissoes,
    error: erroPermissoes,
    refetch: refetchPermissoes,
  } = useQuery<{ visualizar: boolean; salvar: boolean }>(
    async () => {
      if (authLoading || !userId) return { visualizar: false, salvar: false };
      const sb = createClient();
      const [relVis, pcVis, relCriar, pcCriar] = await Promise.all([
        sb.rpc("has_permissao", { p_modulo: "relatorios", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "prestacao_contas", p_acao: "listar" }),
        sb.rpc("has_permissao", { p_modulo: "relatorios", p_acao: "criar" }),
        sb.rpc("has_permissao", { p_modulo: "prestacao_contas", p_acao: "criar" }),
      ]);
      const erroRpc = [relVis.error, pcVis.error, relCriar.error, pcCriar.error].find(Boolean);
      if (erroRpc) throw new Error(getMensagemErro(erroRpc));
      return {
        visualizar: Boolean(relVis.data) || Boolean(pcVis.data),
        salvar: Boolean(relCriar.data) || Boolean(pcCriar.data),
      };
    },
    [authLoading, userId],
  );

  const podeVisualizar = !authLoading && !loadingPermissoes && Boolean(permissoes?.visualizar);
  const podeSalvarHistorico = podeVisualizar && Boolean(permissoes?.salvar);

  const {
    data: objetosData,
    loading: loadingObjetos,
    error: erroObjetos,
    refetch: refetchObjetos,
  } = useQuery<Paginated<ObjetoApi>>(
    async () => {
      if (!podeVisualizar) return { data: [], total: 0, page: 1, limit: 100 };
      try {
        return await objetosApi.list({ limit: 100 });
      } catch (err) {
        throw new Error(getMensagemErro(err));
      }
    },
    [podeVisualizar],
  );

  const objetos = useMemo(() => objetosData?.data ?? [], [objetosData]);

  const objetoAoVivoId = useMemo(() => {
    if (escolhaObjeto.globalRef === objetoGlobal && escolhaObjeto.id) {
      return escolhaObjeto.id;
    }
    if (objetoGlobal !== "Todos" && objetos.some((o) => o.id === objetoGlobal)) {
      return objetoGlobal;
    }
    return objetos[0]?.id ?? "";
  }, [escolhaObjeto, objetoGlobal, objetos]);

  const objetoExibidoId = snapshotAtivo ? snapshotAtivo.objeto_id : objetoAoVivoId;
  const dataInicioExibida = snapshotAtivo ? snapshotAtivo.data_inicio : dataInicio;
  const dataFimExibida = snapshotAtivo ? snapshotAtivo.data_fim : dataFim;
  const tipoPeriodoExibido = snapshotAtivo ? snapshotAtivo.tipo_periodo : tipoPeriodo;

  const filtrosAuxEfetivos = useMemo<FiltrosState>(
    () => ({
      ...filtrosAux,
      objetoId:
        filtrosAux.objetoId ||
        (objetoGlobal !== "Todos" ? objetoGlobal : objetoAoVivoId),
    }),
    [filtrosAux, objetoGlobal, objetoAoVivoId],
  );

  const prontoParaCompilarAoVivo =
    podeVisualizar &&
    !loadingObjetos &&
    !erroObjetos &&
    tipo === "prestacao_contas" &&
    !snapshotAtivo &&
    Boolean(objetoAoVivoId);

  const {
    data: compilacaoAoVivo,
    loading: loadingCompilacao,
    error: erroCompilacao,
    refetch: refetchCompilacao,
  } = useQuery<{
    dados: DadosRelatorioPrestacaoContas | null;
    alertas: AlertaProntidao[];
  }>(
    async () => {
      if (!prontoParaCompilarAoVivo) return { dados: null, alertas: [] };
      try {
        const [dados, alertas] = await Promise.all([
          prestacaoContasApi.obterDadosRelatorio(
            objetoAoVivoId,
            dataInicio,
            dataFim,
            tipoPeriodo,
          ),
          prestacaoContasApi.verificarProntidao(objetoAoVivoId, dataInicio, dataFim),
        ]);
        return { dados, alertas };
      } catch (err) {
        throw new Error(getMensagemErro(err));
      }
    },
    [prontoParaCompilarAoVivo, objetoAoVivoId, dataInicio, dataFim, tipoPeriodo],
  );

  const dadosRelatorio = snapshotAtivo
    ? snapshotAtivo.dados_snapshot
    : (compilacaoAoVivo?.dados ?? null);
  const alertasProntidao = snapshotAtivo ? [] : (compilacaoAoVivo?.alertas ?? []);
  const loadingDados =
    authLoading ||
    loadingPermissoes ||
    (podeVisualizar &&
      (loadingObjetos || (prontoParaCompilarAoVivo && loadingCompilacao)));
  const erroAtual = erroPermissoes || erroObjetos || (!snapshotAtivo ? erroCompilacao : null);

  const refetchTudo = useCallback(() => {
    if (erroPermissoes) refetchPermissoes();
    if (erroObjetos) refetchObjetos();
    if (!snapshotAtivo) refetchCompilacao();
  }, [
    erroPermissoes,
    refetchPermissoes,
    erroObjetos,
    refetchObjetos,
    snapshotAtivo,
    refetchCompilacao,
  ]);

  const sairModoSnapshot = useCallback(() => {
    if (!snapshotAtivo) return;
    setEscolhaObjeto({ globalRef: objetoGlobal, id: snapshotAtivo.objeto_id });
    setDataInicio(snapshotAtivo.data_inicio);
    setDataFim(snapshotAtivo.data_fim);
    setTipoPeriodo(snapshotAtivo.tipo_periodo);
    setSnapshotAtivo(null);
  }, [snapshotAtivo, objetoGlobal]);

  async function handleSalvarRelatorio(
    pareceres: Required<PareceresPrestacaoContas>,
    signatarios: Required<SignatariosPrestacaoContas>,
  ) {
    if (!dadosRelatorio || !objetoExibidoId) return;
    setSalvandoRelatorio(true);
    try {
      await prestacaoContasApi.salvarRelatorioEmitido({
        objetoId: objetoExibidoId,
        dataInicio: dataInicioExibida,
        dataFim: dataFimExibida,
        tipoPeriodo: tipoPeriodoExibido,
        dadosSnapshot: dadosRelatorio,
        pareceres,
        signatarios,
        emitidoPorId: user?.id,
      });
      toast.success("Relatório de Prestação de Contas arquivado no histórico!");
    } catch (err) {
      toast.error("Erro ao salvar relatório: " + getMensagemErro(err));
    } finally {
      setSalvandoRelatorio(false);
    }
  }

  function handleCarregarRelatorioSalvo(relatorio: RelatorioHistoricoItem) {
    if (!relatorio.dados_snapshot) {
      toast.error("Esta emissão não possui dados arquivados para visualização.");
      return;
    }
    setTipo("prestacao_contas");
    setSnapshotAtivo(relatorio);
    toast.info(
      `Exibindo emissão salva de ${formatarData(relatorio.data_inicio)} a ${formatarData(
        relatorio.data_fim,
      )}.`,
    );
  }

  if (!authLoading && !loadingPermissoes && !podeVisualizar && !erroPermissoes) {
    return (
      <div className="flex flex-col gap-6 pb-12">
        <PageHeader
          title="Relatórios & Prestação de Contas"
          description={`Gere o Relatório Oficial de Execução do ${termoObjeto} e relatórios operacionais consolidados`}
        />
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm text-amber-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Seu perfil não possui permissão para visualizar relatórios.</span>
          </div>
        </Card>
      </div>
    );
  }

  const viewKey = snapshotAtivo
    ? `snap-${snapshotAtivo.id}`
    : `live-${objetoExibidoId}-${dataInicioExibida}-${dataFimExibida}-${tipoPeriodoExibido}`;

  return (
    <div className="flex flex-col gap-6 print:gap-0">
      <div className="print:hidden">
        <PageHeader
          title="Relatórios & Prestação de Contas"
          description={`Gere o Relatório Oficial de Execução do ${termoObjeto} e relatórios operacionais consolidados`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {tipo === "prestacao_contas" && !snapshotAtivo && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={refetchTudo}
                  disabled={loadingDados}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Atualizar
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setModalHistoricoAberto(true)}
              >
                <History className="mr-1.5 h-3.5 w-3.5" />
                Histórico de Emissões
              </Button>
            </div>
          }
        />
      </div>

      {/* Seletor de Tipo de Relatório */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
        {TIPOS.map((tipoItem) => (
          <button
            key={tipoItem.id}
            type="button"
            onClick={() => setTipo(tipoItem.id)}
            className={cn(
              "flex flex-col gap-0.5 rounded-xl border p-3 text-left text-sm transition-colors cursor-pointer",
              tipo === tipoItem.id
                ? "border-sky-500 bg-sky-50 text-sky-900 shadow-sm"
                : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50",
              tipoItem.destaque && tipo !== tipoItem.id && "border-sky-200 bg-sky-50/30",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs">{tipoItem.label}</span>
              {tipoItem.destaque && (
                <span className="rounded bg-sky-100 px-1 py-0.2 text-[9px] font-bold text-sky-700">
                  OFICIAL
                </span>
              )}
            </div>
            <span
              className={cn(
                "text-[11px]",
                tipo === tipoItem.id ? "text-sky-700" : "text-zinc-400",
              )}
            >
              {tipoItem.desc}
            </span>
          </button>
        ))}
      </div>

      {erroAtual && (
        <Card className="p-4 border-red-200 bg-red-50 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Erro ao compilar relatório: {erroAtual}</span>
            </div>
            <Button variant="outline" size="sm" onClick={refetchTudo}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        </Card>
      )}

      {/* SEÇÃO 1: PRESTAÇÃO DE CONTAS OFICIAL */}
      {tipo === "prestacao_contas" && (
        <div className="flex flex-col gap-6">
          {snapshotAtivo && (
            <Card className="p-4 border-sky-300 bg-sky-50 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-sky-900">
                <div className="flex items-center gap-2">
                  <Archive className="h-4 w-4 shrink-0 text-sky-700" />
                  <span>
                    <strong>Visualizando versão salva do histórico</strong> — emitida em{" "}
                    {formatarData(snapshotAtivo.created_at, true)}
                    {snapshotAtivo.usuarios?.nome_completo
                      ? ` por ${snapshotAtivo.usuarios.nome_completo}`
                      : ""}
                    . Os números abaixo estão congelados conforme a data da emissão.
                  </span>
                </div>
                <Button variant="outline" size="sm" onClick={sairModoSnapshot}>
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Voltar aos dados atuais
                </Button>
              </div>
            </Card>
          )}

          {/* Barra de Filtros e Parâmetros da Prestação de Contas */}
          <Card className="print:hidden">
            <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-zinc-700">
                  {termoObjeto} / Parceria
                </label>
                <Select
                  value={objetoExibidoId}
                  onChange={(e) => {
                    const novoId = e.target.value;
                    if (snapshotAtivo) {
                      setDataInicio(snapshotAtivo.data_inicio);
                      setDataFim(snapshotAtivo.data_fim);
                      setTipoPeriodo(snapshotAtivo.tipo_periodo);
                      setSnapshotAtivo(null);
                    }
                    setEscolhaObjeto({ globalRef: objetoGlobal, id: novoId });
                  }}
                  className="mt-1"
                >
                  {objetos.length === 0 && <option value="">Nenhuma parceria disponível</option>}
                  {objetos.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome} ({o.termoDeFomento || "Termo de Colaboração"})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-700">Período de Execução</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <Input
                    type="date"
                    value={dataInicioExibida}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (snapshotAtivo) {
                        setEscolhaObjeto({ globalRef: objetoGlobal, id: snapshotAtivo.objeto_id });
                        setDataFim(snapshotAtivo.data_fim);
                        setTipoPeriodo(snapshotAtivo.tipo_periodo);
                        setSnapshotAtivo(null);
                      }
                      setDataInicio(val);
                    }}
                    className="text-xs"
                  />
                  <Input
                    type="date"
                    value={dataFimExibida}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (snapshotAtivo) {
                        setEscolhaObjeto({ globalRef: objetoGlobal, id: snapshotAtivo.objeto_id });
                        setDataInicio(snapshotAtivo.data_inicio);
                        setTipoPeriodo(snapshotAtivo.tipo_periodo);
                        setSnapshotAtivo(null);
                      }
                      setDataFim(val);
                    }}
                    className="text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-zinc-700">Periodicidade</label>
                <Select
                  value={tipoPeriodoExibido}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (snapshotAtivo) {
                      setEscolhaObjeto({ globalRef: objetoGlobal, id: snapshotAtivo.objeto_id });
                      setDataInicio(snapshotAtivo.data_inicio);
                      setDataFim(snapshotAtivo.data_fim);
                      setSnapshotAtivo(null);
                    }
                    setTipoPeriodo(val);
                  }}
                  className="mt-1 text-xs"
                >
                  <option value="mensal">Mensal</option>
                  <option value="trimestral">Trimestral (Padrão)</option>
                  <option value="semestral">Semestral</option>
                  <option value="anual">Anual (Consolidado)</option>
                </Select>
              </div>
            </CardBody>
          </Card>

          {/* Painel de Prontidão Operacional (somente dados ao vivo) */}
          {!snapshotAtivo && (
            <div className="print:hidden">
              <PainelProntidao alertas={alertasProntidao} loading={loadingDados} />
            </div>
          )}

          {/* Documento do Relatório Oficial */}
          {loadingDados && (
            <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center text-zinc-500 animate-pulse">
              Compilando dados das 16 seções do Relatório de Prestação de Contas...
            </div>
          )}

          {!loadingDados && !erroAtual && dadosRelatorio && (
            <RelatorioPrestacaoContasView
              key={viewKey}
              dados={dadosRelatorio}
              pareceresIniciais={snapshotAtivo?.pareceres ?? null}
              signatariosIniciais={snapshotAtivo?.signatarios ?? null}
              onSalvar={podeSalvarHistorico ? handleSalvarRelatorio : undefined}
              salvando={salvandoRelatorio}
            />
          )}
        </div>
      )}

      {/* SEÇÃO 2: RELATÓRIOS OPERACIONAIS AUXILIARES */}
      {tipo !== "prestacao_contas" && (
        <div className="flex flex-col gap-5">
          <FiltrosRelatorio filtros={filtrosAuxEfetivos} onChange={setFiltrosAux} />

          <div className="w-full">
            {tipo === "presenca" && <TabelaPresenca filtros={filtrosAuxEfetivos} />}
            {tipo === "rh" && <TabelaRH filtros={filtrosAuxEfetivos} />}
            {tipo === "cidade" && <TabelaCidade filtros={filtrosAuxEfetivos} />}
          </div>
        </div>
      )}

      {/* Modal de Histórico */}
      <HistoricoRelatoriosModal
        objetoId={objetoExibidoId}
        objetos={objetos}
        isOpen={modalHistoricoAberto}
        onClose={() => setModalHistoricoAberto(false)}
        onCarregarRelatorio={handleCarregarRelatorioSalvo}
      />
    </div>
  );
}
