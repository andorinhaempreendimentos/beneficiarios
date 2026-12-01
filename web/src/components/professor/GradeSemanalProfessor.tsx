"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  PlayCircle,
  Users,
} from "lucide-react";
import type {
  ExecucaoAulaApi,
  NucleoApi,
  SlotAulaGrid,
  TurmaApi,
} from "@/lib/api/services";
import { formatDateBrasil, getDataHojeBrasil } from "@/lib/dateUtils";

export interface BlocoHorarioAgrupado {
  chave: string;
  horaInicio: string;
  horaFim: string;
  atividadeNome?: string;
  turmas: TurmaApi[];
}

interface GradeSemanalProfessorProps {
  turmas: TurmaApi[];
  slotsGrid: SlotAulaGrid[];
  nucleo?: NucleoApi;
  mapaExecucoes?: Record<string, ExecucaoAulaApi>;
  contagemAlunosPorTurma?: Map<string, number>;
  onVerAlunos?: (turma: TurmaApi) => void;
  onAbrirExecucaoConcluida?: (
    turma: TurmaApi,
    dataStr: string,
    execucao: ExecucaoAulaApi
  ) => void;
}

const DIAS_SEMANA_META = [
  { key: "Dom", label: "Domingo", num: 0 },
  { key: "Seg", label: "Segunda-feira", num: 1 },
  { key: "Ter", label: "Terça-feira", num: 2 },
  { key: "Qua", label: "Quarta-feira", num: 3 },
  { key: "Qui", label: "Quinta-feira", num: 4 },
  { key: "Sex", label: "Sexta-feira", num: 5 },
  { key: "Sáb", label: "Sábado", num: 6 },
] as const;

function fmtHoraSlot(valor: unknown, fallback: string): string {
  if (valor === undefined || valor === null || valor === "") return fallback;
  const s = String(valor);
  return s.includes(":") ? s.slice(0, 5) : `${s.padStart(2, "0")}:00`;
}

/**
 * Agrupa os horários de um dia específico em blocos de início/fim com suas turmas associadas.
 */
export function agruparBlocosDoDia(
  diaNum: number,
  siglaDia: string,
  slotsGrid: SlotAulaGrid[],
  turmas: TurmaApi[]
): BlocoHorarioAgrupado[] {
  const mapa = new Map<string, BlocoHorarioAgrupado>();

  const adicionarAoBloco = (
    horaInicio: string,
    horaFim: string,
    turmasLista: TurmaApi[],
    atividadeNome?: string
  ) => {
    const chave = `${horaInicio}-${horaFim}`;
    let bloco = mapa.get(chave);
    if (!bloco) {
      bloco = { chave, horaInicio, horaFim, atividadeNome, turmas: [] };
      mapa.set(chave, bloco);
    } else if (!bloco.atividadeNome && atividadeNome) {
      bloco.atividadeNome = atividadeNome;
    }
    for (const turma of turmasLista) {
      if (!bloco.turmas.some((item) => item.id === turma.id)) {
        bloco.turmas.push(turma);
      }
    }
  };

  const slotsDia = (slotsGrid ?? []).filter(
    (s) => s.dia === siglaDia || s.diaSemanaNum === diaNum
  );

  for (const s of slotsDia) {
    const ids = s.turmasIds && s.turmasIds.length > 0 ? s.turmasIds : [s.turmaId];
    const turmasDoSlot = ids
      .map((id) => turmas.find((t) => t.id === id))
      .filter((t): t is TurmaApi => Boolean(t));
    if (turmasDoSlot.length === 0) continue;

    adicionarAoBloco(
      fmtHoraSlot(s.horaInicioRaw ?? s.inicio, "08:00"),
      fmtHoraSlot(s.horaFimRaw ?? s.fim, "10:00"),
      turmasDoSlot,
      s.atividadeNome
    );
  }

  // Fallback para turmas que possuem horário próprio mas não vieram em slotsGrid
  const turmasJaNoBloco = new Set<string>();
  mapa.forEach((b) => b.turmas.forEach((t) => turmasJaNoBloco.add(t.id)));

  for (const turma of turmas) {
    if (turmasJaNoBloco.has(turma.id)) continue;
    const slotsTurma = (turma.slots ?? []).filter(
      (s) => s.dia === siglaDia || s.dia_semana === diaNum
    );
    for (const s of slotsTurma) {
      adicionarAoBloco(
        fmtHoraSlot(s.horaInicio ?? s.inicio, "08:00"),
        fmtHoraSlot(s.horaFim ?? s.fim, "10:00"),
        [turma],
        s.atividadeNome
      );
    }
  }

  return Array.from(mapa.values())
    .map((b) => ({
      ...b,
      turmas: [...b.turmas].sort((a, c) => a.nome.localeCompare(c.nome, "pt-BR")),
    }))
    .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio) || a.horaFim.localeCompare(b.horaFim));
}

function getDomingoDaSemana(offset: number): Date {
  const hoje = new Date();
  const dia = hoje.getDay();
  const domingo = new Date(hoje);
  domingo.setDate(hoje.getDate() - dia + offset * 7);
  domingo.setHours(0, 0, 0, 0);
  return domingo;
}

/**
 * Visão semanal unificada da área do professor em blocos por dia:
 * coloca Hoje no topo, navega direto para a aula em 1 clique e mostra turmas sem horário quando existirem.
 */
export function GradeSemanalProfessor({
  turmas,
  slotsGrid,
  nucleo,
  mapaExecucoes = {},
  contagemAlunosPorTurma,
  onVerAlunos,
  onAbrirExecucaoConcluida,
}: GradeSemanalProfessorProps) {
  const [semanaOffset, setSemanaOffset] = useState(0);
  const [diaSelecionado, setDiaSelecionado] = useState<string>("todos");

  const permitirRetroativa = Boolean(
    nucleo?.permitirChamadaRetroativa ||
      turmas.some((t) => t.nucleo?.permitirChamadaRetroativa)
  );
  const tipoRestricao = nucleo?.tipoRestricaoChamada ?? "horario";
  const diasLimite = nucleo?.diasLimiteRetroativo ?? 7;
  const podeNavegar = permitirRetroativa && tipoRestricao === "data";

  const hojeStr = getDataHojeBrasil();

  const dataLimiteRetro = useMemo(() => {
    const hoje = new Date();
    hoje.setDate(hoje.getDate() - diasLimite);
    return formatDateBrasil(hoje);
  }, [diasLimite]);

  const semanasMaxRetro = Math.ceil(diasLimite / 7);
  const podeVoltar = podeNavegar && semanaOffset > -semanasMaxRetro;
  const podeAvancar = semanaOffset < 0;
  const isSemanaAtual = semanaOffset === 0;

  const domBase = useMemo(() => getDomingoDaSemana(semanaOffset), [semanaOffset]);

  const diasOrdenados = useMemo(() => {
    const lista = DIAS_SEMANA_META.map((col) => {
      const d = new Date(domBase);
      d.setDate(domBase.getDate() + col.num);
      const dStr = formatDateBrasil(d);
      const blocos = agruparBlocosDoDia(col.num, col.key, slotsGrid ?? [], turmas);

      return {
        ...col,
        dataStr: dStr,
        dataFormatada: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`,
        isHoje: dStr === hojeStr,
        isFuturo: dStr > hojeStr,
        isPassado: dStr < hojeStr,
        foraDoLimite: dStr < dataLimiteRetro,
        blocos,
      };
    });

    if (!isSemanaAtual) {
      return lista;
    }

    // Semana atual: Hoje em 1º -> Próximos dias em ordem crescente -> Passados mais recentes primeiro
    return [...lista].sort((a, b) => {
      const peso = (item: typeof a) => (item.isHoje ? 0 : item.isFuturo ? 1 : 2);
      const pa = peso(a);
      const pb = peso(b);
      if (pa !== pb) return pa - pb;
      if (pa === 2) return b.dataStr.localeCompare(a.dataStr);
      return a.dataStr.localeCompare(b.dataStr);
    });
  }, [domBase, slotsGrid, turmas, hojeStr, dataLimiteRetro, isSemanaAtual]);

  const labelSemana = useMemo(() => {
    const porData = [...diasOrdenados].sort((a, b) => a.dataStr.localeCompare(b.dataStr));
    if (porData.length === 0) return "";
    return `${porData[0].dataFormatada} — ${porData[porData.length - 1].dataFormatada}`;
  }, [diasOrdenados]);

  const totalBlocosSemana = useMemo(
    () => diasOrdenados.reduce((acc, d) => acc + d.blocos.length, 0),
    [diasOrdenados]
  );

  const diasVisiveis = useMemo(() => {
    if (diaSelecionado === "todos") {
      return diasOrdenados.filter((d) => d.blocos.length > 0);
    }
    return diasOrdenados.filter((d) => d.key === diaSelecionado);
  }, [diasOrdenados, diaSelecionado]);

  const turmasComHorarioIds = useMemo(() => {
    const ids = new Set<string>();
    diasOrdenados.forEach((d) =>
      d.blocos.forEach((b) => b.turmas.forEach((t) => ids.add(t.id)))
    );
    return ids;
  }, [diasOrdenados]);

  const turmasSemHorario = useMemo(
    () =>
      [...turmas]
        .filter((t) => !turmasComHorarioIds.has(t.id))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [turmas, turmasComHorarioIds]
  );

  function getQtdAlunos(turma: TurmaApi): number {
    return contagemAlunosPorTurma?.get(turma.id) ?? turma.vagasOcupadas ?? 0;
  }

  if (turmas.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-zinc-500 bg-zinc-50 rounded-2xl border border-dashed border-zinc-200">
        Nenhuma turma vinculada ao seu perfil.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 sm:p-5 shadow-sm">
      {/* Barra da semana (navegação retroativa quando habilitada) */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
        <button
          type="button"
          disabled={!podeVoltar}
          onClick={() => setSemanaOffset((o) => o - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 hover:bg-zinc-100 transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Anterior</span>
        </button>

        <span className="text-xs font-bold text-zinc-800 text-center">
          {isSemanaAtual ? `Esta semana (${labelSemana})` : labelSemana}
        </span>

        <button
          type="button"
          disabled={!podeAvancar}
          onClick={() => setSemanaOffset((o) => o + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 hover:bg-zinc-100 transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          <span className="hidden sm:inline">Próxima</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Abas: Semana toda + Dias (Hoje no início) */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setDiaSelecionado("todos")}
          className={`shrink-0 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer min-w-[112px] ${
            diaSelecionado === "todos"
              ? "bg-sky-600 border-sky-600 text-white shadow-xs"
              : "bg-white border-zinc-200 text-zinc-700 hover:border-sky-400"
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
            <span>Semana toda</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                diaSelecionado === "todos"
                  ? "bg-white/20 text-white"
                  : "bg-zinc-100 text-zinc-700"
              }`}
            >
              {totalBlocosSemana}
            </span>
          </div>
          <div
            className={`text-[10px] mt-0.5 font-medium ${
              diaSelecionado === "todos" ? "text-sky-100" : "text-zinc-500"
            }`}
          >
            Todos os dias
          </div>
        </button>

        {diasOrdenados.map((dia) => {
          const ativo = diaSelecionado === dia.key;
          const semBlocos = dia.blocos.length === 0;
          return (
            <button
              key={dia.key + dia.dataStr}
              type="button"
              onClick={() => setDiaSelecionado(dia.key)}
              className={`shrink-0 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer min-w-[92px] ${
                ativo
                  ? "bg-sky-600 border-sky-600 text-white shadow-xs"
                  : dia.isHoje
                  ? "bg-emerald-50 border-emerald-300 text-emerald-900 hover:border-emerald-500"
                  : semBlocos
                  ? "bg-zinc-50/70 border-zinc-200 text-zinc-400 hover:border-zinc-300"
                  : "bg-white border-zinc-200 text-zinc-700 hover:border-sky-400"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                <span>{dia.key}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    ativo
                      ? "bg-white/20 text-white"
                      : dia.isHoje
                      ? "bg-emerald-200/80 text-emerald-900"
                      : "bg-zinc-100 text-zinc-600"
                  }`}
                >
                  {dia.blocos.length}
                </span>
              </div>
              <div
                className={`text-[10px] mt-0.5 font-mono ${
                  ativo
                    ? "text-sky-100"
                    : dia.isHoje
                    ? "text-emerald-700 font-bold"
                    : "text-zinc-500"
                }`}
              >
                {dia.isHoje ? "Hoje" : dia.dataFormatada}
              </div>
            </button>
          );
        })}
      </div>

      {/* Lista de dias e blocos */}
      {totalBlocosSemana === 0 && diaSelecionado === "todos" ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 py-8 text-center text-xs font-medium text-zinc-500">
          Nenhum bloco de horário configurado para esta semana.
        </div>
      ) : diasVisiveis.length === 1 && diasVisiveis[0].blocos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 py-8 text-center text-xs font-medium text-zinc-500">
          Nenhum treino programado para {diasVisiveis[0].label} ({diasVisiveis[0].dataFormatada}).
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {diasVisiveis.map((dia) => (
            <div
              key={dia.key + dia.dataStr}
              className={`rounded-2xl border-2 overflow-hidden ${
                dia.isHoje
                  ? "border-emerald-400 bg-white shadow-sm"
                  : "border-zinc-200 bg-white"
              }`}
            >
              {/* Cabeçalho do dia */}
              <div
                className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
                  dia.isHoje
                    ? "bg-emerald-50 border-emerald-200"
                    : dia.isPassado
                    ? "bg-amber-50/50 border-zinc-200"
                    : "bg-zinc-50 border-zinc-200"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Calendar
                    className={`h-4 w-4 ${
                      dia.isHoje ? "text-emerald-700" : "text-zinc-500"
                    }`}
                  />
                  <span className="text-sm font-extrabold text-zinc-900">
                    {dia.label} ({dia.dataFormatada})
                  </span>
                  {dia.isHoje ? (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white">
                      Hoje
                    </span>
                  ) : dia.isPassado ? (
                    <span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      {dia.foraDoLimite ? "Prazo expirado" : "Dia anterior"}
                    </span>
                  ) : (
                    <span className="rounded-full bg-zinc-200/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                      Próximo dia
                    </span>
                  )}
                </div>

                <span className="text-[11px] font-bold text-zinc-500">
                  {dia.blocos.length} {dia.blocos.length === 1 ? "bloco" : "blocos"}
                </span>
              </div>

              {/* Blocos do dia */}
              <div className="p-3 sm:p-4 flex flex-col gap-3">
                {dia.blocos.map((bloco) => (
                  <div
                    key={`${dia.dataStr}-${bloco.chave}`}
                    className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 sm:p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-extrabold text-white">
                          <Clock className="h-3.5 w-3.5 text-emerald-400" />
                          <span>
                            {bloco.horaInicio} às {bloco.horaFim}
                          </span>
                        </span>
                        {bloco.atividadeNome && (
                          <span className="rounded-md bg-zinc-200/70 px-2 py-0.5 text-[11px] font-semibold text-zinc-700">
                            {bloco.atividadeNome}
                          </span>
                        )}
                      </div>

                      <span className="text-[11px] font-semibold text-zinc-500">
                        {bloco.turmas.length}{" "}
                        {bloco.turmas.length === 1 ? "turma" : "turmas no horário"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {bloco.turmas.map((turma) => {
                        const isPlanejamento =
                          turma.tipo === "operacional" ||
                          turma.nome?.toLowerCase().includes("planejamento");
                        const qtdAlunos = getQtdAlunos(turma);
                        const exec = mapaExecucoes[`${turma.id}-${dia.dataStr}`];
                        const foiConcluida =
                          exec?.status === "concluida" ||
                          exec?.status === "pendente_aprovacao";
                        const emAndamento = exec?.status === "em_andamento";

                        return (
                          <div
                            key={turma.id}
                            className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 bg-white ${
                              foiConcluida
                                ? "border-amber-300 bg-amber-50/40"
                                : dia.isHoje
                                ? "border-emerald-200"
                                : "border-zinc-200"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <strong className="text-sm font-extrabold text-zinc-900 truncate">
                                  {turma.nome}
                                </strong>
                                {foiConcluida ? (
                                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Executada
                                  </span>
                                ) : emAndamento ? (
                                  <span className="shrink-0 rounded-full bg-sky-100 border border-sky-300 px-2 py-0.5 text-[10px] font-extrabold text-sky-800">
                                    Em andamento
                                  </span>
                                ) : isPlanejamento ? (
                                  <span className="shrink-0 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                                    Planejamento
                                  </span>
                                ) : null}
                              </div>

                              <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                                {turma.nucleo?.identificacao ||
                                  nucleo?.identificacao ||
                                  "Polo Esportivo"}
                                {!isPlanejamento && ` • ${qtdAlunos} aluno(s)`}
                              </p>
                            </div>

                            <div className="flex flex-col gap-1.5">
                              {!isPlanejamento && onVerAlunos && (
                                <button
                                  type="button"
                                  onClick={() => onVerAlunos(turma)}
                                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 px-3 py-1.5 text-xs font-bold text-sky-700 transition-colors cursor-pointer active:scale-95"
                                >
                                  <Users className="h-3.5 w-3.5" />
                                  <span>Ver alunos ({qtdAlunos})</span>
                                </button>
                              )}

                              {foiConcluida && exec ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAbrirExecucaoConcluida?.(turma, dia.dataStr, exec)
                                  }
                                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-2 text-xs font-bold text-white transition-colors cursor-pointer active:scale-95"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  <span>INFORMAÇÕES DA AULA</span>
                                </button>
                              ) : dia.isHoje ? (
                                <Link
                                  href={`/professor/aula/${turma.id}`}
                                  className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-white transition-colors active:scale-95 ${
                                    emAndamento
                                      ? "bg-sky-600 hover:bg-sky-700"
                                      : isPlanejamento
                                      ? "bg-amber-500 hover:bg-amber-600"
                                      : qtdAlunos === 0
                                      ? "bg-sky-600 hover:bg-sky-700"
                                      : "bg-emerald-600 hover:bg-emerald-700"
                                  }`}
                                >
                                  <PlayCircle className="h-3.5 w-3.5" />
                                  <span>
                                    {emAndamento
                                      ? "⏩ CONTINUAR AULA"
                                      : isPlanejamento
                                      ? "▶ INICIAR PLANEJAMENTO"
                                      : qtdAlunos === 0
                                      ? "▶ CONFERIR E INICIAR AULA"
                                      : "▶ INICIAR AULA"}
                                  </span>
                                </Link>
                              ) : dia.isPassado && !dia.foraDoLimite && permitirRetroativa ? (
                                <Link
                                  href={`/professor/aula/${turma.id}?data=${dia.dataStr}`}
                                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-2 text-xs font-bold text-white transition-colors active:scale-95"
                                >
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  <span>Regularizar</span>
                                </Link>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Turmas vinculadas sem nenhum horário cadastrado na grade */}
      {turmasSemHorario.length > 0 && (
        <div className="mt-1 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-600">
              Turmas sem horário definido na grade
            </span>
            <span className="text-[11px] font-bold text-zinc-500">
              {turmasSemHorario.length}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {turmasSemHorario.map((turma) => {
              const isPlanejamento =
                turma.tipo === "operacional" ||
                turma.nome?.toLowerCase().includes("planejamento");
              const qtdAlunos = getQtdAlunos(turma);

              return (
                <div
                  key={turma.id}
                  className="rounded-xl border border-zinc-200 bg-white p-3 flex flex-col justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <strong className="text-sm font-extrabold text-zinc-900 truncate block">
                      {turma.nome}
                    </strong>
                    <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                      {turma.nucleo?.identificacao ||
                        nucleo?.identificacao ||
                        "Polo Esportivo"}
                      {!isPlanejamento && ` • ${qtdAlunos} aluno(s)`}
                    </p>
                  </div>

                  {!isPlanejamento && onVerAlunos && (
                    <button
                      type="button"
                      onClick={() => onVerAlunos(turma)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 px-3 py-1.5 text-xs font-bold text-sky-700 transition-colors cursor-pointer active:scale-95"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Ver alunos ({qtdAlunos})</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
