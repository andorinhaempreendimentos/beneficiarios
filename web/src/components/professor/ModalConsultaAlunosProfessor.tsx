"use client";

import { useEffect, useMemo, useState } from "react";
import { Lock, Search, Users, X } from "lucide-react";
import { calcularIdade } from "@/lib/utils";
import type { BeneficiarioApi, NucleoApi, TurmaApi } from "@/lib/api/services";

interface ModalConsultaAlunosProfessorProps {
  isOpen: boolean;
  onClose: () => void;
  turmaInicial: TurmaApi | null;
  turmas: TurmaApi[];
  todosBeneficiarios: BeneficiarioApi[];
  beneficiariosSemTurma?: BeneficiarioApi[];
  nucleo?: NucleoApi;
}

type FiltroSexo = "todos" | "Masculino" | "Feminino";

/** Formata a idade do aluno tratando datas YYYY-MM-DD sem deslocamento de fuso. */
function formatarIdadeAluno(dataNascimento?: string): string {
  if (!dataNascimento) return "—";
  const match = dataNascimento.match(/^(\d{4}-\d{2}-\d{2})/);
  const dataSegura = match ? `${match[1]}T12:00:00` : dataNascimento;
  const idade = calcularIdade(dataSegura);
  if (Number.isNaN(idade) || idade < 0 || idade > 120) return "—";
  return `${idade} ${idade === 1 ? "ano" : "anos"}`;
}

function normalizarSexoExibicao(sexo?: string): string {
  if (!sexo) return "—";
  return sexo;
}

function getClasseBadgeSexo(sexo: string): string {
  if (sexo === "Masculino") return "bg-sky-100 text-sky-800 border-sky-200";
  if (sexo === "Feminino") return "bg-pink-100 text-pink-800 border-pink-200";
  return "bg-zinc-100 text-zinc-700 border-zinc-200";
}

function getTurmasNomes(b: BeneficiarioApi): string[] {
  return Array.from(
    new Set(
      (b.turmasInfo ?? [])
        .map((ti) => ti.turmaNome || ti.grupoNome)
        .filter((nome): nome is string => Boolean(nome && nome.trim()))
    )
  );
}

/**
 * Modal somente leitura para consulta de alunos por turma ou de todos os alunos no escopo do professor.
 */
export function ModalConsultaAlunosProfessor({
  isOpen,
  onClose,
  turmaInicial,
  turmas,
  todosBeneficiarios,
  beneficiariosSemTurma = [],
  nucleo,
}: ModalConsultaAlunosProfessorProps) {
  const [busca, setBusca] = useState("");
  const [filtroSexo, setFiltroSexo] = useState<FiltroSexo>("todos");
  const [filtroTurmaId, setFiltroTurmaId] = useState<string>(() =>
    turmaInicial ? turmaInicial.id : "todas"
  );

  const modoTodos = turmaInicial === null;

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  // Junta alunos enturmados + alunos ativos sem turma do polo sem duplicar IDs
  const baseGeral = useMemo(() => {
    const mapa = new Map<string, BeneficiarioApi>();
    for (const b of todosBeneficiarios) {
      mapa.set(b.id, b);
    }
    for (const b of beneficiariosSemTurma) {
      if (!mapa.has(b.id)) {
        mapa.set(b.id, b);
      }
    }
    return Array.from(mapa.values());
  }, [todosBeneficiarios, beneficiariosSemTurma]);

  const alunosEscopoTurma = useMemo(() => {
    if (turmaInicial) {
      return todosBeneficiarios.filter((b) =>
        (b.turmasInfo ?? []).some((ti) => (ti.grupoId || ti.turmaId) === turmaInicial.id)
      );
    }

    if (filtroTurmaId === "sem_turma") {
      return baseGeral.filter((b) => getTurmasNomes(b).length === 0);
    }

    if (filtroTurmaId !== "todas") {
      return baseGeral.filter((b) =>
        (b.turmasInfo ?? []).some((ti) => (ti.grupoId || ti.turmaId) === filtroTurmaId)
      );
    }

    return baseGeral;
  }, [turmaInicial, todosBeneficiarios, baseGeral, filtroTurmaId]);

  const alunosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return [...alunosEscopoTurma]
      .filter((b) => {
        const sexo = normalizarSexoExibicao(b.sexo);
        if (filtroSexo !== "todos" && sexo !== filtroSexo) return false;

        if (!termo) return true;
        const nome = b.nomeCompleto?.toLowerCase() || "";
        const mat = b.matricula?.toLowerCase() || "";
        const turmasStr = getTurmasNomes(b).join(" ").toLowerCase();
        const semTurmaLabel = getTurmasNomes(b).length === 0 ? "sem turma" : "";
        return (
          nome.includes(termo) ||
          mat.includes(termo) ||
          (modoTodos && (turmasStr.includes(termo) || semTurmaLabel.includes(termo)))
        );
      })
      .sort((a, b) => (a.nomeCompleto || "").localeCompare(b.nomeCompleto || "", "pt-BR"));
  }, [alunosEscopoTurma, busca, filtroSexo, modoTodos]);

  const contagemPorSexo = useMemo(() => {
    let masc = 0;
    let fem = 0;
    for (const b of alunosEscopoTurma) {
      if (b.sexo === "Masculino") masc++;
      else if (b.sexo === "Feminino") fem++;
    }
    return { masc, fem };
  }, [alunosEscopoTurma]);

  const qtdSemTurma = useMemo(
    () => baseGeral.filter((b) => getTurmasNomes(b).length === 0).length,
    [baseGeral]
  );

  if (!isOpen) return null;

  const titulo = turmaInicial ? turmaInicial.nome : "Todos os Alunos";
  const poloNome =
    turmaInicial?.nucleo?.identificacao ||
    nucleo?.identificacao ||
    "Polo Esportivo";
  const horariosTexto =
    turmaInicial?.slots && turmaInicial.slots.length > 0
      ? Array.from(
          new Set(
            turmaInicial.slots.map((s) => {
              const ini = s.horaInicio ? s.horaInicio.slice(0, 5) : `${String(s.inicio).padStart(2, "0")}:00`;
              const fim = s.horaFim ? s.horaFim.slice(0, 5) : `${String(s.fim).padStart(2, "0")}:00`;
              return `${s.dia} ${ini}–${fim}`;
            })
          )
        ).join(" • ")
      : null;

  const subtitulo = turmaInicial
    ? `${poloNome}${horariosTexto ? ` • ${horariosTexto}` : ""} • ${alunosEscopoTurma.length}${turmaInicial.vagasTotais ? ` de ${turmaInicial.vagasTotais} vagas` : " aluno(s)"}`
    : `${poloNome} • ${todosBeneficiarios.length} em turmas${qtdSemTurma > 0 ? ` • ${qtdSemTurma} sem turma` : ""}`;

  const turmasRegulares = turmas
    .filter((t) => t.tipo !== "operacional" && !t.nome?.toLowerCase().includes("planejamento"))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-consulta-alunos-titulo"
        className="w-full max-w-3xl max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-white border border-zinc-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-zinc-200 bg-zinc-50/90 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 border border-sky-200 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-800 mb-1.5">
              <Lock className="h-3 w-3" />
              Somente consulta • Sem edição
            </span>
            <h3
              id="modal-consulta-alunos-titulo"
              className="text-lg font-extrabold text-zinc-900 truncate"
            >
              {titulo}
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5 truncate">{subtitulo}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-700 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Barra de filtros */}
        <div className="px-5 py-3.5 border-b border-zinc-100 flex flex-col gap-2.5 bg-white">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder={
                  modoTodos
                    ? "Buscar por nome, matrícula ou turma..."
                    : "Buscar por nome ou matrícula..."
                }
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 pl-9 pr-8 py-2 text-xs font-medium text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-2 rounded-full p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {modoTodos && (
              <select
                value={filtroTurmaId}
                onChange={(e) => setFiltroTurmaId(e.target.value)}
                aria-label="Filtrar por turma"
                className="sm:w-56 rounded-xl border border-zinc-200 bg-zinc-50/60 px-3 py-2 text-xs font-semibold text-zinc-800 focus:bg-white focus:border-sky-500 focus:outline-none cursor-pointer"
              >
                <option value="todas">Todas as turmas ({baseGeral.length})</option>
                {turmasRegulares.map((t) => {
                  const qtd = baseGeral.filter((b) =>
                    (b.turmasInfo ?? []).some((ti) => (ti.grupoId || ti.turmaId) === t.id)
                  ).length;
                  return (
                    <option key={t.id} value={t.id}>
                      {t.nome} ({qtd})
                    </option>
                  );
                })}
                <option value="sem_turma">Sem turma ({qtdSemTurma})</option>
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "todos", label: `Todos (${alunosEscopoTurma.length})` },
                { id: "Masculino", label: `Masculino (${contagemPorSexo.masc})` },
                { id: "Feminino", label: `Feminino (${contagemPorSexo.fem})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFiltroSexo(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                  filtroSexo === opt.id
                    ? "bg-sky-600 text-white border-sky-600"
                    : "bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lista de Alunos (Desktop: tabela / Mobile: cards) */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {alunosFiltrados.length === 0 ? (
            <div className="py-12 text-center flex flex-col items-center justify-center gap-2 text-zinc-400">
              <Users className="h-8 w-8 text-zinc-300" />
              <p className="text-xs font-semibold text-zinc-500">
                {alunosEscopoTurma.length === 0
                  ? turmaInicial
                    ? "Nenhum aluno matriculado nesta turma até o momento."
                    : "Nenhum aluno encontrado no seu polo."
                  : "Nenhum aluno encontrado para esse filtro."}
              </p>
            </div>
          ) : (
            <>
              {/* Tabela Desktop */}
              <table className="hidden sm:table w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 bg-white sticky top-0">
                    <th className="py-2.5 pr-3">Nome</th>
                    <th className="py-2.5 px-3">Sexo</th>
                    <th className="py-2.5 px-3">Idade</th>
                    <th className="py-2.5 px-3">Matrícula</th>
                    {modoTodos && <th className="py-2.5 pl-3">Turma</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {alunosFiltrados.map((aluno) => {
                    const sexo = normalizarSexoExibicao(aluno.sexo);
                    const idadeTxt = formatarIdadeAluno(aluno.dataNascimento);
                    const turmasNomes = getTurmasNomes(aluno);

                    return (
                      <tr key={aluno.id} className="hover:bg-zinc-50/80">
                        <td className="py-2.5 pr-3 font-bold text-zinc-900">
                          {aluno.nomeCompleto}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${getClasseBadgeSexo(sexo)}`}
                          >
                            {sexo}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-zinc-700 whitespace-nowrap">
                          {idadeTxt}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-[11px] font-bold bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded">
                            {aluno.matricula || "—"}
                          </span>
                        </td>
                        {modoTodos && (
                          <td className="py-2.5 pl-3">
                            {turmasNomes.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {turmasNomes.map((nome) => (
                                  <span
                                    key={nome}
                                    className="inline-block rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-sky-800"
                                  >
                                    {nome}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="inline-block rounded-md bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                Sem turma
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Cards Mobile */}
              <div className="sm:hidden flex flex-col gap-2">
                {alunosFiltrados.map((aluno) => {
                  const sexo = normalizarSexoExibicao(aluno.sexo);
                  const idadeTxt = formatarIdadeAluno(aluno.dataNascimento);
                  const turmasNomes = getTurmasNomes(aluno);

                  return (
                    <div
                      key={aluno.id}
                      className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 flex flex-col gap-2"
                    >
                      <div className="font-bold text-xs text-zinc-900">{aluno.nomeCompleto}</div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${getClasseBadgeSexo(sexo)}`}
                          >
                            {sexo}
                          </span>
                          <span className="font-medium text-zinc-700">{idadeTxt}</span>
                        </div>
                        <span className="font-mono text-[10px] font-bold bg-white border border-zinc-200 text-zinc-700 px-2 py-0.5 rounded">
                          Mat: {aluno.matricula || "—"}
                        </span>
                      </div>
                      {modoTodos && (
                        <div className="flex flex-wrap gap-1 pt-1 border-t border-zinc-200/70">
                          {turmasNomes.length > 0 ? (
                            turmasNomes.map((nome) => (
                              <span
                                key={nome}
                                className="inline-block rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-sky-800"
                              >
                                {nome}
                              </span>
                            ))
                          ) : (
                            <span className="inline-block rounded-md bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                              Sem turma
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3 border-t border-zinc-200 bg-zinc-50/90 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-zinc-500">
            Exibindo <strong className="text-zinc-800">{alunosFiltrados.length}</strong> de{" "}
            <strong className="text-zinc-800">{alunosEscopoTurma.length}</strong> aluno(s)
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white px-4 py-2 text-xs font-bold transition-colors cursor-pointer active:scale-95"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
