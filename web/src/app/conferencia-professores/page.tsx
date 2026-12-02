"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import {
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Calendar,
  Clock,
  School,
  AlertCircle,
  Loader2,
  Check,
  Send,
  Plus,
  Trash2,
  Lock,
  Pencil,
  X,
  ChevronDown,
  Search,
} from "lucide-react";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import { FormularioEncerradoScreen } from "@/components/shared/FormularioEncerradoScreen";
import { FORMULARIOS_PUBLICOS } from "@/lib/config/formularios";

interface Nucleo {
  id: string;
  identificacao: string;
  nome_local?: string;
}

interface Professor {
  id: string;
  nome_completo: string;
  nucleo_id?: string;
}

interface Atividade {
  id: string;
  nome: string;
}

const DIAS_SEMANA_LISTA = [
  { id: "Seg", nome: "Segunda-feira", curto: "Segunda" },
  { id: "Ter", nome: "Terça-feira", curto: "Terça" },
  { id: "Qua", nome: "Quarta-feira", curto: "Quarta" },
  { id: "Qui", nome: "Quinta-feira", curto: "Quinta" },
  { id: "Sex", nome: "Sexta-feira", curto: "Sexta" },
  { id: "Sab", nome: "Sábado", curto: "Sábado" },
  { id: "Dom", nome: "Domingo", curto: "Domingo" },
];

const IDADES_OPCOES = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

interface AulaItem {
  id: string;
  inicio: string;
  fim: string;
  idadeMin: number;
  idadeMax: number;
}

function timeToMinutes(t: string): number {
  if (!t || !t.includes(":")) return 0;
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function getErrosAula(diaId: string, aulaIndex: number, aulas: AulaItem[]): string[] {
  const aula = aulas[aulaIndex];
  if (!aula) return [];
  const erros: string[] = [];

  const tInicio = timeToMinutes(aula.inicio);
  const tFim = timeToMinutes(aula.fim);

  if (!aula.inicio || !aula.fim) {
    erros.push("Horário de início e término são obrigatórios.");
  } else if (tFim <= tInicio) {
    erros.push("Horário de término deve ser mais tarde que o início.");
  }

  if (aulaIndex > 0) {
    const anterior = aulas[aulaIndex - 1];
    const tFimAnterior = timeToMinutes(anterior.fim);
    if (tInicio < tFimAnterior) {
      erros.push(`Horário de início sobrepõe a aula anterior (que termina às ${anterior.fim}).`);
    }
  }

  if (Number(aula.idadeMin) > Number(aula.idadeMax)) {
    erros.push("Idade mínima não pode ser maior que a idade máxima.");
  }

  return erros;
}

// =========================================================================
// COMPONENTES DE SELEÇÃO E DROPDOWN CSS CUSTOMIZADOS (ELEGANTES E MOBILE)
// =========================================================================

interface OptionItem {
  value: string | number;
  label: string;
  disabled?: boolean;
  sublabel?: string;
}

function CustomSelect({
  value,
  onChange,
  options,
  placeholder = "-- Toque para selecionar --",
  searchable = false,
  className = "",
  buttonClassName = "",
  size = "md",
  disabled = false,
}: {
  value: string | number;
  onChange: (val: any) => void;
  options: OptionItem[];
  placeholder?: string;
  searchable?: boolean;
  className?: string;
  buttonClassName?: string;
  size?: "sm" | "md";
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent | TouchEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutside);
      document.addEventListener("touchstart", handleOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [open]);

  const selectedOption = options.find((o) => o.value === value);

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchTerm.trim()) return options;
    const term = searchTerm.toLowerCase();
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(term) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(term))
    );
  }, [options, searchable, searchTerm]);

  return (
    <div ref={containerRef} className={`relative ${open ? "z-50" : "z-auto"} ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setOpen((prev) => !prev);
            setSearchTerm("");
          }
        }}
        className={`w-full flex items-center justify-between bg-white font-bold text-zinc-900 transition-all text-left shadow-2xs ${
          open
            ? "border-2 border-sky-500 ring-2 ring-sky-100"
            : "border border-zinc-300 hover:border-zinc-400"
        } ${
          size === "sm"
            ? "h-8.5 px-2.5 text-xs rounded-xl"
            : "h-12 px-4 text-sm sm:text-base rounded-xl"
        } ${disabled ? "opacity-50 cursor-not-allowed bg-zinc-50" : ""} ${buttonClassName}`}
      >
        <span className={`truncate ${!selectedOption ? "text-zinc-400 font-normal" : ""}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`shrink-0 ml-1.5 transition-transform duration-200 text-zinc-400 ${
            size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"
          } ${open ? "rotate-180 text-sky-600" : ""}`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-50 left-0 mt-1.5 bg-white border border-zinc-200 rounded-2xl shadow-2xl overflow-hidden animate-fadeIn ${
            size === "sm" ? "min-w-[140px] w-full" : "w-full"
          }`}
        >
          {searchable && (
            <div className="p-2 border-b border-zinc-100 bg-zinc-50/70">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar opção..."
                  className="w-full h-8 pl-8 pr-2 text-xs rounded-lg border border-zinc-200 bg-white text-zinc-800 placeholder-zinc-400 focus:outline-none focus:border-sky-500"
                  autoFocus
                />
              </div>
            </div>
          )}

          <div className="max-h-56 overflow-y-auto p-1 divide-y divide-zinc-50">
            {filteredOptions.length === 0 ? (
              <div className="py-3 px-3 text-xs text-zinc-400 text-center">
                Nenhum resultado encontrado
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => {
                      if (!opt.disabled) {
                        onChange(opt.value);
                        setOpen(false);
                      }
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-between transition-colors ${
                      opt.disabled
                        ? "text-zinc-400 bg-zinc-50/60 cursor-not-allowed italic"
                        : isSelected
                        ? "bg-sky-50 text-sky-700 font-bold"
                        : "text-zinc-700 hover:bg-zinc-100/80"
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="truncate">{opt.label}</div>
                      {opt.sublabel && (
                        <div className="text-3xs text-zinc-400 truncate">{opt.sublabel}</div>
                      )}
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-sky-600 shrink-0 stroke-[2.5]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Seletor de Horários CSS elegante (sem widgets nativos do navegador)
function TimeSelect({
  value,
  onChange,
  className = "",
}: {
  value: string;
  onChange: (val: string) => void;
  className?: string;
}) {
  const timeOptions = useMemo(() => {
    const list: string[] = [];
    for (let h = 6; h <= 22; h++) {
      for (const m of [0, 15, 30, 45]) {
        if (h === 22 && m > 0) break;
        const hh = String(h).padStart(2, "0");
        const mm = String(m).padStart(2, "0");
        list.push(`${hh}:${mm}`);
      }
    }
    if (value && !list.includes(value)) {
      list.push(value);
      list.sort();
    }
    return list.map((t) => ({ value: t, label: t }));
  }, [value]);

  return (
    <CustomSelect
      value={value}
      onChange={onChange}
      options={timeOptions}
      placeholder="00:00"
      size="sm"
      className={className}
      buttonClassName="font-mono font-bold text-center justify-center gap-1"
    />
  );
}

// Seletor de Idades CSS elegante (4 a 21 anos)
function AgeSelect({
  value,
  onChange,
  minAllowed = 4,
  maxAllowed = 21,
  className = "",
}: {
  value: number;
  onChange: (val: number) => void;
  minAllowed?: number;
  maxAllowed?: number;
  className?: string;
}) {
  const options = useMemo(() => {
    const list: OptionItem[] = [];
    for (let i = 4; i <= 21; i++) {
      list.push({
        value: i,
        label: `${i} anos`,
        disabled: i < minAllowed || i > maxAllowed,
      });
    }
    return list;
  }, [minAllowed, maxAllowed]);

  return (
    <CustomSelect
      value={value}
      onChange={(v) => onChange(Number(v))}
      options={options}
      placeholder="Selecione"
      size="sm"
      className={className}
      buttonClassName="text-center justify-center gap-1 font-bold"
    />
  );
}

export default function ConferenciaProfessoresPage() {
  if (!FORMULARIOS_PUBLICOS.conferenciaProfessores) {
    return <FormularioEncerradoScreen />;
  }
  return <ConferenciaProfessoresConteudo />;
}

function ConferenciaProfessoresConteudo() {
  const { t } = useDicionario();
  const termoProfessor = t("termoResponsavel", "Professor");
  const termoProfessores = t("termoResponsaveis", "Professores");
  const termoParticipantes = t("termoBeneficiarios", "Alunos");
  const termoTurma = t("termoGrupo", "Turma");
  const termoTurmas = t("termoGrupos", "Turmas");
  const termoNucleo = t("termoLocal", "Núcleo");
  const termoAula = t("termoSessao", "Aula");
  const termoAulas = t("termoSessoes", "Aulas");
  const termoModalidade = t("termoAtividade", "Modalidade");

  const [loadingDados, setLoadingDados] = useState(true);
  const [nucleos, setNucleos] = useState<Nucleo[]>([]);
  const [professores, setProfessores] = useState<Professor[]>([]);
  const [atividades, setAtividades] = useState<Atividade[]>([]);
  const [nucleosPreenchidosIds, setNucleosPreenchidosIds] = useState<string[]>([]);

  // Passos: 1 (Identificação), 2 (Dias da semana), 3 (Aulas de cada dia), 4 (Sucesso)
  const [passo, setPasso] = useState<number>(1);

  // Passo 1: Identificação
  const [nucleoSelecionadoId, setNucleoSelecionadoId] = useState<string>("");
  const [professorSelecionadoId, setProfessorSelecionadoId] = useState<string>("");
  const [professorNomeManual, setProfessorNomeManual] = useState<string>("");
  const [modalidade, setModalidade] = useState<string>("");
  const [modalidadeManual, setModalidadeManual] = useState<string>("");
  const [nomeConfirmado, setNomeConfirmado] = useState<boolean | null>(null);
  const [trocarProfessor, setTrocarProfessor] = useState<boolean>(false);
  const [mostrarListaProfessores, setMostrarListaProfessores] = useState<boolean>(false);
  const inputNomeRef = useRef<HTMLInputElement>(null);

  // Passo 2: Dias da semana selecionados (iniciar vazio)
  const [diasSelecionados, setDiasSelecionados] = useState<string[]>([]);

  // Passo 3: Mapa de aulas por dia (iniciar vazio)
  const [aulasPorDia, setAulasPorDia] = useState<Record<string, AulaItem[]>>({});

  // Passo 3: Controle sequencial de dias (apenas 1 dia aberto por vez)
  const [diaAtivoIndex, setDiaAtivoIndex] = useState<number>(0);
  const [diasConfirmados, setDiasConfirmados] = useState<string[]>([]);

  // Observações gerais e status de envio
  const [observacoes, setObservacoes] = useState<string>("");
  const [enviando, setEnviando] = useState<boolean>(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<boolean>(false);

  // Carregar dados de núcleos e professores
  useEffect(() => {
    async function carregar() {
      try {
        setLoadingDados(true);
        const res = await fetch("/api/conferencia-professores");
        const data = await res.json();
        if (data.nucleos) setNucleos(data.nucleos);
        if (data.professores) setProfessores(data.professores);
        if (data.atividades) setAtividades(data.atividades);
        if (data.nucleosPreenchidosIds) setNucleosPreenchidosIds(data.nucleosPreenchidosIds);
      } catch (err) {
        console.error("Erro ao carregar dados:", err);
      } finally {
        setLoadingDados(false);
      }
    }
    carregar();
  }, []);

  // Professores disponíveis para o núcleo selecionado
  const professoresDoNucleo = useMemo(() => {
    if (!nucleoSelecionadoId) return professores;
    const filtrados = professores.filter((p) => p.nucleo_id === nucleoSelecionadoId);
    return filtrados.length > 0 ? filtrados : professores;
  }, [nucleoSelecionadoId, professores]);

  // Professor sugerido diretamente pelo vínculo do núcleo
  const professorSugerido = useMemo(() => {
    if (!nucleoSelecionadoId) return null;
    const direto = professores.find((p) => p.nucleo_id === nucleoSelecionadoId);
    if (direto) return direto;
    if (professoresDoNucleo.length === 1) return professoresDoNucleo[0];
    return null;
  }, [nucleoSelecionadoId, professores, professoresDoNucleo]);

  // Toggle de seleção do dia da semana
  const toggleDia = (diaId: string) => {
    setDiasSelecionados((prev) => {
      const existe = prev.includes(diaId);
      let novaLista: string[];
      if (existe) {
        setDiasConfirmados((conf) => conf.filter((d) => d !== diaId));
        novaLista = prev.filter((d) => d !== diaId);
      } else {
        setAulasPorDia((aulas) => {
          if (!aulas[diaId] || aulas[diaId].length === 0) {
            return {
              ...aulas,
              [diaId]: [
                {
                  id: Math.random().toString(36).substring(2, 9),
                  inicio: "08:00",
                  fim: "09:30",
                  idadeMin: 8,
                  idadeMax: 11,
                },
              ],
            };
          }
          return aulas;
        });
        novaLista = [...prev, diaId];
      }
      return novaLista.sort(
        (a, b) =>
          DIAS_SEMANA_LISTA.findIndex((d) => d.id === a) -
          DIAS_SEMANA_LISTA.findIndex((d) => d.id === b)
      );
    });
  };

  // Validação de todas as aulas de um dia
  const validarDia = (diaId: string): boolean => {
    const aulas = aulasPorDia[diaId] || [];
    if (aulas.length === 0) return false;
    for (let i = 0; i < aulas.length; i++) {
      const erros = getErrosAula(diaId, i, aulas);
      if (erros.length > 0) return false;
    }
    return true;
  };

  // Confirmar aulas do dia e avançar para o próximo dia
  const confirmarDiaEAvancar = (diaId: string, idxAtual: number) => {
    if (!validarDia(diaId)) return;

    setDiasConfirmados((prev) => (prev.includes(diaId) ? prev : [...prev, diaId]));

    // Procura o próximo dia ainda não confirmado a partir do atual
    const proximoNaoConfirmado = diasSelecionados.findIndex(
      (d, i) => i > idxAtual && !diasConfirmados.includes(d)
    );

    if (proximoNaoConfirmado !== -1) {
      setDiaAtivoIndex(proximoNaoConfirmado);
    } else if (idxAtual + 1 < diasSelecionados.length && !diasConfirmados.includes(diasSelecionados[idxAtual + 1])) {
      setDiaAtivoIndex(idxAtual + 1);
    } else {
      // Se todos os outros já foram confirmados ou é o último dia
      setDiaAtivoIndex(-1);
    }
  };

  // Reabrir dia confirmado para edição
  const editarDia = (diaId: string, idx: number) => {
    setDiasConfirmados((prev) => prev.filter((d) => d !== diaId));
    setDiaAtivoIndex(idx);
  };

  // Conferir se a última aula do dia está válida para permitir adicionar outra aula
  const podeAdicionarNovaAula = (diaId: string): boolean => {
    const aulas = aulasPorDia[diaId] || [];
    if (aulas.length === 0) return true;
    const indexUltima = aulas.length - 1;
    const erros = getErrosAula(diaId, indexUltima, aulas);
    return erros.length === 0;
  };

  // Adicionar aula a um dia específico
  const adicionarAulaNoDia = (diaId: string) => {
    if (!podeAdicionarNovaAula(diaId)) return;

    setAulasPorDia((prev) => {
      const listaAtual = prev[diaId] || [];
      const ultimaAula = listaAtual[listaAtual.length - 1];
      const proximoInicio = ultimaAula?.fim || "09:30";

      // Calcula fim estimado + 1h30
      const partes = proximoInicio.split(":");
      let novoFim = "11:00";
      if (partes.length === 2) {
        const hora = parseInt(partes[0], 10);
        const min = parseInt(partes[1], 10);
        const totalMin = hora * 60 + min + 90;
        const horaFim = Math.floor(totalMin / 60) % 24;
        const minFim = totalMin % 60;
        novoFim = `${String(horaFim).padStart(2, "0")}:${String(minFim).padStart(2, "0")}`;
      }

      const idadeMinSugerida = ultimaAula?.idadeMax ? Math.min(21, Number(ultimaAula.idadeMax)) : 12;
      const idadeMaxSugerida = Math.min(21, idadeMinSugerida + 3);

      const novaAula: AulaItem = {
        id: Math.random().toString(36).substring(2, 9),
        inicio: proximoInicio,
        fim: novoFim,
        idadeMin: idadeMinSugerida,
        idadeMax: idadeMaxSugerida,
      };

      return {
        ...prev,
        [diaId]: [...listaAtual, novaAula],
      };
    });
  };

  // Remover aula de um dia específico
  const removerAulaDoDia = (diaId: string, aulaId: string) => {
    setAulasPorDia((prev) => {
      const listaAtual = prev[diaId] || [];
      if (listaAtual.length <= 1) return prev; // Mantém pelo menos 1 aula
      return {
        ...prev,
        [diaId]: listaAtual.filter((a) => a.id !== aulaId),
      };
    });
  };

  // Atualizar campo de uma aula em um dia
  const updateAulaCampo = (
    diaId: string,
    aulaId: string,
    campo: keyof AulaItem,
    valor: any
  ) => {
    setAulasPorDia((prev) => ({
      ...prev,
      [diaId]: (prev[diaId] || []).map((a) => {
        if (a.id !== aulaId) return a;
        if (campo === "idadeMin") {
          const novaMin = Number(valor);
          const maxAtual = Number(a.idadeMax);
          return {
            ...a,
            idadeMin: novaMin,
            idadeMax: maxAtual < novaMin ? novaMin : a.idadeMax,
          };
        }
        if (campo === "idadeMax") {
          const novaMax = Number(valor);
          const minAtual = Number(a.idadeMin);
          return {
            ...a,
            idadeMax: novaMax,
            idadeMin: minAtual > novaMax ? novaMax : a.idadeMin,
          };
        }
        return { ...a, [campo]: valor };
      }),
    }));
  };

  // Identificação e nomes finais
  const nucleoNomeFinal = useMemo(() => {
    if (!nucleoSelecionadoId) return "";
    const n = nucleos.find((item) => item.id === nucleoSelecionadoId);
    return n ? n.identificacao : "";
  }, [nucleoSelecionadoId, nucleos]);

  const professorNomeFinal = useMemo(() => {
    if (professorSelecionadoId === "outro" || (trocarProfessor && !mostrarListaProfessores && professorNomeManual.trim())) {
      return professorNomeManual.trim();
    }
    if (!professorSelecionadoId) return "";
    const p = professores.find((item) => item.id === professorSelecionadoId);
    return p ? p.nome_completo : "";
  }, [professorSelecionadoId, professorNomeManual, professores, trocarProfessor, mostrarListaProfessores]);

  const modalidadeFinal = useMemo(() => {
    if (modalidade === "Outra") return modalidadeManual.trim();
    return modalidade;
  }, [modalidade, modalidadeManual]);

  // Validações dos passos
  const podeAvancarPasso1 = Boolean(
    nucleoNomeFinal && professorNomeFinal && modalidadeFinal && nomeConfirmado === true
  );

  const podeAvancarPasso2 = diasSelecionados.length > 0;

  // Validação geral do Passo 3 para envio (todos os dias devem estar confirmados e válidos)
  const podeEnviarPasso3 = useMemo(() => {
    if (diasSelecionados.length === 0) return false;
    const todosConfirmados = diasSelecionados.every((d) => diasConfirmados.includes(d));
    if (!todosConfirmados) return false;
    for (const diaId of diasSelecionados) {
      if (!validarDia(diaId)) return false;
    }
    return true;
  }, [diasSelecionados, diasConfirmados, aulasPorDia]);

  // Total geral de aulas na semana
  const totalAulasSemana = useMemo(() => {
    return diasSelecionados.reduce((acc, diaId) => acc + (aulasPorDia[diaId]?.length || 0), 0);
  }, [diasSelecionados, aulasPorDia]);

  // Enviar formulário
  const handleSubmit = async () => {
    try {
      setEnviando(true);
      setErroEnvio(null);

      const aulasFormatadasPorDia: Record<string, any[]> = {};
      diasSelecionados.forEach((diaId) => {
        const diaNome = DIAS_SEMANA_LISTA.find((d) => d.id === diaId)?.nome || diaId;
        const aulas = aulasPorDia[diaId] || [];
        aulasFormatadasPorDia[diaNome] = aulas.map((a, index) => ({
          aula_numero: index + 1,
          horario_inicio: a.inicio,
          horario_fim: a.fim,
          idade_minima: Number(a.idadeMin),
          idade_maxima: Number(a.idadeMax),
        }));
      });

      const payloadDados = {
        dias_semana: diasSelecionados.map(
          (d) => DIAS_SEMANA_LISTA.find((item) => item.id === d)?.nome || d
        ),
        total_aulas_semana: totalAulasSemana,
        aulas_por_dia: aulasFormatadasPorDia,
      };

      const res = await fetch("/api/conferencia-professores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nucleoId: nucleoSelecionadoId,
          nucleoNome: nucleoNomeFinal,
          professorId: professorSelecionadoId !== "outro" ? professorSelecionadoId : null,
          professorNome: professorNomeFinal,
          modalidadeId: null,
          modalidadeNome: modalidadeFinal,
          qtdTurmas: totalAulasSemana,
          dadosTurmas: payloadDados,
          observacoes: observacoes.trim() || null,
        }),
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || "Erro ao salvar resposta no servidor.");
      }

      setSucesso(true);
      setPasso(4);
    } catch (err: any) {
      console.error(err);
      setErroEnvio(err.message || "Ocorreu um erro ao enviar suas respostas. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-zinc-50 to-white text-zinc-900 pb-20">
      {/* Top Banner */}
      <header className="bg-sky-700 text-white shadow-md">
        <div className="max-w-2xl mx-auto px-4 py-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center shrink-0">
              <School className="w-7 h-7 text-sky-200" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold text-sky-200">
                Escolinhas de Inclusão e Cidadania
              </p>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight">
                Conferência de {termoAulas} dos {termoProfessores}
              </h1>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-sky-100 mt-2">
            Confira diretamente os dias, horários e faixas etárias de cada {termoAula.toLowerCase()} que você aplica no seu {termoNucleo.toLowerCase()}.
          </p>
        </div>
      </header>

      {/* Barra de Progresso */}
      {!sucesso && (
        <div className="max-w-2xl mx-auto px-4 pt-6">
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-zinc-200/80 mb-6">
            <div className="flex items-center justify-between text-xs font-bold text-zinc-600 mb-2">
              <span>Passo {passo} de 3</span>
              <span>
                {passo === 1 && `${termoNucleo} e Nome`}
                {passo === 2 && `Dias de ${termoAula.toLowerCase()}`}
                {passo === 3 && `Horários e idades das ${termoAulas.toLowerCase()}`}
              </span>
            </div>
            <div className="w-full bg-zinc-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-sky-600 h-full transition-all duration-300 rounded-full"
                style={{ width: `${(passo / 3) * 100}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo Principal */}
      <main className="max-w-2xl mx-auto px-4">
        {loadingDados ? (
          <div className="bg-white rounded-3xl p-12 text-center shadow-sm border border-zinc-200/80">
            <Loader2 className="w-10 h-10 text-sky-600 animate-spin mx-auto mb-3" />
            <p className="text-zinc-600 font-medium">Carregando formulário...</p>
          </div>
        ) : sucesso ? (
          /* TELA FINAL: SUCESSO */
          <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-sm border border-emerald-200 text-center animate-fadeIn">
            <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-inner">
              <CheckCircle2 className="w-12 h-12" />
            </div>
            <h2 className="text-2xl font-black text-zinc-900 mb-2">
              Respostas Registradas!
            </h2>
            <p className="text-zinc-600 text-sm max-w-md mx-auto mb-6">
              Muito obrigado, {termoProfessor}(a) <strong>{professorNomeFinal}</strong>! As informações das {termoAulas.toLowerCase()} do seu {termoNucleo.toLowerCase()} (
              <strong>{nucleoNomeFinal}</strong>) foram salvas com sucesso.
            </p>

            <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 text-left text-xs sm:text-sm text-zinc-700 space-y-2 mb-6">
              <p>
                <strong>{termoModalidade}:</strong> {modalidadeFinal}
              </p>
              <p>
                <strong>Dias de {termoAula.toLowerCase()}:</strong>{" "}
                {diasSelecionados
                  .map((d) => DIAS_SEMANA_LISTA.find((item) => item.id === d)?.nome)
                  .join(", ")}
              </p>
              <p>
                <strong>Total de {termoAulas.toLowerCase()} na semana:</strong> {totalAulasSemana} {termoAulas.toLowerCase()}
              </p>
            </div>

            <button
              onClick={() => {
                setSucesso(false);
                setPasso(1);
                setModalidade("");
                setNucleoSelecionadoId("");
                setProfessorSelecionadoId("");
                setProfessorNomeManual("");
                setNomeConfirmado(null);
                setTrocarProfessor(false);
                setMostrarListaProfessores(false);
              }}
              className="px-6 py-3 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold text-sm transition-all shadow-sm"
            >
              Preencher Novamente / Outro {termoProfessor}
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-zinc-200/80">
            {/* ========================================================= */}
            {/* PASSO 1: NÚCLEO E NOME                                    */}
            {/* ========================================================= */}
            {passo === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-900 flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center text-sm font-black shrink-0">
                      1
                    </span>
                    {termoNucleo} e Nome
                  </h2>
                  <p className="text-xs sm:text-sm text-zinc-500 mt-1">
                    Selecione seu {termoNucleo.toLowerCase()}, confirme seu nome e qual atividade você leciona.
                  </p>
                </div>

                {/* Núcleo com Dropdown CSS elegante */}
                <div>
                  <label className="block text-base sm:text-lg font-bold text-zinc-900 mb-2">
                    Qual é o {termoNucleo.toLowerCase()} onde você dá {termoAulas.toLowerCase()}? <span className="text-rose-500">*</span>
                  </label>
                  <CustomSelect
                    value={nucleoSelecionadoId}
                    onChange={(val) => {
                      setNucleoSelecionadoId(val);
                      setProfessorSelecionadoId("");
                      setProfessorNomeManual("");
                      setNomeConfirmado(null);
                      setTrocarProfessor(false);
                      setMostrarListaProfessores(false);
                    }}
                    placeholder={`-- Toque para selecionar seu ${termoNucleo.toLowerCase()} --`}
                    options={nucleos.map((n) => {
                      const jaPreenchido = nucleosPreenchidosIds.includes(n.id);
                      return {
                        value: n.id,
                        label: jaPreenchido
                          ? `✓ ${n.identificacao} (Já preenchido)`
                          : `${n.identificacao}${n.nome_local ? ` (${n.nome_local})` : ""}`,
                        disabled: jaPreenchido,
                      };
                    })}
                    searchable
                  />
                </div>

                {/* Pergunta do Nome com exibição e botões SIM / NÃO */}
                {nucleoSelecionadoId && (
                  <div className="animate-fadeIn">
                    <label className="block text-base sm:text-lg font-bold text-zinc-900 mb-2">
                      Esse é o seu nome? <span className="text-rose-500">*</span>
                    </label>

                    {trocarProfessor ? (
                      mostrarListaProfessores ? (
                        /* Modo: Selecionar outro professor da lista cadastrada */
                        <div className="space-y-3 bg-zinc-50 border-2 border-zinc-200 rounded-2xl p-4 sm:p-5 animate-fadeIn">
                          <div className="flex items-center justify-between">
                            <p className="text-xs sm:text-sm font-bold text-zinc-700">
                              Selecione seu nome na lista de {termoProfessores.toLowerCase()}:
                            </p>
                            <button
                              type="button"
                              onClick={() => setMostrarListaProfessores(false)}
                              className="text-xs font-bold text-sky-600 hover:underline"
                            >
                              ← Voltar para editar nome
                            </button>
                          </div>
                          <CustomSelect
                            value={professorSelecionadoId}
                            onChange={(val) => {
                              setProfessorSelecionadoId(val);
                              setProfessorNomeManual("");
                              setNomeConfirmado(true);
                            }}
                            placeholder="-- Toque para selecionar seu nome --"
                            options={professores.map((p) => ({
                              value: p.id,
                              label: p.nome_completo,
                            }))}
                            searchable
                          />
                          {professorSugerido && (
                            <button
                              type="button"
                              onClick={() => {
                                setTrocarProfessor(false);
                                setNomeConfirmado(null);
                                setProfessorSelecionadoId("");
                                setProfessorNomeManual("");
                                setMostrarListaProfessores(false);
                              }}
                              className="text-xs font-bold text-zinc-500 hover:text-zinc-800 hover:underline inline-block pt-1"
                            >
                              ← Voltar para {professorSugerido.nome_completo}
                            </button>
                          )}
                        </div>
                      ) : nomeConfirmado ? (
                        /* Estado 2: Nome corrigido com sucesso e confirmado */
                        <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 sm:p-5 shadow-sm animate-fadeIn">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                                <Check className="w-5 h-5 stroke-[3]" />
                              </div>
                              <div className="min-w-0">
                                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 block">
                                  Nome corrigido e confirmado
                                </span>
                                <div className="text-base sm:text-lg font-black text-zinc-900 truncate">
                                  {professorNomeManual.trim()}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setNomeConfirmado(false)}
                              className="shrink-0 px-3 py-2 rounded-xl border-2 border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                          </div>
                          {professorSugerido && (
                            <div className="mt-3 pt-3 border-t border-emerald-200/60 flex items-center justify-between text-xs">
                              <span className="text-emerald-700">
                                Nome anterior: <span className="line-through text-zinc-500">{professorSugerido.nome_completo}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setTrocarProfessor(false);
                                  setNomeConfirmado(null);
                                  setProfessorSelecionadoId("");
                                  setProfessorNomeManual("");
                                }}
                                className="text-zinc-500 hover:text-zinc-800 underline font-semibold"
                              >
                                Desfazer correção
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        /* Estado 1: Campo preenchido com nome atual em DESTAQUE para correção */
                        <div className="bg-amber-50/90 border-2 border-amber-400 rounded-2xl p-4 sm:p-6 shadow-md shadow-amber-500/10 ring-4 ring-amber-200/60 animate-fadeIn space-y-4">
                          <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                              <Pencil className="w-5 h-5 stroke-[2.5]" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-md bg-amber-200 text-amber-900 text-[10px] font-black uppercase tracking-wider">
                                  Correção de Nome
                                </span>
                              </div>
                              <h3 className="text-base sm:text-lg font-extrabold text-amber-950 mt-1">
                                Corrija o seu nome abaixo:
                              </h3>
                              <p className="text-xs sm:text-sm text-amber-900/80 mt-0.5">
                                O nome vinculado a este {termoNucleo.toLowerCase()} é <strong>{professorSugerido?.nome_completo}</strong>. Altere o texto no campo e clique em <strong>Confirmar Correção</strong>.
                              </p>
                            </div>
                          </div>

                          <div className="relative">
                            <label className="block text-xs font-black uppercase tracking-wider text-amber-950 mb-1.5">
                              Seu nome completo correto <span className="text-rose-600">*</span>:
                            </label>
                            <input
                              ref={inputNomeRef}
                              type="text"
                              value={professorNomeManual}
                              onChange={(e) => setProfessorNomeManual(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && professorNomeManual.trim().length >= 3) {
                                  e.preventDefault();
                                  setNomeConfirmado(true);
                                }
                              }}
                              placeholder="Digite seu nome completo"
                              className="w-full h-13 px-4 rounded-xl border-2 border-amber-500 bg-white font-extrabold text-base sm:text-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-4 focus:ring-amber-300 focus:border-amber-600 shadow-inner transition-all"
                            />
                            {professorNomeManual.trim().length > 0 && professorNomeManual.trim().length < 3 && (
                              <p className="text-xs font-semibold text-rose-600 mt-1">
                                Digite pelo menos 3 caracteres.
                              </p>
                            )}
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                            <button
                              type="button"
                              disabled={professorNomeManual.trim().length < 3}
                              onClick={() => {
                                if (professorNomeManual.trim().length >= 3) {
                                  setNomeConfirmado(true);
                                }
                              }}
                              className="h-12 px-6 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all shadow-sm bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Check className="w-4 h-4 stroke-[3]" />
                              <span>Confirmar Correção</span>
                            </button>

                            {professorSugerido && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTrocarProfessor(false);
                                  setNomeConfirmado(null);
                                  setProfessorSelecionadoId("");
                                  setProfessorNomeManual("");
                                }}
                                className="h-12 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 text-zinc-600 hover:text-zinc-900 hover:bg-amber-100/70 transition-all cursor-pointer"
                              >
                                <span>Cancelar e Voltar</span>
                              </button>
                            )}
                          </div>

                          <div className="pt-2 border-t border-amber-200/80">
                            <button
                              type="button"
                              onClick={() => setMostrarListaProfessores(true)}
                              className="text-xs font-bold text-amber-900 hover:text-amber-950 underline cursor-pointer"
                            >
                              Ou escolher outro {termoProfessor.toLowerCase()} já cadastrado na lista →
                            </button>
                          </div>
                        </div>
                      )
                    ) : professorSugerido ? (
                      /* Card padrão do professor vinculado ao núcleo */
                      <div className="bg-sky-50/70 border-2 border-sky-200 rounded-2xl p-4 sm:p-5">
                        <div className="text-base sm:text-lg font-black text-zinc-900">
                          {professorSugerido.nome_completo}
                        </div>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {termoProfessor} vinculado a este {termoNucleo.toLowerCase()}
                        </p>

                        <div className="grid grid-cols-2 gap-3 mt-4">
                          <button
                            type="button"
                            onClick={() => {
                              setProfessorSelecionadoId(professorSugerido.id);
                              setNomeConfirmado(true);
                              setTrocarProfessor(false);
                            }}
                            className={`h-12 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer ${
                              nomeConfirmado === true && professorSelecionadoId === professorSugerido.id
                                ? "bg-emerald-600 text-white ring-2 ring-emerald-300"
                                : "bg-white border-2 border-emerald-500 text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                            <span>SIM</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setNomeConfirmado(false);
                              setTrocarProfessor(true);
                              setMostrarListaProfessores(false);
                              setProfessorNomeManual(professorSugerido.nome_completo);
                              setProfessorSelecionadoId("outro");
                              setTimeout(() => inputNomeRef.current?.focus(), 80);
                            }}
                            className="h-12 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all shadow-xs bg-white border-2 border-zinc-300 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                          >
                            <X className="w-4 h-4 stroke-[2.5]" />
                            <span>NÃO</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Caso núcleo não tenha professor vinculado */
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-zinc-600">
                          Selecione o seu nome na lista de professores:
                        </p>
                        <CustomSelect
                          value={professorSelecionadoId}
                          onChange={(val) => {
                            setProfessorSelecionadoId(val);
                            setNomeConfirmado(true);
                          }}
                          placeholder="-- Toque para selecionar seu nome --"
                          options={professores.map((p) => ({
                            value: p.id,
                            label: p.nome_completo,
                          }))}
                          searchable
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Modalidade / Atividade (Sem Emojis) */}
                <div>
                  <label className="block text-base sm:text-lg font-bold text-zinc-900 mb-2">
                    QUAL ATIVIDADE VOCÊ ENSINA NO NÚCLEO? <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setModalidade("Futebol de Campo")}
                      className={`p-4 rounded-2xl border-2 font-black text-sm sm:text-base flex items-center justify-center transition-all ${
                        modalidade === "Futebol de Campo"
                          ? "border-sky-600 bg-sky-50 text-sky-800 shadow-sm ring-2 ring-sky-200"
                          : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                      }`}
                    >
                      <span>Futebol de Campo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setModalidade("Futsal")}
                      className={`p-4 rounded-2xl border-2 font-black text-sm sm:text-base flex items-center justify-center transition-all ${
                        modalidade === "Futsal"
                          ? "border-sky-600 bg-sky-50 text-sky-800 shadow-sm ring-2 ring-sky-200"
                          : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300"
                      }`}
                    >
                      <span>Futsal</span>
                    </button>
                  </div>
                </div>

                {/* Botão Avançar */}
                <div className="pt-4 border-t border-zinc-100 flex justify-end">
                  <button
                    type="button"
                    disabled={!podeAvancarPasso1}
                    onClick={() => setPasso(2)}
                    className="w-full sm:w-auto px-8 py-3.5 bg-sky-600 hover:bg-sky-700 disabled:bg-zinc-200 disabled:text-zinc-400 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition-all shadow-sm"
                  >
                    <span>Continuar</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* PASSO 2: DIAS DE TRABALHO                                */}
            {/* ========================================================= */}
            {passo === 2 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-extrabold text-zinc-900 flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center text-sm font-black">
                      2
                    </span>
                    Quais são os dias da semana que você dá aula?
                  </h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Toque nos botões para marcar os dias em que você tem aulas no núcleo.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                  {DIAS_SEMANA_LISTA.map((dia) => {
                    const ativo = diasSelecionados.includes(dia.id);
                    return (
                      <button
                        key={dia.id}
                        type="button"
                        onClick={() => toggleDia(dia.id)}
                        className={`h-14 sm:h-16 rounded-2xl border-2 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 transition-all select-none ${
                          ativo
                            ? "border-sky-600 bg-sky-600 text-white shadow-md scale-[1.02]"
                            : "border-zinc-200 bg-zinc-50/50 text-zinc-700 hover:bg-zinc-100/80"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 sm:w-5 sm:h-5 rounded-md flex items-center justify-center text-xs shrink-0 ${
                            ativo ? "bg-white text-sky-600" : "border border-zinc-300 bg-white"
                          }`}
                        >
                          {ativo && <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />}
                        </div>
                        <span className="truncate">{dia.curto}</span>
                      </button>
                    );
                  })}
                </div>

                {diasSelecionados.length > 0 ? (
                  <div className="bg-sky-50 border border-sky-200/80 rounded-2xl p-3.5 text-xs text-sky-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                    <span>
                      <strong>{diasSelecionados.length} dias selecionados:</strong>{" "}
                      {diasSelecionados
                        .map((d) => DIAS_SEMANA_LISTA.find((item) => item.id === d)?.nome)
                        .join(", ")}
                    </span>
                  </div>
                ) : (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Selecione pelo menos 1 dia para continuar.</span>
                  </div>
                )}

                {/* Botões Voltar / Avançar */}
                <div className="pt-4 border-t border-zinc-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setPasso(1)}
                    className="px-5 py-3 border border-zinc-300 text-zinc-700 hover:bg-zinc-50 font-bold rounded-xl text-sm flex items-center gap-1.5 transition-all"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>

                  <button
                    type="button"
                    disabled={!podeAvancarPasso2}
                    onClick={() => {
                      setDiasConfirmados((prev) => prev.filter((d) => diasSelecionados.includes(d)));
                      setDiaAtivoIndex(0);
                      setPasso(3);
                    }}
                    className="px-8 py-3.5 bg-sky-600 hover:bg-sky-700 disabled:bg-zinc-200 disabled:text-zinc-400 text-white font-bold rounded-xl text-sm flex items-center gap-2 transition-all shadow-sm"
                  >
                    <span>Continuar</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* PASSO 3: HORÁRIOS E AULAS DE CADA DIA                     */}
            {/* ========================================================= */}
            {passo === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-extrabold text-zinc-900 flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center text-sm font-black">
                      3
                    </span>
                    {termoAulas} e horários de cada dia
                  </h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Para cada dia selecionado, informe os horários e a idade dos {termoParticipantes.toLowerCase()}. Toque em <strong>+ Adicionar {termoAula.toLowerCase()}</strong> para incluir mais {termoTurmas.toLowerCase()} no dia.
                  </p>
                </div>

                {/* Blocos por dia da semana com desbloqueio sequencial */}
                <div className="space-y-4">
                  {diasSelecionados.map((diaId, idx) => {
                    const diaObj = DIAS_SEMANA_LISTA.find((d) => d.id === diaId);
                    const aulas = aulasPorDia[diaId] || [];
                    const podeAdd = podeAdicionarNovaAula(diaId);
                    const diaValido = validarDia(diaId);

                    const isAtivo = idx === diaAtivoIndex;
                    const isConfirmado = diasConfirmados.includes(diaId);
                    const isBloqueado = !isAtivo && !isConfirmado;

                    // 1. DIA CONFIRMADO (Card verde compacto com botão Editar)
                    if (isConfirmado && !isAtivo) {
                      return (
                        <div
                          key={diaId}
                          className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/50 p-4 transition-all space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="px-3 py-1 rounded-xl bg-emerald-600 text-white font-black text-xs sm:text-sm flex items-center justify-center shrink-0 shadow-2xs">
                                {diaObj?.nome}
                              </span>
                              <span className="text-2xs text-emerald-800 bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                                <Check className="w-3 h-3 stroke-[3]" />
                                <span>
                                  Confirmado ({aulas.length} {aulas.length === 1 ? termoAula.toLowerCase() : termoAulas.toLowerCase()})
                                </span>
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => editarDia(diaId, idx)}
                              className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-700 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-all"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                          </div>

                          {/* Resumo compacto das aulas */}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {aulas.map((aula, aIdx) => (
                              <div
                                key={aula.id}
                                className="text-xs bg-white border border-emerald-200 text-zinc-800 px-3 py-1.5 rounded-xl font-medium shadow-2xs flex items-center gap-2"
                              >
                                <span className="font-extrabold text-emerald-700">
                                  {aIdx + 1}ª {termoAula}:
                                </span>
                                <span className="font-bold text-zinc-900">
                                  {aula.inicio} às {aula.fim}
                                </span>
                                <span className="text-zinc-300">•</span>
                                <span className="text-zinc-600 font-semibold">
                                  {aula.idadeMin} a {aula.idadeMax} anos
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }

                    // 2. DIA BLOQUEADO (Aguardando confirmação do anterior)
                    if (isBloqueado) {
                      const diaAnteriorObj =
                        idx > 0
                          ? DIAS_SEMANA_LISTA.find((d) => d.id === diasSelecionados[idx - 1])
                          : null;

                      return (
                        <div
                          key={diaId}
                          className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 select-none opacity-80"
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="px-3 py-1 rounded-xl bg-zinc-200 text-zinc-600 font-black text-xs sm:text-sm">
                              {diaObj?.nome}
                            </span>
                            <span className="text-2xs text-zinc-500 font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3 text-zinc-400" />
                              <span>Bloqueado</span>
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-xs text-zinc-500 font-medium py-1">
                            <Lock className="w-4 h-4 text-zinc-400 shrink-0" />
                            <span>
                              Bloqueado até você confirmar as {termoAulas.toLowerCase()} de{" "}
                              <strong className="text-zinc-700 font-bold">
                                {diaAnteriorObj?.nome || "dias anteriores"}
                              </strong>
                              .
                            </span>
                          </div>
                        </div>
                      );
                    }

                    // 3. DIA ATIVO (Em edição)
                    const proximoDiaNaoConfirmado = diasSelecionados.find(
                      (d, i) => i > idx && !diasConfirmados.includes(d)
                    );
                    const proximoDiaObj = proximoDiaNaoConfirmado
                      ? DIAS_SEMANA_LISTA.find((d) => d.id === proximoDiaNaoConfirmado)
                      : idx + 1 < diasSelecionados.length
                      ? DIAS_SEMANA_LISTA.find((d) => d.id === diasSelecionados[idx + 1])
                      : null;

                    const textoBotaoAvanco = proximoDiaObj
                      ? `Confirmar ${diaObj?.nome} e ir para ${proximoDiaObj.nome}`
                      : `Confirmar ${diaObj?.nome}`;

                    return (
                      <div
                        key={diaId}
                        className="rounded-2xl border-2 border-sky-400 bg-sky-50/30 p-4 space-y-3.5 shadow-sm ring-2 ring-sky-100"
                      >
                        {/* Cabeçalho do Dia */}
                        <div className="flex items-center justify-between border-b border-sky-100 pb-3">
                          <span className="px-4 py-2 rounded-xl bg-sky-600 text-white font-black text-sm sm:text-base flex items-center justify-center shrink-0 shadow-xs">
                            {diaObj?.nome}
                          </span>
                        </div>

                        {/* Lista de Aulas do Dia (Condensada) */}
                        <div className="space-y-3">
                          {aulas.map((aula, index) => {
                            const errosAula = getErrosAula(diaId, index, aulas);
                            const horarioTexto =
                              aula.inicio && aula.fim ? ` - das ${aula.inicio} às ${aula.fim}` : "";

                            const fundosAulas = [
                              "bg-white border-zinc-300",
                              "bg-slate-50 border-slate-300",
                              "bg-sky-50/50 border-sky-300",
                              "bg-amber-50/50 border-amber-300",
                              "bg-emerald-50/50 border-emerald-300",
                            ];
                            const estiloFundo = fundosAulas[index % fundosAulas.length];

                            return (
                              <div
                                key={aula.id}
                                className={`rounded-2xl border-2 shadow-2xs transition-colors ${
                                  errosAula.length > 0
                                    ? "border-rose-400 bg-rose-50/40 ring-1 ring-rose-200"
                                    : estiloFundo
                                }`}
                              >
                                {/* HEADER SEPARADO DA AULA COM FUNDO DESTACADO */}
                                <div className="bg-zinc-100/90 px-3.5 py-2.5 rounded-t-2xl border-b border-zinc-200/80 flex items-center justify-between">
                                  <span className="text-xs sm:text-sm font-black text-zinc-900">
                                    {index + 1}ª {termoAula} ({diaObj?.nome}{horarioTexto})
                                  </span>

                                  {aulas.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => removerAulaDoDia(diaId, aula.id)}
                                      className="px-2 py-1 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors flex items-center gap-1 text-xs font-bold"
                                      title={`Remover esta ${termoAula.toLowerCase()}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Excluir</span>
                                    </button>
                                  )}
                                </div>

                                {/* CORPO DO CARD COM HORÁRIOS E IDADES CSS */}
                                <div className="p-3 space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                                    {/* Horário com TimeSelect */}
                                    <div className="bg-zinc-50/90 rounded-xl p-2.5 border border-zinc-200/70">
                                      <span className="text-2xs uppercase font-extrabold tracking-wider text-zinc-500 block mb-1.5">
                                        Horário da {termoAula.toLowerCase()}
                                      </span>
                                      <div className="flex items-center gap-2">
                                        <TimeSelect
                                          value={aula.inicio}
                                          onChange={(val) =>
                                            updateAulaCampo(diaId, aula.id, "inicio", val)
                                          }
                                          className="flex-1"
                                        />
                                        <span className="text-zinc-400 font-bold text-xs shrink-0">
                                          às
                                        </span>
                                        <TimeSelect
                                          value={aula.fim}
                                          onChange={(val) =>
                                            updateAulaCampo(diaId, aula.id, "fim", val)
                                          }
                                          className="flex-1"
                                        />
                                      </div>
                                    </div>

                                    {/* Idades com AgeSelect */}
                                    <div className="bg-zinc-50/90 rounded-xl p-2.5 border border-zinc-200/70">
                                      <span className="text-2xs uppercase font-extrabold tracking-wider text-zinc-500 block mb-1.5">
                                        Idade dos {termoParticipantes.toLowerCase()}
                                      </span>
                                      <div className="flex items-center gap-2">
                                        <span className="text-zinc-500 text-xs shrink-0 font-bold">
                                          de
                                        </span>
                                        <AgeSelect
                                          value={aula.idadeMin}
                                          onChange={(val) =>
                                            updateAulaCampo(diaId, aula.id, "idadeMin", val)
                                          }
                                          maxAllowed={aula.idadeMax}
                                          className="flex-1"
                                        />
                                        <span className="text-zinc-500 text-xs shrink-0 font-bold">
                                          até
                                        </span>
                                        <AgeSelect
                                          value={aula.idadeMax}
                                          onChange={(val) =>
                                            updateAulaCampo(diaId, aula.id, "idadeMax", val)
                                          }
                                          minAllowed={aula.idadeMin}
                                          className="flex-1"
                                        />
                                      </div>
                                    </div>
                                  </div>

                                  {/* Mensagens de erro de validação (se houver) */}
                                  {errosAula.length > 0 && (
                                    <div className="bg-rose-50 border border-rose-200 rounded-lg p-2 text-rose-700 text-2xs space-y-0.5 animate-fadeIn">
                                      {errosAula.map((err, i) => (
                                        <div key={i} className="flex items-center gap-1.5">
                                          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                                          <span>{err}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Botão Adicionar Aula logo abaixo dos cards */}
                        <div className="pt-1 flex flex-col gap-1">
                          <button
                            type="button"
                            disabled={!podeAdd}
                            onClick={() => adicionarAulaNoDia(diaId)}
                            className="w-full sm:w-auto px-4 py-2 bg-sky-600 hover:bg-sky-700 disabled:bg-zinc-200 disabled:text-zinc-400 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-2xs"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[3]" />
                            <span>Adicionar outra {termoAula.toLowerCase()} na {diaObj?.nome}</span>
                          </button>
                          {!podeAdd && (
                            <span className="text-3xs text-amber-700 font-medium">
                              * Preencha e confira o horário da {termoAula.toLowerCase()} anterior para liberar nova {termoAula.toLowerCase()}.
                            </span>
                          )}
                        </div>

                        {/* Botão de confirmação e avanço do dia */}
                        <div className="pt-3 border-t border-sky-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                          {!diaValido ? (
                            <span className="text-2xs text-amber-700 font-medium flex items-center gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                              Corrija os erros acima para confirmar este dia.
                            </span>
                          ) : (
                            <span className="text-2xs text-emerald-700 font-medium flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                              {termoAulas} deste dia preenchidas corretamente.
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={!diaValido}
                            onClick={() => confirmarDiaEAvancar(diaId, idx)}
                            className="px-5 py-2.5 bg-sky-700 hover:bg-sky-800 disabled:bg-zinc-200 disabled:text-zinc-400 text-white font-extrabold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-sm"
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                            <span>{textoBotaoAvanco}</span>
                            {proximoDiaObj && <ChevronRight className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Banner quando todos os dias estão confirmados */}
                {diasSelecionados.length > 0 &&
                  diasSelecionados.every((d) => diasConfirmados.includes(d)) && (
                    <div className="space-y-4 animate-fadeIn">
                      <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 text-emerald-950 flex items-center gap-3 shadow-2xs">
                        <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          <Check className="w-5 h-5 stroke-[3]" />
                        </div>
                        <div className="text-xs">
                          <strong className="block font-black text-sm text-emerald-900">
                            Todos os dias conferidos com sucesso!
                          </strong>
                          <span className="text-emerald-800">
                            Total de <strong>{totalAulasSemana} {totalAulasSemana === 1 ? "aula" : "aulas"}</strong> configuradas para a semana. Confira o quadro semanal abaixo antes de enviar.
                          </span>
                        </div>
                      </div>

                      {/* QUADRO SEMANAL DAS AULAS (GRADE DE CONFERÊNCIA FINAL) */}
                      <div className="rounded-2xl border-2 border-sky-300 bg-white p-4 sm:p-5 space-y-4 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sky-100 pb-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                              <Calendar className="w-5 h-5" />
                            </div>
                            <div>
                              <h3 className="text-sm sm:text-base font-extrabold text-zinc-900">
                                Quadro Semanal das Aulas
                              </h3>
                              <p className="text-2xs text-zinc-500">
                                Grade completa para conferência final antes do envio
                              </p>
                            </div>
                          </div>

                          <span className="self-start sm:self-auto px-3 py-1 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-800 font-extrabold text-2xs flex items-center gap-1">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            {totalAulasSemana} {totalAulasSemana === 1 ? "aula na semana" : "aulas na semana"}
                          </span>
                        </div>

                        {/* Grade de dias e turmas */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                          {diasSelecionados.map((diaId) => {
                            const diaObj = DIAS_SEMANA_LISTA.find((d) => d.id === diaId);
                            const aulas = aulasPorDia[diaId] || [];

                            return (
                              <div
                                key={diaId}
                                className="rounded-xl border border-sky-200 bg-sky-50/20 overflow-hidden shadow-2xs flex flex-col"
                              >
                                {/* Cabeçalho do dia */}
                                <div className="bg-sky-600 text-white px-3 py-2 flex items-center justify-between">
                                  <span className="font-extrabold text-xs">{diaObj?.nome}</span>
                                  <span className="text-3xs bg-sky-700 px-2 py-0.5 rounded-full font-bold">
                                    {aulas.length} {aulas.length === 1 ? "aula" : "aulas"}
                                  </span>
                                </div>

                                {/* Aulas do dia */}
                                <div className="p-2.5 space-y-2 flex-1 divide-y divide-zinc-100">
                                  {aulas.map((aula, aIdx) => (
                                    <div key={aula.id} className="pt-2 first:pt-0 space-y-1">
                                      <div className="flex items-center justify-between text-2xs">
                                        <span className="font-black text-sky-800 bg-sky-100/80 px-1.5 py-0.5 rounded border border-sky-200">
                                          {aIdx + 1}ª Turma
                                        </span>
                                        <span className="font-bold text-zinc-900 flex items-center gap-1">
                                          <Clock className="w-3 h-3 text-zinc-400" />
                                          {aula.inicio} às {aula.fim}
                                        </span>
                                      </div>
                                      <div className="flex items-center justify-between text-3xs text-zinc-600 px-0.5">
                                        <span>Alunos:</span>
                                        <span className="font-bold text-zinc-800 bg-zinc-100 px-1.5 py-0.5 rounded">
                                          {aula.idadeMin} a {aula.idadeMax} anos
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Resumo no rodapé do quadro */}
                        <div className="bg-sky-50/60 border border-sky-100 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-2xs text-zinc-700">
                          <div>
                            <strong>Núcleo:</strong> {nucleoNomeFinal} • <strong>Professor:</strong> {professorNomeFinal}
                          </div>
                          <div>
                            <strong>Modalidade:</strong> {modalidadeFinal}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                {/* Observações / Recado adicional */}
                <div>
                  <label className="block text-sm font-bold text-zinc-800 mb-1.5">
                    Algum recado ou observação sobre suas turmas?{" "}
                    <span className="text-zinc-400 font-normal">(Opcional)</span>
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Ex: No sábado fazemos treinamento de fundamentos com horário especial..."
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                    className="w-full p-3 rounded-xl border border-zinc-300 bg-white text-zinc-900 text-sm focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                {/* Alerta de Erro de Envio */}
                {erroEnvio && (
                  <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{erroEnvio}</span>
                  </div>
                )}

                {/* Alerta quando ainda faltam dias para confirmar */}
                {!podeEnviarPasso3 && (
                  <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                    <span>
                      Confirme as aulas de cada dia acima para liberar o envio das respostas (
                      {diasConfirmados.filter((d) => diasSelecionados.includes(d)).length} de{" "}
                      {diasSelecionados.length} confirmados).
                    </span>
                  </div>
                )}

                {/* Botões Voltar / Enviar */}
                <div className="pt-4 border-t border-zinc-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => setPasso(2)}
                    className="px-5 py-3 border border-zinc-300 text-zinc-700 hover:bg-zinc-50 font-bold rounded-xl text-sm flex items-center gap-1.5 transition-all disabled:opacity-50"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>

                  <button
                    type="button"
                    disabled={!podeEnviarPasso3 || enviando}
                    onClick={handleSubmit}
                    className="px-8 py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-zinc-200 disabled:text-zinc-400 text-white font-extrabold rounded-xl text-sm flex items-center gap-2 transition-all shadow-md"
                  >
                    {enviando ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Enviando...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Enviar Respostas</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
