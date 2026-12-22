"use client";

import { useCallback, useMemo } from "react";
import { AlertCircle, Download, RotateCcw } from "lucide-react";
import { Button, Card, CardHeader } from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { coordenadoresApi } from "@/lib/api/coordenadores";
import {
  beneficiariosApi,
  nucleosApi,
  type BeneficiarioApi,
  type NucleoApi,
} from "@/lib/api/services";
import { useQuery } from "@/lib/hooks/useQuery";
import { normalizarStatusBeneficiario } from "@/lib/status";
import { baixarCsv, getMensagemErro } from "@/lib/utils";
import type { FiltrosState } from "./FiltrosRelatorio";

interface Props {
  filtros: FiltrosState;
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

export function TabelaCidade({ filtros }: Props) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const isCoordenador = Boolean(user?.isCoordenador);

  const {
    objetoId: objetoGlobal,
    estado,
    cidade: cidadeGlobal,
    organizacaoId,
    nucleoId: filtroNucleoGlobal,
  } = useLocationFilter();

  const {
    data: nucleosBase,
    loading: loadingNucleos,
    error: erroNucleos,
    refetch: refetchNucleos,
  } = useQuery<NucleoApi[]>(
    async () => {
      if (authLoading) return [];
      try {
        if (isCoordenador) return await coordenadoresApi.getMeusNucleos();
        const res = await nucleosApi.list({
          objetoId: filtros.objetoId || undefined,
          limit: 500,
        });
        return res.data;
      } catch (err) {
        throw new Error(getMensagemErro(err));
      }
    },
    [authLoading, isCoordenador, userId, filtros.objetoId],
  );

  const temFiltroEscopo =
    isCoordenador ||
    Boolean(filtros.objetoId) ||
    objetoGlobal !== "Todos" ||
    estado !== "Todos" ||
    cidadeGlobal !== "Todas" ||
    organizacaoId !== "Todas" ||
    filtroNucleoGlobal !== "Todos";

  const nucleoIdsPermitidos = useMemo<string[] | undefined>(() => {
    if (authLoading || loadingNucleos) return undefined;
    const escopo = (nucleosBase ?? []).filter((n) => {
      if (filtros.objetoId && n.organizacao?.objetoId && n.organizacao.objetoId !== filtros.objetoId) {
        return false;
      }
      return nucleoBateFiltroGlobal(n, {
        objetoId: objetoGlobal,
        estado,
        cidade: cidadeGlobal,
        organizacaoId,
        nucleoIdGlobal: filtroNucleoGlobal,
      });
    });
    const ids = escopo.map((n) => n.id);
    if (filtros.nucleoId) {
      if (!temFiltroEscopo) return [filtros.nucleoId];
      return ids.includes(filtros.nucleoId) ? [filtros.nucleoId] : [];
    }
    return temFiltroEscopo ? ids : undefined;
  }, [
    authLoading,
    loadingNucleos,
    nucleosBase,
    filtros.objetoId,
    filtros.nucleoId,
    temFiltroEscopo,
    objetoGlobal,
    estado,
    cidadeGlobal,
    organizacaoId,
    filtroNucleoGlobal,
  ]);

  const nucleoIdsKey =
    nucleoIdsPermitidos === undefined ? "*" : nucleoIdsPermitidos.join(",");

  const {
    data: res,
    loading: loadingBeneficiarios,
    error: erroBeneficiarios,
    refetch: refetchBeneficiarios,
  } = useQuery<BeneficiarioApi[]>(
    async () => {
      if (authLoading || loadingNucleos) return [];
      try {
        return await beneficiariosApi.listAll({
          nucleoIds: nucleoIdsPermitidos,
          atividadeId: filtros.atividadeId || undefined,
          turmaId: filtros.turmaId || undefined,
          status: filtros.status || undefined,
        });
      } catch (err) {
        throw new Error(getMensagemErro(err));
      }
    },
    [
      authLoading,
      loadingNucleos,
      nucleoIdsKey,
      filtros.atividadeId,
      filtros.turmaId,
      filtros.status,
    ],
  );

  const beneficiarios = useMemo(() => res ?? [], [res]);

  const filtrados = useMemo(
    () =>
      beneficiarios.filter((b) => {
        if (filtros.status && normalizarStatusBeneficiario(b.status) !== filtros.status) {
          return false;
        }
        return true;
      }),
    [beneficiarios, filtros.status],
  );

  const linhas = useMemo(() => {
    const porCidade = filtrados.reduce<
      Record<string, { estado: string; total: number; ativos: number; pcd: number }>
    >((acc, b) => {
      const key = b.cidade?.trim() || "Não informada";
      const uf = b.estado?.trim() || "—";
      if (!acc[key]) acc[key] = { estado: uf, total: 0, ativos: 0, pcd: 0 };
      acc[key].total += 1;
      if (normalizarStatusBeneficiario(b.status) === "ativo") acc[key].ativos += 1;
      if (b.pcd) acc[key].pcd += 1;
      return acc;
    }, {});
    return Object.entries(porCidade).sort((a, b) => b[1].total - a[1].total);
  }, [filtrados]);

  const total = filtrados.length;
  const loading = authLoading || loadingNucleos || loadingBeneficiarios;
  const erroAtual = erroNucleos || erroBeneficiarios;

  const refetchTudo = useCallback(() => {
    if (erroNucleos) refetchNucleos();
    refetchBeneficiarios();
  }, [erroNucleos, refetchNucleos, refetchBeneficiarios]);

  const exportarCsv = useCallback(() => {
    if (linhas.length === 0) return;
    baixarCsv(
      "relatorio-beneficiarios-por-cidade.csv",
      ["Cidade", "Estado", "Total", "Ativos", "PCD", "Percentual (%)"],
      linhas.map(([cidade, dados]) => {
        const pct = total > 0 ? Math.round((dados.total / total) * 100) : 0;
        return [cidade, dados.estado, dados.total, dados.ativos, dados.pcd, `${pct}%`];
      }),
    );
  }, [linhas, total]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-zinc-700">Beneficiários por Cidade</h3>
            <span className="text-xs text-zinc-400">
              {loading ? "Carregando…" : `${total} total · ${linhas.length} cidade(s)`}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={exportarCsv}
            disabled={loading || Boolean(erroAtual) || linhas.length === 0}
            className="flex items-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar (CSV)</span>
          </Button>
        </div>
      </CardHeader>

      {erroAtual && (
        <div className="m-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Erro ao carregar distribuição por cidade: {erroAtual}</span>
          </div>
          <Button variant="outline" size="sm" onClick={refetchTudo}>
            <RotateCcw className="mr-1 h-3.5 w-3.5" />
            Tentar novamente
          </Button>
        </div>
      )}

      {loading && (
        <div className="px-5 py-8 text-center text-sm text-zinc-400">
          Carregando distribuição territorial…
        </div>
      )}

      {!loading && !erroAtual && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <th className="px-5 py-3">Cidade</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3">Ativos</th>
                <th className="px-5 py-3">PCD</th>
                <th className="px-5 py-3">% do total</th>
              </tr>
            </thead>
            <tbody>
              {linhas.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-zinc-400">
                    Nenhum resultado encontrado para os filtros selecionados.
                  </td>
                </tr>
              )}
              {linhas.map(([cidade, dados]) => {
                const pct = total > 0 ? Math.round((dados.total / total) * 100) : 0;
                return (
                  <tr
                    key={cidade}
                    className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                  >
                    <td className="px-5 py-3 font-medium text-zinc-800">{cidade}</td>
                    <td className="px-5 py-3 text-zinc-500">{dados.estado}</td>
                    <td className="px-5 py-3 font-medium text-zinc-700">{dados.total}</td>
                    <td className="px-5 py-3 text-green-700">{dados.ativos}</td>
                    <td className="px-5 py-3 text-sky-600">{dados.pcd}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 rounded-full bg-zinc-100">
                          <div
                            className="h-1.5 rounded-full bg-sky-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs text-zinc-500">{pct}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
