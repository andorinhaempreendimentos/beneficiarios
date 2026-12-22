"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  Eye,
  History,
  RotateCcw,
  X,
} from "lucide-react";
import { Badge, Button, Input, Select } from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import {
  prestacaoContasApi,
  type DadosRelatorioPrestacaoContas,
} from "@/lib/api/prestacaoContas";
import type { ObjetoApi } from "@/lib/api/services";
import type {
  PareceresPrestacaoContas,
  SignatariosPrestacaoContas,
} from "./RelatorioPrestacaoContasView";
import { baixarCsv, formatarData, getMensagemErro } from "@/lib/utils";

export interface RelatorioHistoricoItem {
  id: string;
  objeto_id: string;
  data_inicio: string;
  data_fim: string;
  tipo_periodo: string;
  dados_snapshot: DadosRelatorioPrestacaoContas | null;
  pareceres?: PareceresPrestacaoContas | null;
  signatarios?: SignatariosPrestacaoContas | null;
  emitido_por_id?: string | null;
  status?: string | null;
  created_at: string;
  objetos?: { id?: string; nome?: string; termo_de_fomento?: string | null } | null;
  usuarios?: { nome_completo?: string | null } | null;
}

interface HistoricoRelatoriosModalProps {
  objetoId?: string;
  objetos?: ObjetoApi[];
  isOpen: boolean;
  onClose: () => void;
  onCarregarRelatorio: (relatorio: RelatorioHistoricoItem) => void;
}

const PERIODO_LABEL: Record<string, string> = {
  mensal: "Mensal",
  trimestral: "Trimestral",
  semestral: "Semestral",
  anual: "Anual",
};

export function HistoricoRelatoriosModal({
  objetos = [],
  isOpen,
  onClose,
  onCarregarRelatorio,
}: HistoricoRelatoriosModalProps) {
  const [filtroObjetoId, setFiltroObjetoId] = useState<string>("");
  const [filtroTipoPeriodo, setFiltroTipoPeriodo] = useState<string>("");
  const [busca, setBusca] = useState<string>("");

  const {
    data: relatoriosData,
    loading,
    error: erroHistorico,
    refetch,
  } = useQuery<RelatorioHistoricoItem[]>(
    async () => {
      if (!isOpen) return [];
      try {
        const res = await prestacaoContasApi.listarHistorico({
          objetoId: filtroObjetoId || undefined,
          tipoPeriodo: filtroTipoPeriodo || undefined,
        });
        return res as unknown as RelatorioHistoricoItem[];
      } catch (err) {
        throw new Error(getMensagemErro(err));
      }
    },
    [isOpen, filtroObjetoId, filtroTipoPeriodo],
  );

  const relatoriosFiltrados = useMemo(() => {
    const lista = relatoriosData ?? [];
    const termo = busca.trim().toLowerCase();
    if (!termo) return lista;
    return lista.filter((r) => {
      const nomeObj = (r.objetos?.nome ?? "").toLowerCase();
      const autor = (r.usuarios?.nome_completo ?? "").toLowerCase();
      const periodo = `${formatarData(r.data_inicio)} ${formatarData(r.data_fim)}`.toLowerCase();
      const tipo = (PERIODO_LABEL[r.tipo_periodo] ?? r.tipo_periodo).toLowerCase();
      return (
        nomeObj.includes(termo) ||
        autor.includes(termo) ||
        periodo.includes(termo) ||
        tipo.includes(termo)
      );
    });
  }, [relatoriosData, busca]);

  const exportarCsv = useCallback(() => {
    if (relatoriosFiltrados.length === 0) return;
    baixarCsv(
      "historico-emissoes-relatorios.csv",
      [
        "Parceria / Objeto",
        "Início do Período",
        "Fim do Período",
        "Periodicidade",
        "Emitido em",
        "Emitido por",
        "Status",
      ],
      relatoriosFiltrados.map((r) => [
        r.objetos?.nome ?? "",
        formatarData(r.data_inicio),
        formatarData(r.data_fim),
        PERIODO_LABEL[r.tipo_periodo] ?? r.tipo_periodo,
        formatarData(r.created_at, true),
        r.usuarios?.nome_completo || "Autor não registrado",
        r.status ?? "emitido",
      ]),
    );
  }, [relatoriosFiltrados]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl max-h-[88vh] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-sky-600" />
            <div>
              <h3 className="text-base font-bold text-zinc-900">
                Histórico de Relatórios de Prestação de Contas Salvos
              </h3>
              <p className="text-xs text-zinc-500">
                Consulte, exporte ou reabra emissões congeladas anteriores
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={refetch}
              disabled={loading}
              className="flex items-center gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Atualizar</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={exportarCsv}
              disabled={loading || Boolean(erroHistorico) || relatoriosFiltrados.length === 0}
              className="flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-b border-zinc-100 bg-zinc-50/70 px-6 py-3 sm:grid-cols-3">
          <div>
            <label className="text-[11px] font-semibold text-zinc-600 block mb-1">
              Parceria / Objeto
            </label>
            <Select
              value={filtroObjetoId}
              onChange={(e) => setFiltroObjetoId(e.target.value)}
              className="text-xs h-9"
            >
              <option value="">Todas as parcerias</option>
              {objetos.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nome}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-zinc-600 block mb-1">
              Periodicidade
            </label>
            <Select
              value={filtroTipoPeriodo}
              onChange={(e) => setFiltroTipoPeriodo(e.target.value)}
              className="text-xs h-9"
            >
              <option value="">Todas</option>
              <option value="mensal">Mensal</option>
              <option value="trimestral">Trimestral</option>
              <option value="semestral">Semestral</option>
              <option value="anual">Anual</option>
            </Select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-zinc-600 block mb-1">
              Busca rápida
            </label>
            <Input
              placeholder="Parceria, autor ou data…"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="text-xs h-9"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {erroHistorico && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Erro ao carregar histórico: {erroHistorico}</span>
              </div>
              <Button variant="outline" size="sm" onClick={refetch}>
                Tentar novamente
              </Button>
            </div>
          )}

          {loading && (
            <div className="py-8 text-center text-xs text-zinc-400">
              Carregando histórico de relatórios...
            </div>
          )}

          {!loading && !erroHistorico && relatoriosFiltrados.length === 0 && (
            <div className="py-8 text-center text-xs text-zinc-400">
              Nenhum relatório de prestação de contas encontrado para os filtros selecionados.
            </div>
          )}

          {!loading &&
            !erroHistorico &&
            relatoriosFiltrados.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 p-4 hover:border-sky-300 hover:bg-sky-50/30 transition-colors"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {r.objetos?.nome && (
                      <span className="text-xs font-bold text-sky-900">
                        {r.objetos.nome}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-zinc-800">
                      Período: {formatarData(r.data_inicio)} a {formatarData(r.data_fim)}
                    </span>
                    <Badge tone="sky">
                      {PERIODO_LABEL[r.tipo_periodo] ?? r.tipo_periodo}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-zinc-500">
                    Emitido em {formatarData(r.created_at, true)}{" "}
                    {r.usuarios?.nome_completo
                      ? `por ${r.usuarios.nome_completo}`
                      : "(autor não registrado)"}
                  </span>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={!r.dados_snapshot}
                  onClick={() => {
                    onCarregarRelatorio(r);
                    onClose();
                  }}
                >
                  <Eye className="mr-1 h-3.5 w-3.5" />
                  Visualizar Snapshot
                </Button>
              </div>
            ))}
        </div>

        <div className="border-t border-zinc-200 px-6 py-3 flex items-center justify-between">
          <span className="text-xs text-zinc-400">
            {loading ? "Carregando…" : `${relatoriosFiltrados.length} emissão(ões)`}
          </span>
          <Button variant="outline" size="sm" onClick={onClose}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}
