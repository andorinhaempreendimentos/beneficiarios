"use client";

import { useState, useMemo } from "react";
import { Building2, ClipboardList, Dumbbell, FileBarChart, Link2, MapPin, Package, Plus, ShieldCheck, UserCheck, UserPlus, Users, UsersRound } from "lucide-react";
import Link from "next/link";
import { Badge, Card, CardBody, CardHeader, StatCard } from "@/components/ui";
import { useQuery } from "@/lib/hooks/useQuery";
import {
  dashboardApi,
  nucleosApi,
  atividadesApi,
  turmasApi,
  organizacoesApi,
  objetosApi,
  calcularOcupacaoPercentual,
  isObjetoVigente,
  type DashboardResumo,
  type NucleoApi,
  type AtividadeApi,
  type TurmaApi,
  type OrganizacaoApi,
  type ObjetoApi,
} from "@/lib/api/services";
import { formatarData } from "@/lib/utils";
import { statusBeneficiarioTone, statusBeneficiarioLabel, normalizarStatusBeneficiario } from "@/lib/status";
import { useLocationFilter } from "@/components/providers/LocationFilterProvider";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import { ModalLinksInscricao } from "@/components/inscricoes/ModalLinksInscricao";
import { normalizarNucleoLocalizacao } from "@/lib/location";
import { MapaPolos } from "@/components/dashboard/MapaPolos";

const VAZIO: DashboardResumo = {
  beneficiariosAtivos: 0, beneficiariosSemTurma: 0, totalBeneficiarios: 0, nucleosAtivos: 0, totalNucleos: 0,
  totalObjetos: 0, objetosVigentes: 0, totalOrganizacoes: 0, organizacoesAtivas: 0,
  funcionariosAtivos: 0, funcionariosLicenca: 0, totalTurmas: 0, totalVagas: 0,
  totalOcupadas: 0, vagasLivres: 0, ocupacaoGlobal: 0, totalModalidades: 0,
  topNucleos: [], distribuicaoPorModalidade: [], recentes: [],
};

export default function DashboardPage() {
  const { estado, cidade, organizacaoId, nucleoId } = useLocationFilter();
  const { t } = useDicionario();
  const [modalLinksOpen, setModalLinksOpen] = useState(false);

  const { data, loading } = useQuery<DashboardResumo>(() => dashboardApi.resumo(), []);
  const { data: nucleosRes } = useQuery(() => nucleosApi.list({ limit: 200 }), []);
  const { data: atividadesData } = useQuery(() => atividadesApi.list({ limit: 200 }), []);
  const { data: turmasData } = useQuery(() => turmasApi.list({ limit: 200 }), []);
  const { data: organizacoesData } = useQuery(() => organizacoesApi.list({ limit: 200 }), []);
  const { data: objetosData } = useQuery(() => objetosApi.list({ limit: 200 }), []);

  const rawNucleos = nucleosRes?.data ?? [];
  const atividades = atividadesData?.data ?? [];
  const turmas = turmasData?.data ?? [];
  const rRaw = data ?? VAZIO;

  // Filtrar resumos e dados conforme estado, cidade, organização e núcleo selecionados na sessão
  const { resumoFiltrado, nucleosMapeados } = useMemo(() => {
    const nucleosComUf = rawNucleos.map(normalizarNucleoLocalizacao);

    if (estado === "Todos" && cidade === "Todas" && organizacaoId === "Todas" && nucleoId === "Todos") {
      return { resumoFiltrado: rRaw, nucleosMapeados: nucleosComUf };
    }

    const nucleosFiltrados = nucleosComUf.filter((n) => {
      if (organizacaoId && organizacaoId !== "Todas" && n.organizacaoId !== organizacaoId) {
        return false;
      }
      if (nucleoId && nucleoId !== "Todos" && n.id !== nucleoId) {
        return false;
      }
      const bateEstado = estado === "Todos" || n.estadoUf === estado;
      const bateCidade = cidade === "Todas" || n.cidadeNome === cidade;
      return bateEstado && bateCidade;
    });

    const idsFiltrados = new Set(nucleosFiltrados.map((n) => n.id));

    // Mapa de núcleos filtrados
    const mapaNucleosFiltrados = (rRaw.mapaNucleos || []).filter((n) => idsFiltrados.has(n.id));

    // Beneficiários únicos filtrados por núcleo (ativos, sem turma e total)
    const benefPorNucleo = rRaw.beneficiariosPorNucleo || {};
    let benefAtivosFiltrado = 0;
    let benefSemTurmaFiltrado = 0;
    let benefTotalFiltrado = 0;
    for (const nid of idsFiltrados) {
      const b = benefPorNucleo[nid];
      if (b) {
        benefAtivosFiltrado += b.ativos;
        benefSemTurmaFiltrado += b.semTurma;
        benefTotalFiltrado += b.total;
      }
    }

    // Top núcleos filtrados (reordenados entre os núcleos do recorte selecionado)
    const topNucleosFiltrados = nucleosFiltrados
      .map((n) => ({
        id: n.id,
        identificacao: n.identificacao,
        beneficiariosAtivos: benefPorNucleo[n.id]?.ativos ?? 0,
      }))
      .sort((a, b) => b.beneficiariosAtivos - a.beneficiariosAtivos)
      .slice(0, 5);

    // Recentes por nucleoId (ID, não texto)
    const recentesFiltrados = rRaw.recentes.filter(
      (rec) => rec.nucleoId && idsFiltrados.has(rec.nucleoId)
    );

    // Turmas e vagas filtradas (somente matrículas ativas em turmas dos núcleos filtrados)
    const totalVagasFiltrado = mapaNucleosFiltrados.reduce((acc, n) => acc + n.totalVagas, 0);
    const totalOcupadasFiltrado = mapaNucleosFiltrados.reduce((acc, n) => acc + n.totalMatriculados, 0);
    const vagasLivresFiltrado = Math.max(0, totalVagasFiltrado - totalOcupadasFiltrado);
    const ocupacaoFiltrada = calcularOcupacaoPercentual(totalOcupadasFiltrado, totalVagasFiltrado);

    // Total de turmas filtradas
    const turmasPorNucleo = rRaw.turmasPorNucleo || {};
    let totalTurmasFiltrado = 0;
    for (const nid of idsFiltrados) {
      const tn = turmasPorNucleo[nid];
      if (tn) totalTurmasFiltrado += tn.total;
    }

    // Funcionários filtrados por núcleo; inclui equipe sem núcleo fixo nos recortes macro (UF/cidade/org)
    const funcPorNucleo = rRaw.funcionariosPorNucleo || {};
    let funcAtivosFiltrado = 0;
    let funcLicencaFiltrado = 0;
    for (const nid of idsFiltrados) {
      const f = funcPorNucleo[nid];
      if (f) {
        funcAtivosFiltrado += f.ativos;
        funcLicencaFiltrado += f.licenca;
      }
    }
    if (nucleoId === "Todos" && nucleosFiltrados.length > 0 && rRaw.funcionariosSemNucleo) {
      funcAtivosFiltrado += rRaw.funcionariosSemNucleo.ativos;
      funcLicencaFiltrado += rRaw.funcionariosSemNucleo.licenca;
    }

    // Organizações únicas e ativas dos núcleos filtrados
    const orgIdsFiltrados = new Set(nucleosFiltrados.map((n) => n.organizacaoId).filter(Boolean));
    if (
      orgIdsFiltrados.size === 0 &&
      organizacaoId &&
      organizacaoId !== "Todas" &&
      estado === "Todos" &&
      cidade === "Todas" &&
      nucleoId === "Todos"
    ) {
      orgIdsFiltrados.add(organizacaoId);
    }
    const orgsFiltradas = (rRaw.organizacoes || []).filter((org) => orgIdsFiltrados.has(org.id));
    const totalOrganizacoesFiltrado = orgIdsFiltrados.size;
    const organizacoesAtivasFiltrado = orgsFiltradas.filter((org) => org.status === "ativa").length;

    // Objetos e objetos vigentes vinculados às organizações filtradas
    const objetoIdsDasOrgs = new Set(orgsFiltradas.map((org) => org.objetoId).filter(Boolean));
    const objetosFiltrados = (rRaw.objetosResumo || []).filter(
      (obj) => (obj.organizacaoId && orgIdsFiltrados.has(obj.organizacaoId)) || objetoIdsDasOrgs.has(obj.id)
    );
    const totalObjetosFiltrado = objetosFiltrados.length;
    const objetosVigentesFiltrado = objetosFiltrados.filter((obj) => isObjetoVigente(obj)).length;

    // Distribuição por modalidade filtrada por turmas dos núcleos selecionados
    const matriculasPorTurma = rRaw.matriculasPorTurma || {};
    const turmasFiltradas = turmas.filter((t: any) => idsFiltrados.has(t.nucleoId || t.nucleo_id));
    const modalidadeMap = new Map<string, { id: string; nome: string; total: number }>();
    for (const dist of rRaw.distribuicaoPorModalidade) {
      modalidadeMap.set(dist.id, { ...dist, total: 0 });
    }

    let totalDiretaFiltrada = 0;
    for (const t of turmasFiltradas) {
      const atId = (t as any).atividadeId || (t as any).atividade_id;
      const count = matriculasPorTurma[(t as any).id] ?? 0;
      if (count > 0 && atId && modalidadeMap.has(atId)) {
        modalidadeMap.get(atId)!.total += count;
        totalDiretaFiltrada += count;
      }
    }

    // Se ainda não há matrículas diretas em turmas, distribui com base nos alunos matriculados por núcleo
    if (totalDiretaFiltrada === 0) {
      const nucleoAtividade = new Map<string, string>();
      for (const t of turmasFiltradas) {
        const nid = (t as any).nucleoId || (t as any).nucleo_id;
        const atId = (t as any).atividadeId || (t as any).atividade_id;
        if (nid && atId && !nucleoAtividade.has(nid)) {
          nucleoAtividade.set(nid, atId);
        }
      }
      for (const n of mapaNucleosFiltrados) {
        const atId = nucleoAtividade.get(n.id) || (n.atividadeIds && n.atividadeIds[0]);
        if (atId && modalidadeMap.has(atId)) {
          modalidadeMap.get(atId)!.total += n.totalMatriculados || 0;
        }
      }
    }

    const distribuicaoFiltrada = Array.from(modalidadeMap.values())
      .filter((m) => m.total > 0)
      .sort((a, b) => b.total - a.total);

    const nucleosAtivosCount = nucleosFiltrados.filter((n) => n.emFuncionamento !== false).length;

    const rFiltrado: DashboardResumo = {
      ...rRaw,
      totalObjetos: totalObjetosFiltrado,
      objetosVigentes: objetosVigentesFiltrado,
      totalOrganizacoes: totalOrganizacoesFiltrado,
      organizacoesAtivas: organizacoesAtivasFiltrado,
      nucleosAtivos: nucleosAtivosCount,
      totalNucleos: nucleosFiltrados.length,
      beneficiariosAtivos: benefAtivosFiltrado,
      beneficiariosSemTurma: benefSemTurmaFiltrado,
      totalBeneficiarios: benefTotalFiltrado,
      totalTurmas: totalTurmasFiltrado,
      totalVagas: totalVagasFiltrado,
      totalOcupadas: totalOcupadasFiltrado,
      vagasLivres: vagasLivresFiltrado,
      ocupacaoGlobal: ocupacaoFiltrada,
      funcionariosAtivos: funcAtivosFiltrado,
      funcionariosLicenca: funcLicencaFiltrado,
      distribuicaoPorModalidade: distribuicaoFiltrada,
      topNucleos: topNucleosFiltrados,
      recentes: recentesFiltrados,
      mapaNucleos: mapaNucleosFiltrados,
    };

    return { resumoFiltrado: rFiltrado, nucleosMapeados: nucleosComUf };
  }, [rawNucleos, rRaw, turmas, estado, cidade, organizacaoId, nucleoId]);

  const r = resumoFiltrado;
  const semNucleoInclusosAtivos =
    nucleoId === "Todos" && r.totalNucleos > 0 ? (r.funcionariosSemNucleo?.ativos ?? 0) : 0;

  return (
    <div className="flex flex-col gap-6">

      {loading && <div className="px-1 text-sm text-zinc-400">Carregando…</div>}

      {/* Mapa dos Polos */}
      <MapaPolos nucleos={r.mapaNucleos || []} atividades={atividades} />

      {/* Estatísticas detalhadas em ordem hierárquica */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">

        {/* 1. Objetos */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <Package className="h-3 w-3" />
              </span>
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{t("objeto", "Objeto", true)}</h3>
            </div>
            <Link href="/objetos" className="text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 hover:underline">
              Ver todos
            </Link>
          </div>
          <div className="flex flex-1 flex-col justify-between gap-3 p-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between rounded-lg bg-emerald-50/80 px-2.5 py-1.5 border border-emerald-200/40 dark:bg-emerald-950/30 dark:border-emerald-900/40">
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Cadastrados</span>
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">{r.totalObjetos}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-sky-50/80 px-2.5 py-1.5 border border-sky-200/40 dark:bg-sky-950/30 dark:border-sky-900/40">
                <span className="text-[11px] font-medium text-sky-700 dark:text-sky-400">Vigentes</span>
                <span className="text-xs font-bold text-sky-800 dark:text-sky-300">{r.objetosVigentes}</span>
              </div>
            </div>
            <Link
              href="/objetos/novo"
              className="flex h-7 items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 text-xs font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/60 transition-colors"
            >
              <Plus className="h-3 w-3" />
              <span>{`Novo ${t("objeto", "Objeto").toLowerCase()}`}</span>
            </Link>
          </div>
        </div>

        {/* 2. Organizações */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                <Building2 className="h-3 w-3" />
              </span>
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{t("organizacao", "Organização", true)}</h3>
            </div>
            <Link href="/organizacoes" className="text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 hover:underline">
              Ver todas
            </Link>
          </div>
          <div className="flex flex-1 flex-col justify-between gap-3 p-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between rounded-lg bg-emerald-50/80 px-2.5 py-1.5 border border-emerald-200/40 dark:bg-emerald-950/30 dark:border-emerald-900/40">
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Parceiras</span>
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">{r.totalOrganizacoes}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-zinc-100/80 px-2.5 py-1.5 border border-zinc-200/50 dark:bg-zinc-800/50 dark:border-zinc-700/50">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Ativas</span>
                <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">{r.organizacoesAtivas}</span>
              </div>
            </div>
            <Link
              href="/organizacoes/novo"
              className="flex h-7 items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 text-xs font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/60 transition-colors"
            >
              <Plus className="h-3 w-3" />
              <span>{`Nova ${t("organizacao", "Organização").toLowerCase()}`}</span>
            </Link>
          </div>
        </div>

        {/* 3. Núcleos */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                <MapPin className="h-3 w-3" />
              </span>
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">{t("local", "Núcleo", true)}</h3>
            </div>
            <Link href="/nucleos" className="text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 hover:underline">
              Ver todos
            </Link>
          </div>
          <div className="flex flex-1 flex-col justify-between gap-3 p-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between rounded-lg bg-emerald-50/80 px-2.5 py-1.5 border border-emerald-200/40 dark:bg-emerald-950/30 dark:border-emerald-900/40">
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Em operação</span>
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">{r.nucleosAtivos}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-zinc-100/80 px-2.5 py-1.5 border border-zinc-200/50 dark:bg-zinc-800/50 dark:border-zinc-700/50">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Total {t("local", "núcleo", true).toLowerCase()}</span>
                <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">{r.totalNucleos}</span>
              </div>
            </div>
            <Link
              href="/nucleos/novo"
              className="flex h-7 items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 text-xs font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/60 transition-colors"
            >
              <Plus className="h-3 w-3" />
              <span>{`Novo ${t("local", "Núcleo").toLowerCase()}`}</span>
            </Link>
          </div>
        </div>

        {/* 4. Turmas e vagas */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/70 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                <UsersRound className="h-3 w-3" />
              </span>
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">{t("turma", "Turma", true)} e Vagas</h3>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                {r.totalTurmas} {t("turma", "Turma", r.totalTurmas !== 1).toLowerCase()}
              </span>
              <Link href="/turmas" className="text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 hover:underline">
                Ver {t("turma", "Turma", true).toLowerCase()}
              </Link>
            </div>
          </div>
          <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
            <div className="space-y-1.5">
              <div className="grid grid-cols-3 gap-1.5">
                <div className="flex items-center justify-between rounded-lg bg-zinc-100/80 px-2 py-1.5 border border-zinc-200/50 dark:bg-zinc-800/50 dark:border-zinc-700/50">
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 truncate">Vagas</span>
                  <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 shrink-0 ml-1 tabular-nums">{r.totalVagas}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-sky-50/80 px-2 py-1.5 border border-sky-200/40 dark:bg-sky-950/30 dark:border-sky-900/40">
                  <span className="text-[11px] font-medium text-sky-700 dark:text-sky-400 truncate">Em turma</span>
                  <span className="text-xs font-bold text-sky-800 dark:text-sky-300 shrink-0 ml-1 tabular-nums">{r.totalOcupadas}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-emerald-50/80 px-2 py-1.5 border border-emerald-200/40 dark:bg-emerald-950/30 dark:border-emerald-900/40">
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">Livres</span>
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 shrink-0 ml-1 tabular-nums">{r.vagasLivres}</span>
                </div>
              </div>
              <p className="text-[11px] leading-tight text-zinc-500 dark:text-zinc-400">
                {r.ocupacaoGlobal}% das vagas preenchidas em turma
              </p>
            </div>
            <Link
              href="/turmas/novo"
              className="flex h-7 items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 text-xs font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/60 transition-colors"
            >
              <Plus className="h-3 w-3" />
              <span>{`Nova ${t("turma", "Turma").toLowerCase()}`}</span>
            </Link>
          </div>
        </div>

        {/* 5. Beneficiários */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50/70 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                <Users className="h-3 w-3" />
              </span>
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">{t("beneficiario", "Beneficiário", true)}</h3>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                Total: {r.totalBeneficiarios}
              </span>
              <Link href="/beneficiarios" className="text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 hover:underline">
                Ver todos
              </Link>
            </div>
          </div>
          <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-between rounded-lg bg-emerald-50/80 px-2.5 py-1.5 border border-emerald-200/40 dark:bg-emerald-950/30 dark:border-emerald-900/40">
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Ativos</span>
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">{r.beneficiariosAtivos}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-amber-50/80 px-2.5 py-1.5 border border-amber-200/40 dark:bg-amber-950/30 dark:border-amber-900/40">
                  <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Sem turma</span>
                  <span className="text-xs font-bold text-amber-800 dark:text-amber-300 tabular-nums">{r.beneficiariosSemTurma}</span>
                </div>
              </div>
              <p className="text-[11px] leading-tight text-zinc-500 dark:text-zinc-400">
                {r.beneficiariosSemTurma} aguardando enturmação ({r.totalBeneficiarios} no total)
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Link
                href="/beneficiarios/novo"
                className="flex h-7 items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50/70 px-2 text-[11px] font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/60 transition-colors"
              >
                <UserPlus className="h-3 w-3" />
                <span>{`Novo ${t("beneficiario", "Beneficiário").toLowerCase()}`}</span>
              </Link>
              <button
                type="button"
                onClick={() => setModalLinksOpen(true)}
                className="flex h-7 items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50/70 px-2 text-[11px] font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/60 cursor-pointer transition-colors"
              >
                <Link2 className="h-3 w-3" />
                <span>Links</span>
              </button>
            </div>
          </div>
        </div>

        {/* 6. Pessoal / Funcionários */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-800/40">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                <UserCheck className="h-3 w-3" />
              </span>
              <h3 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">Pessoal</h3>
            </div>
            <Link href="/funcionarios" className="text-[11px] font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 hover:underline">
              Ver todos
            </Link>
          </div>
          <div className="flex flex-1 flex-col justify-between gap-3 p-3">
            <div className="grid grid-cols-2 gap-2">
              <div
                className="flex items-center justify-between rounded-lg bg-emerald-50/80 px-2.5 py-1.5 border border-emerald-200/40 dark:bg-emerald-950/30 dark:border-emerald-900/40"
                title={semNucleoInclusosAtivos > 0 ? `Inclui ${semNucleoInclusosAtivos} colaborador(es) sem núcleo fixo (administração)` : undefined}
              >
                <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Contratados</span>
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">{r.funcionariosAtivos}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-amber-50/80 px-2.5 py-1.5 border border-amber-200/40 dark:bg-amber-950/30 dark:border-amber-900/40">
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Em licença</span>
                <span className="text-xs font-bold text-amber-800 dark:text-amber-300">{r.funcionariosLicenca}</span>
              </div>
            </div>
            <Link
              href="/funcionarios/novo"
              className="flex h-7 items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 text-xs font-medium text-sky-700 hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/60 transition-colors"
            >
              <Plus className="h-3 w-3" />
              <span>Novo funcionário</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Distribuição por modalidade */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              {t("beneficiario", "Beneficiário", true)} por {t("atividade", "modalidade").toLowerCase()}
            </h3>
          </CardHeader>
          <CardBody className="flex flex-col gap-2">
            {r.distribuicaoPorModalidade.length === 0 ? (
              <p className="text-xs text-zinc-400 dark:text-zinc-500 py-4 text-center">
                Nenhuma modalidade com beneficiários para a localização selecionada.
              </p>
            ) : (
              (() => {
                const totalAlunosDist = r.distribuicaoPorModalidade.reduce((acc, m) => acc + m.total, 0);
                return r.distribuicaoPorModalidade.map((m) => {
                  const pct = totalAlunosDist > 0 ? Math.round((m.total / totalAlunosDist) * 100) : 0;
                  return (
                    <div key={m.nome} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-zinc-700 dark:text-zinc-300">{m.nome}</span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">
                          {m.total} <span className="text-xs font-normal text-zinc-400 dark:text-zinc-500">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                        <div className="h-full rounded-full bg-sky-400 dark:bg-sky-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                });
              })()
            )}
          </CardBody>
        </Card>

        {/* Top núcleos */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
              Top {t("local", "núcleos", true).toLowerCase()} por {t("beneficiario", "beneficiários", true).toLowerCase()} ativos
            </h3>
            <Link href="/nucleos" className="text-xs text-sky-600 dark:text-sky-400 hover:underline">Ver todos</Link>
          </CardHeader>
          <CardBody className="flex flex-col gap-2">
            {r.topNucleos.length === 0 ? (
              <p className="text-xs text-zinc-400 dark:text-zinc-500 py-4 text-center">
                Nenhum {t("local", "núcleo").toLowerCase()} para a localização selecionada.
              </p>
            ) : (
              r.topNucleos.map((n, i) => {
                const pct = r.beneficiariosAtivos > 0 ? Math.round((n.beneficiariosAtivos / r.beneficiariosAtivos) * 100) : 0;
                return (
                  <div key={n.id} className="flex items-center gap-3 text-sm">
                    <span className="w-5 text-right text-xs font-bold text-zinc-400 dark:text-zinc-500">{i + 1}</span>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-700 dark:text-zinc-300">{n.identificacao}</span>
                        <span className="font-medium text-zinc-900 dark:text-zinc-100">{n.beneficiariosAtivos}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                        <div className="h-full rounded-full bg-green-400 dark:bg-green-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>
      </div>

      {/* Cadastros recentes */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
            Cadastros recentes de {t("beneficiario", "beneficiários", true).toLowerCase()}
          </h3>
          <Link href="/beneficiarios" className="text-sm text-sky-600 dark:text-sky-400 hover:underline">Ver todos</Link>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                <th className="px-5 py-3">Nome</th>
                <th className="px-5 py-3">{t("local", "Núcleo")}</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Data Cadastro</th>
              </tr>
            </thead>
            <tbody>
              {r.recentes.map((b) => {
                const statusNorm = normalizarStatusBeneficiario(b.status);
                const tone = statusBeneficiarioTone[statusNorm];
                return (
                  <tr key={b.id} className="border-b border-zinc-100 dark:border-zinc-800/60 last:border-0 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                    <td className="px-5 py-3 font-medium text-zinc-900 dark:text-zinc-100">{b.nomeCompleto}</td>
                    <td className="px-5 py-3 text-zinc-600 dark:text-zinc-400">{b.nucleo ?? "—"}</td>
                    <td className="px-5 py-3"><Badge tone={tone}>{statusBeneficiarioLabel[statusNorm]}</Badge></td>
                    <td className="px-5 py-3 text-zinc-600 dark:text-zinc-400">{formatarData(b.dataCadastro)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <ModalLinksInscricao
        open={modalLinksOpen}
        onClose={() => setModalLinksOpen(false)}
        nucleos={rawNucleos}
        atividades={atividades}
        turmas={turmas}
        organizacoes={organizacoesData?.data ?? []}
        objetos={objetosData?.data ?? []}
      />
    </div>
  );
}
