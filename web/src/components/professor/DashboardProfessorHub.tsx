"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Users,
  UserPlus,
  Search,
  Camera,
  Calendar,
  MapPin,
  ChevronRight,
  LogOut,
  GraduationCap,
  Sparkles,
  ChevronLeft,
  CheckCircle2,
  AlertCircle,
  Dumbbell,
  LogIn,
  CheckSquare,
  X,
  PlayCircle,
  StopCircle,
  FileText,
  Copy,
  MoreVertical,
  UserCheck,
  AlertTriangle,
} from "lucide-react";
import { Badge, Button, Card, Field, Input, Textarea } from "@/components/ui";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { GestaoMatriculasProfessor } from "./GestaoMatriculasProfessor";
import { getDataHojeBrasil, formatDateBrasil } from "@/lib/dateUtils";
import { GradeSemanalProfessor } from "./GradeSemanalProfessor";
import { ModalInformacoesAula } from "./ModalInformacoesAula";
import { ModalConsultaAlunosProfessor } from "./ModalConsultaAlunosProfessor";
import { GateHomologacaoGrade, type TurmaMontada, type SlotHorarioGrade } from "./GateHomologacaoGrade";
import type { FuncionarioApi, TurmaApi, NucleoApi, BeneficiarioApi, SlotAulaGrid, ExecucaoAulaApi } from "@/lib/api/services";
import { areaProfessorApi, execucoesAulaApi, professoresApi, inscricoesApi } from "@/lib/api/services";
import { useQuery } from "@/lib/hooks/useQuery";

interface DashboardProfessorHubProps {
  professor: FuncionarioApi;
  professoresDisponiveis?: FuncionarioApi[];
  onSelecionarProfessor?: (id: string) => void;
  nucleo?: NucleoApi;
  turmas: TurmaApi[];
  slotsGrid?: SlotAulaGrid[];
  todosBeneficiarios: BeneficiarioApi[];
  beneficiariosSemTurma?: BeneficiarioApi[];
  pontoHoje?: { entrada?: string; saida?: string; registrado: boolean };
  totalBeneficiariosPolo?: number;
  totalSemTurmaPolo?: number;
  gradeHomologada?: boolean;
  loading?: boolean;
}

const DIAS_SEMANA_NOMES = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const SIGLAS_DIA: Record<number, string> = {
  1: "Seg", 2: "Ter", 3: "Qua", 4: "Qui", 5: "Sex", 6: "Sáb", 0: "Dom"
};

export interface AulaPendente {
  id: string;
  turmaId: string;
  turmaNome: string;
  nucleoNome?: string;
  data: string;
  dataFormatada: string;
  diaSemana: string;
  horaInicio: string;
  horaFim: string;
}

export function DashboardProfessorHub({
  professor,
  professoresDisponiveis = [],
  onSelecionarProfessor,
  nucleo,
  turmas,
  slotsGrid = [],
  todosBeneficiarios,
  beneficiariosSemTurma = [],
  pontoHoje,
  totalBeneficiariosPolo,
  totalSemTurmaPolo,
  gradeHomologada: gradeHomologadaProp,
  loading = false,
}: DashboardProfessorHubProps) {
  const router = useRouter();
  const { logout } = useAuth();
  const { toast } = useToast();
  const [slideAtual, setSlideAtual] = useState(0);

  // Controle de exibição do Gate de Homologação de Grade
  const [exibindoGateGrade, setExibindoGateGrade] = useState(false);

  // Grade é considerada homologada se tiver confirmação explícita gravada no banco OU turmas com horários configurados
  const gradeEstaHomologada = useMemo(() => {
    const temHorariosConfigurados = turmas.some((t) => t.slots && t.slots.length > 0);
    return Boolean(gradeHomologadaProp) || temHorariosConfigurados;
  }, [gradeHomologadaProp, turmas]);

  // Se o polo não tiver homologação oficial, o Gate é 100% mandatório
  const deveExibirGate = exibindoGateGrade || (!loading && !gradeEstaHomologada);

  async function handleConcluirHomologacao(dados: {
    turmas: Array<{
      id: string;
      identificador: string;
      min: number;
      max: number;
      label: string;
    }>;
    diasSelecionados: string[];
    gradeHorarios: SlotHorarioGrade[];
  }) {
    const nucleoIdAlvo = nucleo?.id || professor.nucleoId || turmas[0]?.nucleoId;
    if (!nucleoIdAlvo) {
      toast.error("Não foi possível identificar o polo esportivo vinculado ao professor.");
      return;
    }

    try {
      const res = await areaProfessorApi.homologarGradeSemanal({
        nucleoId: nucleoIdAlvo,
        funcionarioId: professor.id,
        turmas: dados.turmas,
        diasSelecionados: dados.diasSelecionados,
        gradeHorarios: dados.gradeHorarios,
      });

      toast.success("Grade semanal homologada com sucesso! Turmas e horários configurados.");
      setExibindoGateGrade(false);

      // Recarrega o painel para exibir as turmas recém-criadas/editadas prontas para aula
      window.location.reload();
    } catch (err: any) {
      console.error("Erro ao homologar grade:", err);
      toast.error(err?.message || "Ocorreu um erro ao gravar a grade no sistema.");
    }
  }

  // Data da aula selecionada para aplicacao/ponto (padrao YYYY-MM-DD hoje no Brasil)
  const [dataAula, setDataAula] = useState<string>(getDataHojeBrasil());

  // Estado e filtro para busca dinâmica instantânea de beneficiários do professor (enturmados + sem turma)
  const [buscaBeneficiario, setBuscaBeneficiario] = useState("");
  const [consultaModalAberto, setConsultaModalAberto] = useState(false);
  const [turmaConsultaSelecionada, setTurmaConsultaSelecionada] = useState<TurmaApi | null>(null);

  const beneficiariosConsultaCompleta = useMemo(() => {
    const mapa = new Map<string, BeneficiarioApi>();
    for (const b of todosBeneficiarios ?? []) {
      mapa.set(b.id, b);
    }
    for (const b of beneficiariosSemTurma ?? []) {
      if (!mapa.has(b.id)) {
        mapa.set(b.id, b);
      }
    }
    return Array.from(mapa.values());
  }, [todosBeneficiarios, beneficiariosSemTurma]);

  const contagemAlunosPorTurma = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const b of todosBeneficiarios ?? []) {
      const vistoNestaPessoa = new Set<string>();
      for (const ti of b.turmasInfo ?? []) {
        const tid = ti.grupoId || ti.turmaId;
        if (tid && !vistoNestaPessoa.has(tid)) {
          vistoNestaPessoa.add(tid);
          mapa.set(tid, (mapa.get(tid) ?? 0) + 1);
        }
      }
    }
    return mapa;
  }, [todosBeneficiarios]);

  function abrirConsultaTurma(turma: TurmaApi) {
    setTurmaConsultaSelecionada(turma);
    setConsultaModalAberto(true);
  }

  function abrirConsultaTodosAlunos() {
    setTurmaConsultaSelecionada(null);
    setConsultaModalAberto(true);
  }

  const beneficiariosFiltradosBusca = useMemo(() => {
    if (!buscaBeneficiario.trim()) return [];
    const termo = buscaBeneficiario.toLowerCase().trim();
    return beneficiariosConsultaCompleta.filter((b) => {
      const nome = b.nomeCompleto?.toLowerCase() || "";
      const mat = b.matricula?.toLowerCase() || "";
      const cpf = b.cpf?.toLowerCase() || "";
      const turmasStr = (b.turmasInfo ?? [])
        .map((t) => (t.turmaNome || t.grupoNome || "").toLowerCase())
        .join(" ");
      const semTurmaLabel = (b.turmasInfo ?? []).length === 0 ? "sem turma" : "";
      const nucleoStr = b.nucleoNome?.toLowerCase() || "";
      return (
        nome.includes(termo) ||
        mat.includes(termo) ||
        cpf.includes(termo) ||
        turmasStr.includes(termo) ||
        semTurmaLabel.includes(termo) ||
        nucleoStr.includes(termo)
      );
    });
  }, [buscaBeneficiario, beneficiariosConsultaCompleta]);

  // Estado da Modal de Ação da Atividade
  const [turmaModal, setTurmaModal] = useState<TurmaApi | null>(null);
  const [execucaoAtiva, setExecucaoAtiva] = useState<ExecucaoAulaApi | null>(null);
  const [verificandoExecucao, setVerificandoExecucao] = useState(false);

  // Estado para Modal de Informações da Aula Executada
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [turmaInfoModal, setTurmaInfoModal] = useState<TurmaApi | null>(null);
  const [dataInfoModal, setDataInfoModal] = useState<string>("");
  const [execucaoInfoModal, setExecucaoInfoModal] = useState<ExecucaoAulaApi | null>(null);
  const [mapaExecucoes, setMapaExecucoes] = useState<Record<string, ExecucaoAulaApi>>({});

  // Verificar se existe aula em andamento ou concluída ao abrir modal
  useEffect(() => {
    if (!turmaModal) {
      setExecucaoAtiva(null);
      return;
    }
    let cancelled = false;
    setVerificandoExecucao(true);
    execucoesAulaApi.getExecucao(turmaModal.id, dataAula).then((exec) => {
      if (!cancelled) {
        setExecucaoAtiva(exec);
        setVerificandoExecucao(false);
      }
    }).catch(() => {
      if (!cancelled) {
        setExecucaoAtiva(null);
        setVerificandoExecucao(false);
      }
    });
    return () => { cancelled = true; };
  }, [turmaModal, dataAula]);

  // Auto-encerradas pendentes de confirmação
  const [autoEncerradas, setAutoEncerradas] = useState<ExecucaoAulaApi[]>([]);
  const [confirmandoAutoId, setConfirmandoAutoId] = useState<string | null>(null);
  const [autoEncerradaState, setAutoEncerradaState] = useState<
    Record<string, { fotoFile: File | null; fotoPreview: string | null; divergencia: boolean; justificativa: string }>
  >({});

  const getAeState = (id: string) =>
    autoEncerradaState[id] || { fotoFile: null, fotoPreview: null, divergencia: false, justificativa: '' };

  const updateAeState = (id: string, partial: Partial<{ fotoFile: File | null; fotoPreview: string | null; divergencia: boolean; justificativa: string }>) =>
    setAutoEncerradaState((prev) => ({ ...prev, [id]: { ...getAeState(id), ...partial } }));

  useEffect(() => {
    if (!professor?.id) return;
    execucoesAulaApi.getAutoEncerradas(professor.id)
      .then((lista) => setAutoEncerradas(lista))
      .catch(() => setAutoEncerradas([]));
  }, [professor?.id]);

  // Detecção de aulas passadas pendentes de registro (offline/retroativo)
  const [aulasPendentes, setAulasPendentes] = useState<AulaPendente[]>([]);
  const [modalPendentesAberto, setModalPendentesAberto] = useState(false);

  useEffect(() => {
    if (!turmas || turmas.length === 0 || !professor?.id) return;

    let cancelado = false;
    async function checarPendencias() {
      try {
        const algumNucleoPermiteRetroativo = Boolean(
          nucleo?.permitirChamadaRetroativa ||
          turmas.some((t) => t.nucleo?.permitirChamadaRetroativa)
        );

        const diasLimite = nucleo?.diasLimiteRetroativo ?? 7;
        const hoje = new Date();
        const hojeStr = getDataHojeBrasil();
        const dataInicioObj = new Date(hoje);
        if (algumNucleoPermiteRetroativo) {
          dataInicioObj.setDate(hoje.getDate() - diasLimite);
        }
        const dataInicioStr = formatDateBrasil(dataInicioObj);

        const turmaIds = turmas.map((t) => t.id);
        const execucoes = await execucoesAulaApi.getExecucoesTurmasPeriodo(turmaIds, dataInicioStr, hojeStr);

        if (cancelado) return;

        const execucoesSet = new Set<string>();
        const mapa: Record<string, ExecucaoAulaApi> = {};
        execucoes.forEach((e) => {
          if (e.status !== "rejeitada") {
            execucoesSet.add(`${e.turmaId}-${e.data}`);
            mapa[`${e.turmaId}-${e.data}`] = e;
          }
        });
        setMapaExecucoes(mapa);

        if (!algumNucleoPermiteRetroativo) {
          setAulasPendentes([]);
          return;
        }

        const pendentes: AulaPendente[] = [];
        const agora = new Date();
        const horaAtualDecimal = agora.getHours() + agora.getMinutes() / 60;

        for (let i = 0; i <= diasLimite; i++) {
          const targetDate = new Date(hoje);
          targetDate.setDate(hoje.getDate() - i);
          const dataStr = formatDateBrasil(targetDate);
          const diaSemanaNum = targetDate.getDay();
          const siglaDia = SIGLAS_DIA[diaSemanaNum];
          const diaNome = DIAS_SEMANA_NOMES[diaSemanaNum];
          const [ano, mes, dia] = dataStr.split("-");
          const dataFormatada = `${dia}/${mes}/${ano}`;

          for (const turma of turmas) {
            if (turma.tipo === "operacional" || turma.nome?.toLowerCase().includes("planejamento")) continue;
            if (turma.dataInicio && dataStr < turma.dataInicio) continue;
            if (turma.dataFim && dataStr > turma.dataFim) continue;

            const turmaPermiteRetroativo = Boolean(
              turma.nucleo?.permitirChamadaRetroativa ?? nucleo?.permitirChamadaRetroativa
            );
            // Se for aula passada e o polo/turma não permite chamada retroativa, o professor não pode executá-la
            if (dataStr < hojeStr && !turmaPermiteRetroativo) continue;

            const slotsTurma = (turma.slots ?? []).filter(
              (s: any) => s.dia === siglaDia || s.dia_semana === diaSemanaNum
            );

            for (let idx = 0; idx < slotsTurma.length; idx++) {
              const slot = slotsTurma[idx];
              const horaFimDecimal = Number(slot.fim) || 10;

              // Se for hoje, só é pendente se o horário previsto já encerrou
              if (dataStr === hojeStr && horaAtualDecimal < horaFimDecimal) {
                continue;
              }

              const chave = `${turma.id}-${dataStr}`;
              if (!execucoesSet.has(chave)) {
                const fmtH = (v: any) => {
                  const s = String(v ?? "");
                  return s.includes(":") ? s.slice(0, 5) : `${s.padStart(2, "0")}:00`;
                };

                pendentes.push({
                  id: `${turma.id}-${dataStr}-${idx}`,
                  turmaId: turma.id,
                  turmaNome: turma.nome,
                  nucleoNome: turma.nucleo?.identificacao || nucleo?.identificacao,
                  data: dataStr,
                  dataFormatada,
                  diaSemana: diaNome,
                  horaInicio: fmtH(slot.inicio),
                  horaFim: fmtH(slot.fim),
                });
              }
            }
          }
        }

        pendentes.sort((a, b) => b.data.localeCompare(a.data));
        setAulasPendentes(pendentes);

        if (pendentes.length > 0) {
          const jaVisto = typeof window !== "undefined" ? sessionStorage.getItem(`pendencias_modal_${professor.id}`) : "true";
          if (!jaVisto) {
            setModalPendentesAberto(true);
          }
        }
      } catch (err) {
        console.error("Erro ao verificar aulas pendentes:", err);
      }
    }

    checarPendencias();

    const aoRetornar = () => {
      if (!cancelado) {
        checarPendencias();
      }
    };
    window.addEventListener("focus", aoRetornar);
    window.addEventListener("pageshow", aoRetornar);

    return () => {
      cancelado = true;
      window.removeEventListener("focus", aoRetornar);
      window.removeEventListener("pageshow", aoRetornar);
    };
  }, [turmas, professor?.id, nucleo]);

  function fecharModalPendencias() {
    setModalPendentesAberto(false);
    if (professor?.id && typeof window !== "undefined") {
      sessionStorage.setItem(`pendencias_modal_${professor.id}`, "true");
    }
  }

  // Estados de controle do ponto / atividade da modal
  const [statusAtividade, setStatusAtividade] = useState<Record<string, "em_andamento" | "concluido">>({});
  const [horaInicio, setHoraInicio] = useState<Record<string, string>>({});
  const [horaFim, setHoraFim] = useState<Record<string, string>>({});

  // Estados do formulário de confirmação fotográfica
  const [descricaoAtividade, setDescricaoAtividade] = useState("");
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);

  function handleLogout() {
    logout();
    router.push("/login");
  }

  const iniciaisProfessor = useMemo(() => {
    if (!professor?.nomeCompleto) return "P";
    const partes = professor.nomeCompleto.trim().split(/\s+/);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  }, [professor?.nomeCompleto]);

  // Estado para Modal de Gestão de Matrículas do Professor
  const [modalGestaoMatriculas, setModalGestaoMatriculas] = useState(false);
  const [showResumoSemana, setShowResumoSemana] = useState(false);

  // Cálculos Dinâmicos e Unificados
  const totalTurmas = turmas.length;
  const totalEnturmados = (todosBeneficiarios ?? []).length;
  const totalAlunos = totalBeneficiariosPolo !== undefined ? totalBeneficiariosPolo : totalEnturmados;

  // Contagem de inscrições públicas pendentes
  const nucleoIds = [...new Set(turmas.map((t) => t.nucleoId).filter(Boolean))] as string[];
  const { data: semTurmaRes } = useQuery(
    () =>
      nucleoIds.length > 0
        ? Promise.all(
            nucleoIds.map((nId) =>
              inscricoesApi.list({ nucleoId: nId, semTurma: true as any, limit: 1 }).catch(() => ({ total: 0 }))
            )
          ).then((results) => ({ total: results.reduce((acc, r) => acc + (r.total ?? 0), 0) }))
        : Promise.resolve({ total: 0 }),
    [turmas]
  );
  const totalPreInscricoes = semTurmaRes?.total ?? 0;
  const totalSemTurma = totalSemTurmaPolo !== undefined 
    ? totalSemTurmaPolo 
    : Math.max(0, totalAlunos - totalEnturmados);
  
  // Cálculo Dinâmico da Carga Horária Semanal Real baseada nos Blocos de Aula (sem duplicar blocos multi-turma)
  const cargaHorariaSemanal = useMemo(() => {
    if (!slotsGrid || slotsGrid.length === 0) return 0;
    const blocosVistos = new Set<string>();
    const total = slotsGrid.reduce((acc, slot) => {
      const chaveBloco = `${slot.dia}-${slot.horaInicioRaw ?? slot.inicio}-${slot.horaFimRaw ?? slot.fim}`;
      if (blocosVistos.has(chaveBloco)) return acc;
      blocosVistos.add(chaveBloco);
      if (slot.duracaoHoras && slot.duracaoHoras > 0) {
        return acc + slot.duracaoHoras;
      }
      const dur = Math.max(1, (slot.fim ?? 10) - (slot.inicio ?? 8));
      return acc + dur;
    }, 0);
    return Math.round(total * 10) / 10;
  }, [slotsGrid]);

  const hojeIndice = new Date().getDay();
  const turmasOrdenadas = [...turmas].sort((a, b) => a.nome.localeCompare(b.nome));
  const diaSemanaAtual = DIAS_SEMANA_NOMES[hojeIndice];

  const proximosSlides = () => {
    setSlideAtual((prev) => (prev + 1) % Math.max(1, turmasOrdenadas.length));
  };

  const slideAnterior = () => {
    setSlideAtual((prev) => (prev - 1 + turmasOrdenadas.length) % Math.max(1, turmasOrdenadas.length));
  };

  function handleFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      setFotoPreview(URL.createObjectURL(file));
    }
  }


function checarHorarioEncerrou(turma: TurmaApi): { encerrado: boolean; motivo?: string } {
  const agora = new Date();
  const siglaHoje = SIGLAS_DIA[agora.getDay()];
  const horaAtualDecimal = agora.getHours() + agora.getMinutes() / 60;

  const slotHoje = (turma.slots ?? []).find((s: any) => s.dia === siglaHoje);

  if (slotHoje) {
    const horaFim = Number(slotHoje.fim) || 10;
    if (horaAtualDecimal >= horaFim) {
      return {
        encerrado: true,
        motivo: `O horário previsto desta aula (${String(slotHoje.inicio).padStart(2, '0')}:00 às ${String(horaFim).padStart(2, '0')}:00) já encerrou hoje.`
      };
    }
    return { encerrado: false };
  }

  // Se não houver slot definido no banco para hoje
  return {
    encerrado: true,
    motivo: "Esta turma não possui treino/aula agendado para o dia de hoje."
  };

  return { encerrado: false };
}

  function handleIniciarAtividade(turma: TurmaApi) {
    const check = checarHorarioEncerrou(turma);
    if (check.encerrado) {
      toast.error(check.motivo || "Horário encerrado. Não é permitido iniciar a atividade.");
      return;
    }
    const agora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    setStatusAtividade((prev) => ({ ...prev, [turma.id]: "em_andamento" }));
    setHoraInicio((prev) => ({ ...prev, [turma.id]: agora }));
    toast.success(`Atividade e ponto de entrada iniciados às ${agora}!`);
  }

  function handleFinalizarAtividade(turmaId: string) {
    if (!fotoPreview) {
      toast.error("Por favor, anexe uma foto de comprovação antes de finalizar a atividade.");
      return;
    }
    const agora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    setStatusAtividade((prev) => ({ ...prev, [turmaId]: "concluido" }));
    setHoraFim((prev) => ({ ...prev, [turmaId]: agora }));
    toast.success(`Atividade finalizada e ponto de saída gravado às ${agora}!`);
    setTurmaModal(null);
    setFotoPreview(null);
    setDescricaoAtividade("");
  }

  // Calcular datas reais da semana atual
  const datasSemanaDia = useMemo(() => {
    const hoje = new Date();
    const diaAtual = hoje.getDay();
    const mapa: Record<string, string> = {};
    for (const [idx, sigla] of Object.entries(SIGLAS_DIA)) {
      const diff = Number(idx) - diaAtual;
      const d = new Date(hoje);
      d.setDate(hoje.getDate() + diff);
      mapa[sigla] = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    return mapa;
  }, []);

  const hojeFormatado = datasSemanaDia[SIGLAS_DIA[hojeIndice]] || '';

  const turmasHoje = turmasOrdenadas.filter(t => t.slots?.some((s: any) => s.dia === SIGLAS_DIA[hojeIndice]));
  const outrasTurmas = turmasOrdenadas.filter(t => !t.slots?.some((s: any) => s.dia === SIGLAS_DIA[hojeIndice]));

  const blocosHoje = useMemo(() => {
    const siglaHoje = SIGLAS_DIA[hojeIndice];
    const fmtHoraSlot = (v: unknown, fallback: string) => {
      if (v === undefined || v === null || v === "") return fallback;
      const s = String(v);
      return s.includes(":") ? s.slice(0, 5) : `${s.padStart(2, "0")}:00`;
    };

    const mapa = new Map<
      string,
      {
        chave: string;
        horaInicio: string;
        horaFim: string;
        atividadeNome?: string;
        turmas: TurmaApi[];
      }
    >();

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
      for (const t of turmasLista) {
        if (!bloco.turmas.some((item) => item.id === t.id)) {
          bloco.turmas.push(t);
        }
      }
    };

    const slotsDia = (slotsGrid ?? []).filter(
      (s) => s.dia === siglaHoje || s.diaSemanaNum === hojeIndice
    );

    for (const s of slotsDia) {
      const ids = s.turmasIds && s.turmasIds.length > 0 ? s.turmasIds : [s.turmaId];
      const turmasDoSlot = ids
        .map((id) => turmas.find((t) => t.id === id))
        .filter(Boolean) as TurmaApi[];
      if (turmasDoSlot.length === 0) continue;

      adicionarAoBloco(
        fmtHoraSlot(s.horaInicioRaw ?? s.inicio, "08:00"),
        fmtHoraSlot(s.horaFimRaw ?? s.fim, "10:00"),
        turmasDoSlot,
        s.atividadeNome
      );
    }

    // Garantir que nenhuma turma do dia fique de fora caso seu slot não esteja em slotsGrid
    const turmasJaNoBloco = new Set<string>();
    mapa.forEach((b) => b.turmas.forEach((t) => turmasJaNoBloco.add(t.id)));
    for (const t of turmas) {
      if (turmasJaNoBloco.has(t.id)) continue;
      const slotsT = (t.slots ?? []).filter(
        (s) => s.dia === siglaHoje || (s as { dia_semana?: number }).dia_semana === hojeIndice
      );
      for (const s of slotsT) {
        adicionarAoBloco(
          fmtHoraSlot(s.horaInicio ?? s.inicio, "08:00"),
          fmtHoraSlot(s.horaFim ?? s.fim, "10:00"),
          [t],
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
  }, [slotsGrid, turmas, hojeIndice]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
          <span className="text-xs text-zinc-400 font-medium">Carregando painel do professor...</span>
        </div>
      </div>
    );
  }

  if (deveExibirGate) {
    return (
      <div className="fixed inset-0 z-[100] w-full h-full bg-slate-50 overflow-y-auto">
        <GateHomologacaoGrade
          professor={professor}
          nucleo={nucleo}
          totalAlunosPolo={totalBeneficiariosPolo ?? 0}
          turmasExistentes={turmas}
          onConcluirHomologacao={handleConcluirHomologacao}
          onCancelar={gradeEstaHomologada ? () => setExibindoGateGrade(false) : undefined}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 max-w-6xl mx-auto py-2">
      {/* SELETOR DE VISUALIZAÇÃO PARA ADMINISTRADORES */}
      {professoresDisponiveis.length > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl bg-amber-50 p-4 border border-amber-200 text-amber-900 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-white font-bold text-lg">
              👑
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-700 block">
                Modo Visão de Administrador
              </span>
              <p className="text-xs text-amber-800 font-medium">
                Selecione qual professor deseja visualizar o painel operacional:
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label className="text-xs font-bold shrink-0 text-amber-900">Ver como:</label>
            <select
              value={professor.id}
              onChange={(e) => onSelecionarProfessor?.(e.target.value)}
              className="w-full sm:w-64 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-zinc-800 focus:border-amber-500 focus:outline-none shadow-sm cursor-pointer"
            >
              {professoresDisponiveis.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nomeCompleto} ({p.funcao || "Professor"})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* 1. SEÇÃO DE IDENTIFICAÇÃO E RÉGUA DE MÉTRICAS 360° */}
      <div className="flex flex-col gap-4">
        {/* BANNER DE AULAS PENDENTES DE REGISTRO (OFFLINE/RETROATIVO) */}
        {aulasPendentes.length > 0 && Boolean(nucleo?.permitirChamadaRetroativa || turmas.some((t) => t.nucleo?.permitirChamadaRetroativa)) && (
          <div className="rounded-3xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 p-4 sm:p-5 shadow-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 animate-in fade-in">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-sm">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-amber-950">
                    Atenção: Aulas Pendentes de Registro
                  </span>
                  <span className="rounded-full bg-amber-200/90 px-2 py-0.5 text-[10px] font-bold text-amber-950 font-mono">
                    {aulasPendentes.length} {aulasPendentes.length === 1 ? "aula pendente" : "aulas pendentes"}
                  </span>
                </div>
                <p className="text-xs text-amber-900/90 mt-1 font-medium leading-relaxed">
                  Você possui treinos passados ainda não lançados (ex: falta de sinal de internet). Regularize para validar ponto e chamada.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setModalPendentesAberto(true)}
              className="shrink-0 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white px-4 py-2.5 text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Ver e Regularizar</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Banner Superior com novo design e anatomia (Proposta A) */}
        <div className="rounded-3xl bg-gradient-to-r from-[#0b2545] via-[#0d3b66] to-[#172554] p-5 sm:p-6 text-white shadow-xl border border-sky-800/40 relative overflow-hidden">
          {/* Ambient glow decorativo */}
          <div className="absolute -right-16 -top-16 w-64 h-64 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -left-16 -bottom-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Barra superior de ações rápidas no mobile */}
          <div className="flex items-center justify-between mb-4 md:hidden relative z-10">
            <button
              type="button"
              onClick={() => router.back()}
              className="rounded-lg p-1.5 text-sky-200/80 hover:bg-white/10 hover:text-white transition-colors"
              title="Voltar"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <span className="text-sky-200/60 text-xs font-semibold uppercase tracking-wider">Painel do Professor</span>
            <div className="p-1.5 text-sky-200/80">
              <MoreVertical className="h-4 w-4" />
            </div>
          </div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
            {/* Bloco de Perfil (Avatar + Informações) */}
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative shrink-0">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 text-white font-black text-xl shadow-lg border-2 border-white/20 tracking-wider">
                  {iniciaisProfessor}
                </div>
                <span className="absolute -bottom-1 -right-1 flex h-4 w-4">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-[#0d3b66]" />
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs text-sky-300 font-bold uppercase tracking-wider truncate">
                  <UserCheck className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                  <span className="truncate">{professor.funcao || "Professor / Instrutor Esportivo"}</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-white mt-0.5 tracking-tight truncate">
                  {professor.nomeCompleto}
                </h1>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-sky-200/90 font-medium">
                  <span className="flex items-center gap-1.5 bg-black/25 px-2.5 py-1 rounded-lg border border-white/10 truncate">
                    <MapPin className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    <span className="truncate">Polo: <strong className="text-white font-bold ml-0.5">{nucleo ? nucleo.identificacao : "Polo Esportivo"}</strong></span>
                  </span>
                  <span className="hidden sm:inline text-white/30">•</span>
                  <span className="text-sky-300/80 font-semibold">{totalTurmas} {totalTurmas === 1 ? "Turma sob coordenação" : "Turmas sob coordenação"}</span>
                </div>
              </div>
            </div>

            {/* Bloco Direita: Widget de Ponto Hoje + Matrícula + Ações no Desktop */}
            <div className="hidden md:flex md:items-center gap-4 shrink-0">
              {/* Widget de Ponto Hoje Integrado */}
              <div className="flex items-center gap-2.5 rounded-2xl bg-white/10 backdrop-blur-md px-3.5 py-2 border border-white/15 shadow-inner">
                <div className={`h-2.5 w-2.5 rounded-full shrink-0 ${pontoHoje?.registrado ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-amber-400 shadow-[0_0_8px_#fbbf24]"}`} />
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-200/70">Ponto Hoje</span>
                  <span className={`text-xs font-bold ${pontoHoje?.registrado ? "text-emerald-200" : "text-amber-200"} truncate`}>
                    {pontoHoje?.registrado
                      ? pontoHoje.saida
                        ? `Saída às ${pontoHoje.saida}`
                        : `Entrada às ${pontoHoje.entrada || "registrada"}`
                      : "Aguardando Início"}
                  </span>
                </div>
              </div>

              {/* Matrícula */}
              <div className="flex flex-col rounded-2xl bg-white/5 px-3.5 py-2 border border-white/10 text-right">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-200/70">
                  Matrícula
                </span>
                <span className="text-sm font-bold text-white tracking-wide font-mono">
                  {professor.matricula}
                </span>
              </div>

              {/* Botão Ajustar Grade */}
              <button
                type="button"
                onClick={() => setExibindoGateGrade(true)}
                className="flex items-center gap-2 rounded-2xl border border-sky-400/40 bg-sky-500/20 px-3.5 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/35 hover:text-white transition-all shadow-xs active:scale-95 cursor-pointer"
                title="Configurar turmas e grade semanal"
              >
                <Calendar className="h-4 w-4 text-sky-300" />
                <span>Grade Semanal</span>
              </button>

              {/* Botão Sair */}
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-2 rounded-2xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/30 hover:text-white transition-all shadow-xs active:scale-95 cursor-pointer"
              >
                <LogOut className="h-4 w-4 text-rose-400" />
                <span>Sair</span>
              </button>
            </div>

            {/* Rodapé no Mobile: Ponto, Matrícula e Botão Sair */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 mt-1 border-t border-white/10 md:hidden">
              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-1.5 border border-white/15">
                <div className={`h-2 w-2 rounded-full shrink-0 ${pontoHoje?.registrado ? "bg-emerald-400" : "bg-amber-400"}`} />
                <div className="flex flex-col">
                  <span className="text-[9px] font-bold uppercase text-sky-200/70">Ponto Hoje</span>
                  <span className={`text-[11px] font-bold ${pontoHoje?.registrado ? "text-emerald-200" : "text-amber-200"}`}>
                    {pontoHoje?.registrado ? (pontoHoje.saida ? `Saída: ${pontoHoje.saida}` : `Entrada: ${pontoHoje.entrada || "ok"}`) : "Pendente"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex flex-col text-right">
                  <span className="text-[9px] font-semibold uppercase text-sky-200/70">Matrícula</span>
                  <span className="text-xs font-bold text-white font-mono">{professor.matricula}</span>
                </div>

                <button
                  type="button"
                  onClick={() => setExibindoGateGrade(true)}
                  className="flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 hover:text-white transition-all shadow-xs active:scale-95 cursor-pointer"
                  title="Ajustar Grade"
                >
                  <Calendar className="h-3.5 w-3.5 text-sky-300" />
                  <span>Grade</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 hover:text-white transition-all shadow-xs active:scale-95 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5 text-rose-400" />
                  <span>Sair</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Régua de Métricas 360° */}
        {(() => {
          const exibirCardAguardando = Boolean(
            nucleo?.exibirCardAguardandoTurma ?? turmas[0]?.nucleo?.exibirCardAguardandoTurma ?? false
          );

          return (
            <div className={`grid gap-3.5 sm:gap-4 ${exibirCardAguardando ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-1 sm:grid-cols-3"}`}>
              {/* Card 1: Alunos no Polo */}
              <div
                className="p-4 sm:p-5 rounded-2xl bg-white border border-zinc-200/90 shadow-sm flex flex-col justify-between overflow-hidden relative"
              >
                <div className="absolute top-0 left-0 right-0 h-1 bg-sky-500" />
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 truncate">
                      Alunos no Polo
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-2xl sm:text-3xl font-black text-zinc-900 tracking-tight">
                      {totalAlunos}
                    </span>
                    <span className="text-xs text-sky-600 font-bold">Alunos Ativos</span>
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-zinc-100 flex items-center justify-between text-[11px]">
                  <span className="text-zinc-500 font-medium truncate">
                    <strong className="text-zinc-800 font-bold">{totalEnturmados}</strong> em turmas • <strong className="text-amber-600 font-bold">{totalSemTurma}</strong> s/ turma
                  </span>
                </div>
              </div>

              {/* Card 2: Aguardando Turma */}
              {exibirCardAguardando && (
                <div
                  className="p-4 sm:p-5 rounded-2xl bg-amber-50/60 border border-amber-200/90 shadow-sm flex flex-col justify-between overflow-hidden relative"
                >
                  <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500" />
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 truncate">
                        Aguardando Turma
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-black text-amber-900 tracking-tight">
                        {totalSemTurma}
                      </span>
                      <span className="text-xs text-amber-700 font-bold">
                        {totalSemTurma === 1 ? "Aluno sem turma" : "Alunos sem turma"}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-amber-200/70 flex items-center justify-between text-[11px]">
                    <span className="text-amber-800 font-medium truncate">
                      {totalPreInscricoes > 0 ? `+ ${totalPreInscricoes} pré-inscrições pendentes` : "Fila do polo atualizada"}
                    </span>
                  </div>
                </div>
              )}

              {/* Card 3: Turmas Ativas */}
              <Card className="p-4 sm:p-5 rounded-2xl bg-white border border-zinc-200/90 shadow-sm flex flex-col justify-between overflow-hidden relative">
                <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-500" />
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 truncate block">
                    Turmas Ativas
                  </span>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-2xl sm:text-3xl font-black text-zinc-900 tracking-tight">{totalTurmas}</span>
                    <span className="text-xs text-indigo-600 font-bold">Turmas</span>
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-zinc-100 text-[11px] text-zinc-500 font-medium truncate">
                  {nucleo ? `${nucleo.identificacao} (Sob sua coordenação)` : "Sob sua coordenação"}
                </div>
              </Card>

              {/* Card 4: Carga Horária */}
              <Card className="p-4 sm:p-5 rounded-2xl bg-white border border-zinc-200/90 shadow-sm flex flex-col justify-between overflow-hidden relative">
                <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500" />
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 truncate block">
                    Carga Horária
                  </span>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-2xl sm:text-3xl font-black text-zinc-900 tracking-tight">{cargaHorariaSemanal}h</span>
                    <span className="text-xs text-emerald-600 font-bold">/semana</span>
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-zinc-100 text-[11px] text-zinc-500 font-medium truncate">
                  Grade semanal de treinos programados
                </div>
              </Card>
            </div>
          );
        })()}

        {/* CAMPO DE BUSCA DINÂMICA DE BENEFICIÁRIOS DO PROFESSOR */}
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-5 border border-zinc-200 shadow-sm transition-all hover:border-sky-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-zinc-900 flex items-center gap-2">
                <Search className="h-4 w-4 text-sky-600" />
                <span>Consulta Dinâmica de Beneficiários</span>
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Busque instantaneamente alunos das suas turmas ou sem turma no polo por nome, matrícula ou turma
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <span className="text-[11px] text-sky-700 bg-sky-50 border border-sky-200/60 px-2.5 py-1 rounded-full font-mono font-bold">
                {beneficiariosConsultaCompleta.length} beneficiário(s) no seu escopo
              </span>
              <button
                type="button"
                onClick={abrirConsultaTodosAlunos}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-3 py-1.5 text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Ver todos ({beneficiariosConsultaCompleta.length})</span>
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              placeholder="Digite o nome, matrícula ou turma do beneficiário..."
              value={buscaBeneficiario}
              onChange={(e) => setBuscaBeneficiario(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50/60 pl-10 pr-10 py-3 text-xs font-semibold text-zinc-900 placeholder-zinc-400 focus:bg-white focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 transition-all shadow-2xs"
            />
            {buscaBeneficiario && (
              <button
                type="button"
                onClick={() => setBuscaBeneficiario("")}
                className="absolute right-3 top-3 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* RESULTADOS DINÂMICOS DA BUSCA */}
          {buscaBeneficiario.trim() !== "" && (
            <div className="mt-1 flex flex-col gap-2 max-h-72 overflow-y-auto divide-y divide-zinc-100 border-t border-zinc-100 pt-3 animate-in fade-in">
              {beneficiariosFiltradosBusca.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-400 flex flex-col items-center justify-center gap-1">
                  <AlertCircle className="h-5 w-5 text-zinc-300 mb-0.5" />
                  <span>Nenhum beneficiário encontrado para &quot;{buscaBeneficiario}&quot;.</span>
                </div>
              ) : (
                beneficiariosFiltradosBusca.map((b) => {
                  const turmasDoAluno = (b.turmasInfo ?? []).filter((ti) => ti.turmaNome || ti.grupoNome);
                  const primeiraTurma = turmasDoAluno[0];
                  const primeiraTurmaId = primeiraTurma?.turmaId || primeiraTurma?.grupoId;
                  const turmasLabel = turmasDoAluno
                    .map((ti) => ti.turmaNome || ti.grupoNome)
                    .filter(Boolean)
                    .join(", ");
                  const nucleoLabel = primeiraTurma?.nucleoNome || b.nucleoNome || nucleo?.identificacao || "Polo";

                  return (
                    <div
                      key={b.id}
                      className="pt-2.5 first:pt-0 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between group hover:bg-sky-50/50 p-2.5 rounded-xl transition-all border border-transparent hover:border-sky-200/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-sky-700 font-extrabold text-white text-xs shadow-2xs">
                          {b.nomeCompleto.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="font-extrabold text-zinc-900 text-xs truncate group-hover:text-sky-700 transition-colors">
                              {b.nomeCompleto}
                            </h4>
                            <span className="text-[10px] font-mono font-bold text-zinc-500 bg-zinc-100 px-1.5 py-0.5 rounded">
                              {b.matricula}
                            </span>
                            {turmasDoAluno.length === 0 && (
                              <span className="text-[10px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded">
                                Sem turma
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                            {turmasDoAluno.length > 0 ? (
                              <span className="font-semibold text-sky-700">{turmasLabel}</span>
                            ) : (
                              <span className="font-semibold text-amber-700">Sem turma vinculada</span>
                            )}
                            {" · "}
                            <span>📍 {nucleoLabel}</span>
                          </p>
                        </div>
                      </div>

                      {primeiraTurmaId && (
                        <Link
                          href={`/professor/chamada?turmaId=${primeiraTurmaId}`}
                          className="self-start sm:self-auto shrink-0 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-3 py-1.5 text-[11px] font-bold transition-all shadow-2xs flex items-center gap-1.5 active:scale-95"
                        >
                          <Users className="h-3.5 w-3.5" />
                          <span>Chamada</span>
                        </Link>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* 5. FLUXO UNIFICADO DE AULA */}
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
            <PlayCircle className="h-5 w-5 text-emerald-600" />
            <span>Iniciar Aula (Fluxo Unificado)</span>
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Selecione a sua turma abaixo para iniciar o fluxo contínuo (Ponto, Relatório e Chamada)
          </p>
        </div>

        {blocosHoje.length > 0 && (
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-emerald-600 px-1">
              Turmas de Hoje ({diaSemanaAtual} — {hojeFormatado})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {blocosHoje.map((bloco) => {
                const hojeISO = getDataHojeBrasil();
                const isMultiTurma = bloco.turmas.length > 1;
                const concluidasCount = bloco.turmas.filter((t) => {
                  const ex = mapaExecucoes[`${t.id}-${hojeISO}`];
                  return ex?.status === "concluida" || ex?.status === "pendente_aprovacao";
                }).length;
                const blocoTodoConcluido = concluidasCount === bloco.turmas.length;

                return (
                  <div
                    key={bloco.chave}
                    className={`${isMultiTurma ? "col-span-full" : ""} flex flex-col gap-3.5 rounded-2xl border-2 p-4 sm:p-5 shadow-sm transition-all ${
                      blocoTodoConcluido
                        ? "border-amber-300 bg-amber-50/40"
                        : "border-zinc-200 bg-white"
                    }`}
                  >
                    {/* Cabeçalho do Bloco de Horário */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-200/80">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-extrabold text-white">
                          <Clock className="h-3.5 w-3.5 text-emerald-400" />
                          <span>
                            Bloco {bloco.horaInicio} às {bloco.horaFim}
                          </span>
                        </span>
                        {bloco.atividadeNome && (
                          <span className="text-[11px] font-semibold text-zinc-600 bg-zinc-100 px-2 py-0.5 rounded-md">
                            {bloco.atividadeNome}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {blocoTodoConcluido ? (
                          <span className="text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full border border-amber-300">
                            ✓ Bloco Concluído ({concluidasCount}/{bloco.turmas.length})
                          </span>
                        ) : isMultiTurma ? (
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-sky-50 text-sky-800 px-2.5 py-0.5 rounded-full border border-sky-200">
                            {bloco.turmas.length} turmas no mesmo horário
                            {concluidasCount > 0 ? ` • ${concluidasCount}/${bloco.turmas.length} concluída(s)` : ""}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Turmas pertencentes a este bloco */}
                    <div
                      className={
                        isMultiTurma
                          ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3"
                          : "flex flex-col"
                      }
                    >
                      {bloco.turmas.map((turma) => {
                        const isPlanejamento =
                          turma.tipo === "operacional" ||
                          turma.nome?.toLowerCase().includes("planejamento");
                        const qtdAlunos = contagemAlunosPorTurma.get(turma.id) ?? turma.vagasOcupadas ?? 0;
                        const chaveHoje = `${turma.id}-${hojeISO}`;
                        const execHoje = mapaExecucoes[chaveHoje];
                        const foiExecutada =
                          execHoje?.status === "concluida" ||
                          execHoje?.status === "pendente_aprovacao";
                        const emAndamento = execHoje?.status === "em_andamento";

                        return (
                          <div
                            key={turma.id}
                            className={`flex flex-col justify-between gap-3 rounded-xl border-2 p-4 transition-all ${
                              foiExecutada
                                ? "border-amber-400 bg-amber-50/70 hover:border-amber-500 shadow-2xs"
                                : emAndamento
                                ? "border-sky-400 bg-sky-50/60 hover:border-sky-500 shadow-2xs"
                                : isPlanejamento
                                ? "border-amber-400/50 bg-amber-50/30 hover:border-amber-400"
                                : "border-emerald-500/30 bg-emerald-50/25 hover:border-emerald-500"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <h3 className="font-bold text-zinc-900 truncate text-base">
                                  {turma.nome}
                                </h3>
                                {foiExecutada ? (
                                  <span className="text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-300 shrink-0">
                                    ✓ Aula Executada
                                  </span>
                                ) : emAndamento ? (
                                  <span className="text-[10px] font-black uppercase tracking-wider bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full border border-sky-300 shrink-0">
                                    ● Em Andamento
                                  </span>
                                ) : isPlanejamento ? (
                                  <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full border border-amber-300 shrink-0">
                                    Planejamento
                                  </span>
                                ) : null}
                              </div>
                              <p className="text-xs text-zinc-500 mt-1 truncate">
                                {turma.nucleo?.identificacao ||
                                  nucleo?.identificacao ||
                                  "Polo não especificado"}
                                {!isPlanejamento && (
                                  <>
                                    {" • "}
                                    <span className="font-semibold text-zinc-700">
                                      {qtdAlunos} aluno(s)
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>

                            <div className="flex flex-col gap-2">
                              {!isPlanejamento && (
                                <button
                                  type="button"
                                  onClick={() => abrirConsultaTurma(turma)}
                                  className="flex items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 hover:border-sky-300 px-4 py-2 text-xs font-bold text-sky-700 transition-colors active:scale-95 w-full cursor-pointer"
                                >
                                  <Users className="h-3.5 w-3.5" />
                                  <span>Ver alunos ({qtdAlunos})</span>
                                </button>
                              )}

                              {foiExecutada ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTurmaInfoModal(turma);
                                    setDataInfoModal(hojeISO);
                                    setExecucaoInfoModal(execHoje);
                                    setShowInfoModal(true);
                                  }}
                                  className="flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors active:scale-95 w-full bg-amber-600 hover:bg-amber-700 cursor-pointer"
                                >
                                  <FileText className="h-4 w-4" />
                                  <span>INFORMAÇÕES DA AULA</span>
                                </button>
                              ) : emAndamento ? (
                                <Link
                                  href={`/professor/aula/${turma.id}`}
                                  className="flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors active:scale-95 w-full bg-sky-600 hover:bg-sky-700"
                                >
                                  <PlayCircle className="h-4 w-4" />
                                  <span>⏩ CONTINUAR AULA</span>
                                </Link>
                              ) : (
                                <Link
                                  href={`/professor/aula/${turma.id}`}
                                  className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors active:scale-95 w-full ${
                                    isPlanejamento
                                      ? "bg-amber-500 hover:bg-amber-600"
                                      : qtdAlunos === 0
                                      ? "bg-sky-600 hover:bg-sky-700"
                                      : "bg-emerald-600 hover:bg-emerald-700"
                                  }`}
                                >
                                  <PlayCircle className="h-4 w-4" />
                                  <span>
                                    {isPlanejamento
                                      ? "▶ INICIAR PLANEJAMENTO"
                                      : qtdAlunos === 0
                                      ? "▶ CONFERIR E INICIAR AULA"
                                      : "▶ INICIAR AULA"}
                                  </span>
                                </Link>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {outrasTurmas.length > 0 && (
          <div className="flex flex-col gap-3 mt-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 px-1">
              Outras Turmas (sem aula hoje)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {outrasTurmas.map((turma) => {
                const isPlanejamento =
                  turma.tipo === "operacional" ||
                  turma.nome?.toLowerCase().includes("planejamento");
                const qtdAlunos = contagemAlunosPorTurma.get(turma.id) ?? turma.vagasOcupadas ?? 0;

                return (
                  <div key={turma.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs hover:border-sky-300 transition-all">
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-zinc-800 truncate text-base">{turma.nome}</h3>
                        {isPlanejamento && (
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full border border-amber-300 shrink-0">
                            Planejamento
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 mt-1 truncate">
                        {turma.nucleo?.identificacao || nucleo?.identificacao || "Polo não especificado"}
                        {!isPlanejamento && (
                          <>
                            {" • "}
                            <span className="font-semibold text-zinc-700">{qtdAlunos} aluno(s)</span>
                          </>
                        )}
                      </p>
                      <div className="mt-2 text-[11px] font-medium text-zinc-500 flex flex-wrap gap-1">
                        {turma.slots?.map((s: any, idx: number) => (
                          <span key={idx} className="bg-zinc-100 px-1.5 py-0.5 rounded">
                            {s.dia} {datasSemanaDia[s.dia] || ''} {s.inicio}h-{s.fim}h
                          </span>
                        )) || <span>Sem horários definidos</span>}
                      </div>
                    </div>
                    <div className="flex flex-col gap-2">
                      {!isPlanejamento && (
                        <button
                          type="button"
                          onClick={() => abrirConsultaTurma(turma)}
                          className="flex items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 hover:border-sky-300 px-4 py-2 text-xs font-bold text-sky-700 transition-colors active:scale-95 w-full cursor-pointer"
                        >
                          <Users className="h-3.5 w-3.5" />
                          <span>Ver alunos ({qtdAlunos})</span>
                        </button>
                      )}
                      <div className="text-[11px] text-zinc-400 italic text-center">
                        Disponível apenas nos dias da grade
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {turmasHoje.length === 0 && outrasTurmas.length > 0 && (
          <div className="py-6 text-center text-sm text-zinc-500 bg-zinc-50 rounded-2xl border border-dashed border-zinc-200">
            Você não tem aulas programadas para hoje ({diaSemanaAtual}).
          </div>
        )}

        {turmas.length === 0 && (
          <div className="py-8 text-center text-sm text-zinc-500 bg-zinc-50 rounded-2xl border border-dashed border-zinc-200">
            Nenhuma turma vinculada ao seu perfil.
          </div>
        )}
      </div>

      {/* 2. QUADRO DE GRADE SEMANAL DE TREINOS (MATRIZ IDENTICA AO EDITAR TURMAS) */}
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
            <Calendar className="h-5 w-5 text-sky-600" />
            <span>Grade Semanal de Treinos do Professor</span>
          </h2>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-1">
            <p className="text-xs text-zinc-500 flex-1">Matriz de horários (Domingo a Sábado). Clique no bloco para registrar ponto, relatório e chamada.</p>
            <button
              type="button"
              onClick={() => setShowResumoSemana(true)}
              className="flex items-center gap-1.5 rounded-lg bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition-colors self-start sm:self-auto shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Resumo da Semana</span>
            </button>
            <button
              type="button"
              onClick={() => setExibindoGateGrade(true)}
              className="flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white px-3 py-1.5 text-xs font-bold transition-all shadow-xs self-start sm:self-auto shrink-0 cursor-pointer active:scale-95"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Ajustar Grade</span>
            </button>
          </div>
        </div>

        <GradeSemanalProfessor
          turmas={turmas}
          slotsGrid={slotsGrid ?? []}
          nucleo={nucleo}
          onSelectSlot={(slot, turma, dataStr) => {
            const hojeStr = getDataHojeBrasil();

            if (dataStr > hojeStr) {
              const parts = dataStr.split('-');
              const dataFormatada = `${parts[2]}/${parts[1]}`;
              toast.error(`Esta aula é no dia ${dataFormatada}. Volte no dia para iniciá-la.`);
              return;
            }

            // Validar limite de retroatividade
            if (dataStr < hojeStr) {
              const diasLimite = nucleo?.diasLimiteRetroativo ?? 7;
              const dataLimite = new Date();
              dataLimite.setDate(dataLimite.getDate() - diasLimite);
              const dataLimiteStr = dataLimite.toISOString().slice(0, 10);
              if (dataStr < dataLimiteStr) {
                toast.error(`Prazo de retroatividade expirado. Limite: ${diasLimite} dia(s) atrás.`);
                return;
              }
              if (!nucleo?.permitirChamadaRetroativa) {
                toast.error("Este polo não permite chamada retroativa.");
                return;
              }
            }

            setTurmaModal(turma);
            setDataAula(dataStr);
          }}
        />
      </div>

      {/* 3. MODAL DE GESTÃO DE MATRÍCULAS DO PROFESSOR (Desativada temporariamente) */}
      {/* <GestaoMatriculasProfessor
        turmas={turmas}
        todosBeneficiarios={todosBeneficiarios}
        isOpen={modalGestaoMatriculas}
        onClose={() => setModalGestaoMatriculas(false)}
      /> */}


      {/* MODAL INTELIGENTE DE AÇÕES DA ATIVIDADE / TURMA */}
      {turmaModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl border border-zinc-200 flex flex-col gap-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-sky-600 tracking-wider">Ações da Atividade</span>
                <h3 className="text-lg font-extrabold text-zinc-900">{turmaModal.nome}</h3>
                <p className="text-xs text-zinc-500 font-mono mt-0.5">{turmaModal.nucleo?.identificacao || "Polo Esportivo Palmas"}</p>
              </div>
              <button
                type="button"
                onClick={() => setTurmaModal(null)}
                className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* DATA DA AULA (somente leitura) */}
            <div className="flex items-center gap-3 rounded-2xl bg-sky-50/80 p-3.5 border border-sky-200 text-sky-950">
              <Calendar className="h-5 w-5 text-sky-600 shrink-0" />
              <div className="flex-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-800 block">
                  Data da Aula
                </span>
                <span className="text-sm font-bold text-zinc-900 mt-0.5 block">
                  {(() => {
                    const [y, m, d] = dataAula.split('-');
                    return `${d}/${m}/${y}`;
                  })()}
                </span>
              </div>
            </div>

            {verificandoExecucao ? (
              <div className="w-full flex items-center justify-center gap-2 rounded-xl bg-zinc-100 px-4 py-3 text-sm font-medium text-zinc-500">
                <span className="animate-pulse">Verificando aula...</span>
              </div>
            ) : execucaoAtiva && (execucaoAtiva.status === "concluida" || execucaoAtiva.status === "pendente_aprovacao") ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-amber-700" />
                    <span>Aula Concluída</span>
                  </h4>
                  <span className="text-[10px] font-black uppercase text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                    ✓ Executada
                  </span>
                </div>
                <p className="text-xs text-amber-800">
                  Esta aula já foi realizada e registrada com sucesso. Clique abaixo para consultar o espelho da chamada, ponto e fotos.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const t = turmaModal;
                    const d = dataAula;
                    const ex = execucaoAtiva;
                    setTurmaModal(null);
                    setTurmaInfoModal(t);
                    setDataInfoModal(d);
                    setExecucaoInfoModal(ex);
                    setShowInfoModal(true);
                  }}
                  className="w-full justify-center flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-amber-700 transition-colors active:scale-95 cursor-pointer"
                >
                  <FileText className="h-5 w-5" />
                  <span>INFORMAÇÕES DA AULA</span>
                </button>
              </div>
            ) : execucaoAtiva && execucaoAtiva.status === "em_andamento" ? (
              <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 flex flex-col gap-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-sky-800 flex items-center gap-1.5">
                  <PlayCircle className="h-4 w-4 text-sky-600" />
                  <span>Aula em Andamento</span>
                </h4>
                <p className="text-xs text-sky-700 mb-2">
                  Esta aula já foi iniciada e está com o cronômetro em andamento.
                </p>
                <Link
                  href={`/professor/aula/${turmaModal.id}`}
                  className="w-full justify-center flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-sky-700 transition-colors active:scale-95"
                >
                  <StopCircle className="h-5 w-5" />
                  <span>⏩ CONTINUAR AULA EM ANDAMENTO</span>
                </Link>
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col gap-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                  <PlayCircle className="h-4 w-4 text-emerald-600" />
                  <span>Fluxo Unificado de Aula</span>
                </h4>
                <p className="text-xs text-emerald-700 mb-2">
                  Inicie o fluxo unificado para registrar o seu ponto, enviar o relatório fotográfico e realizar a chamada de uma só vez.
                </p>
                <Link
                  href={`/professor/aula/${turmaModal.id}`}
                  className="w-full justify-center flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors active:scale-95"
                >
                  <PlayCircle className="h-5 w-5" />
                  <span>▶ INICIAR AULA (Ponto, Relatório e Chamada)</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
      {/* MODAL BLOQUEANTE: AULA AUTO-ENCERRADA */}
      {autoEncerradas.length > 0 && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600 shrink-0">
                <AlertCircle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-zinc-900">Aula Encerrada Automaticamente</h3>
                <p className="text-xs text-zinc-500">Confirme o encerramento para continuar usando o sistema.</p>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
              <p className="font-bold mb-1">Sua aula não foi encerrada manualmente.</p>
              <p className="text-xs text-amber-700">
                O sistema registrou o encerramento no horário previsto. Confirme abaixo para liberar o sistema.
              </p>
            </div>

            {autoEncerradas.map((ae) => {
              const turmaInfo = turmas.find((t) => t.id === ae.turmaId);
              const aeS = getAeState(ae.id);
              return (
                <div key={ae.id} className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-zinc-500 uppercase">Turma</span>
                      <p className="text-sm font-bold text-zinc-900">{turmaInfo?.nome || ae.turmaId?.slice(0, 8) || "—"}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-zinc-500 uppercase">Data</span>
                      <p className="text-sm font-mono text-zinc-900">
                        {ae.data ? ae.data.split('-').reverse().join('/') : '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-zinc-600">
                    <span>Início previsto: <strong>{ae.horaInicioPrevista?.slice(0, 5)}</strong></span>
                    <span>Fim registrado: <strong>{ae.horaFimPrevista?.slice(0, 5)}</strong></span>
                  </div>

                  {/* Foto opcional */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-zinc-600">Foto comprobatória (opcional)</label>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          updateAeState(ae.id, { fotoFile: f, fotoPreview: URL.createObjectURL(f) });
                        }
                      }}
                      className="text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-zinc-200 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-zinc-700 hover:file:bg-zinc-300 cursor-pointer"
                    />
                    {aeS.fotoPreview && (
                      <img src={aeS.fotoPreview} alt="Preview" className="h-24 w-auto rounded-lg object-cover border" />
                    )}
                  </div>

                  {/* Divergência escondida */}
                  <button
                    type="button"
                    onClick={() => updateAeState(ae.id, { divergencia: !aeS.divergencia })}
                    className="text-[10px] text-zinc-400 hover:text-zinc-600 underline self-start cursor-pointer"
                  >
                    {aeS.divergencia ? 'Ocultar opções' : 'Houve divergência no horário?'}
                  </button>

                  {aeS.divergencia && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 flex flex-col gap-2">
                      <p className="font-bold">⚠ Solicitar revisão de horário</p>
                      <p>Descreva o que aconteceu. A informação será enviada ao coordenador para análise.</p>
                      <textarea
                        value={aeS.justificativa}
                        onChange={(e) => updateAeState(ae.id, { justificativa: e.target.value })}
                        rows={3}
                        placeholder="Ex: A aula terminou 20 minutos antes porque..."
                        className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-red-500 focus:outline-none"
                      />
                      <p className="text-[10px] text-red-500">Obs: O horário atual permanecerá até aprovação do coordenador.</p>
                    </div>
                  )}

                  {/* Botão confirmar */}
                  <button
                    type="button"
                    disabled={confirmandoAutoId === ae.id}
                    onClick={async () => {
                      if (aeS.divergencia && !aeS.justificativa.trim()) {
                        toast.error('Descreva a divergência antes de confirmar.');
                        return;
                      }
                      setConfirmandoAutoId(ae.id);
                      try {
                        let fotoUrl: string | undefined;
                        if (aeS.fotoFile) {
                          fotoUrl = await professoresApi.uploadComprovacao(aeS.fotoFile, aeS.fotoFile.name);
                        }
                        await execucoesAulaApi.confirmarEncerramento(ae.id, {
                          fotoComprovanteUrl: fotoUrl,
                          divergencia: aeS.divergencia,
                          justificativaDivergencia: aeS.divergencia ? aeS.justificativa.trim() : undefined,
                        });
                        setAutoEncerradas((prev) => prev.filter((x) => x.id !== ae.id));
                        setAutoEncerradaState((prev) => {
                          const next = { ...prev };
                          delete next[ae.id];
                          return next;
                        });
                        toast.success(
                          aeS.divergencia
                            ? 'Divergência registrada. Aguardando aprovação do coordenador.'
                            : 'Encerramento confirmado com sucesso.'
                        );
                      } catch (err: any) {
                        toast.error(err.message || 'Erro ao confirmar.');
                      } finally {
                        setConfirmandoAutoId(null);
                      }
                    }}
                    className="w-full rounded-xl bg-amber-600 px-4 py-3 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    {confirmandoAutoId === ae.id ? 'Confirmando...' : '✓ Confirmar Encerramento'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL AO CONECTAR / REGULARIZAR AULAS PENDENTES (OFFLINE/RETROATIVO) */}
      {modalPendentesAberto && (
        <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl border border-zinc-200 flex flex-col gap-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-zinc-900">Aulas Pendentes de Registro</h3>
                  <p className="text-xs text-zinc-500">Regularize treinos anteriores para lançar ponto e chamada</p>
                </div>
              </div>
              <button
                type="button"
                onClick={fecharModalPendencias}
                className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex flex-col gap-1">
              <p className="font-bold">Ficou sem conexão ou não conseguiu registrar no horário?</p>
              <p className="text-amber-800 text-[11px] leading-relaxed">
                Clique em uma aula para lançá-la. O sistema solicitará sua justificativa retroativa e registrará seu ponto.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 max-h-80 overflow-y-auto divide-y divide-zinc-100">
              {aulasPendentes.map((ap) => (
                <div
                  key={ap.id}
                  className="pt-2.5 first:pt-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 p-3 rounded-2xl bg-zinc-50/70 border border-zinc-200 hover:bg-amber-50/40 hover:border-amber-200 transition-all"
                >
                  <div className="min-w-0">
                    <h4 className="font-bold text-zinc-900 text-xs truncate">{ap.turmaNome}</h4>
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-600 mt-0.5">
                      <span className="font-semibold text-amber-800">{ap.diaSemana}, {ap.dataFormatada}</span>
                      <span>·</span>
                      <span>{ap.horaInicio} às {ap.horaFim}</span>
                    </div>
                    {ap.nucleoNome && (
                      <p className="text-[10px] text-zinc-400 mt-0.5 truncate">📍 {ap.nucleoNome}</p>
                    )}
                  </div>

                  <Link
                    href={`/professor/aula/${ap.turmaId}?data=${ap.data}`}
                    onClick={() => setModalPendentesAberto(false)}
                    className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white px-3.5 py-2 text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <PlayCircle className="h-4 w-4" />
                    <span>Regularizar</span>
                  </Link>
                </div>
              ))}
            </div>

            <div className="border-t border-zinc-100 pt-3 flex items-center justify-between">
              <span className="text-[11px] text-zinc-400">
                {aulasPendentes.length} {aulasPendentes.length === 1 ? "pendência encontrada" : "pendências encontradas"}
              </span>
              <button
                type="button"
                onClick={fecharModalPendencias}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
              >
                Lembrar mais tarde
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE RESUMO SEMANAL (TEXTO) */}
      {showResumoSemana && (() => {
        const SIGLAS_DIA_MAP: Record<number, string> = { 0: "Dom", 1: "Seg", 2: "Ter", 3: "Qua", 4: "Qui", 5: "Sex", 6: "Sáb" };
        const hoje = new Date();
        const diaAtual = hoje.getDay();

        // Mapa de data por dia da semana
        const dataPorSigla: Record<string, string> = {};
        [0, 1, 2, 3, 4, 5, 6].forEach(num => {
          const diff = num - diaAtual;
          const d = new Date(hoje);
          d.setDate(hoje.getDate() + diff);
          const sigla = SIGLAS_DIA_MAP[num];
          dataPorSigla[sigla] = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
        });

        const NOMES_CURTOS: Record<string, string> = { Dom: "Dom", Seg: "Seg", Ter: "Ter", Qua: "Qua", Qui: "Qui", Sex: "Sex", "Sáb": "Sáb" };

        // Agrupar por turma
        const blocosPorTurma = turmas.map(t => {
          const nucleoNome = t.nucleo?.identificacao || nucleo?.identificacao || "Polo";
          const diasDaTurma = [...(t.slots ?? [])]
            .sort((a: any, b: any) => {
              const ordem: Record<string, number> = { Dom: 0, Seg: 1, Ter: 2, Qua: 3, Qui: 4, Sex: 5, "Sáb": 6 };
              return (ordem[a.dia] ?? 9) - (ordem[b.dia] ?? 9);
            })
            .map((s: any) => {
              const data = dataPorSigla[s.dia] || "";
              const fmtHora = (v: string | number) => {
                const str = String(v);
                return str.includes(':') ? str.slice(0, 5) : `${str.padStart(2, '0')}:00`;
              };
              return `• ${NOMES_CURTOS[s.dia] ?? s.dia} (${data}) — ${fmtHora(s.inicio)} às ${fmtHora(s.fim)}`;
            });

          if (diasDaTurma.length === 0) return null;

          return `*${t.nome}*\n📍 _${nucleoNome}_\n${diasDaTurma.join("\n")}`;
        }).filter(Boolean);

        const textoResumo = blocosPorTurma.length > 0
          ? blocosPorTurma.join("\n\n")
          : "Nenhuma aula programada para esta semana.";

        const textoCompleto = `*GRADE SEMANAL*\n_${professor?.nomeCompleto || "Professor"}_\n\n${textoResumo}\n\n✅ *${turmas.length} turma(s) no total*`;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm animate-in fade-in">
            <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-zinc-200 flex flex-col gap-4 max-h-[85vh]">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-sky-600 tracking-wider">Resumo Textual</span>
                  <h3 className="text-lg font-extrabold text-zinc-900">Grade da Semana</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowResumoSemana(false)}
                  className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="overflow-y-auto flex-1 rounded-xl bg-zinc-50 border border-zinc-200 p-4">
                <pre className="text-xs text-zinc-800 font-mono whitespace-pre-wrap leading-relaxed">{textoCompleto}</pre>
              </div>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(textoCompleto);
                  toast.success("Resumo copiado!");
                }}
                className="flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-sky-700 transition-colors active:scale-95 w-full"
              >
                <Copy className="h-4 w-4" />
                <span>Copiar Resumo</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* MODAL DE INFORMAÇÕES DA AULA EXECUTADA */}
      {turmaInfoModal && (
        <ModalInformacoesAula
          isOpen={showInfoModal}
          onClose={() => {
            setShowInfoModal(false);
            setTurmaInfoModal(null);
          }}
          turma={turmaInfoModal}
          dataAula={dataInfoModal}
          execucaoInicial={execucaoInfoModal as any}
        />
      )}

      {/* MODAL SOMENTE LEITURA DE CONSULTA DE ALUNOS (POR TURMA OU TODOS) */}
      {consultaModalAberto && (
        <ModalConsultaAlunosProfessor
          key={turmaConsultaSelecionada?.id ?? "todos"}
          isOpen={consultaModalAberto}
          onClose={() => {
            setConsultaModalAberto(false);
            setTurmaConsultaSelecionada(null);
          }}
          turmaInicial={turmaConsultaSelecionada}
          turmas={turmas}
          todosBeneficiarios={todosBeneficiarios}
          beneficiariosSemTurma={beneficiariosSemTurma}
          nucleo={nucleo}
        />
      )}
    </div>
  );
}
