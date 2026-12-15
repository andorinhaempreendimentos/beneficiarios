import { clsx, type ClassValue } from "clsx";

/** Combina classes CSS com suporte a utilitários condicionais. */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function calcularIdade(dataNascimento: string): number {
  const nascimento = new Date(dataNascimento);
  const hoje = new Date();
  let idade = hoje.getFullYear() - nascimento.getFullYear();
  const aindaNaoFezAniversario =
    hoje.getMonth() < nascimento.getMonth() ||
    (hoje.getMonth() === nascimento.getMonth() &&
      hoje.getDate() < nascimento.getDate());
  if (aindaNaoFezAniversario) idade--;
  return idade;
}

/** Formata idade em anos retornando fallback seguro quando a data é ausente ou inválida. */
export function formatarIdadeSegura(dataNascimento?: string, fallback = "—"): string {
  if (!dataNascimento) return fallback;
  const idade = calcularIdade(dataNascimento);
  if (Number.isNaN(idade) || idade < 0) return fallback;
  return `${idade} anos`;
}

export function formatarData(data: string | Date | null | undefined, incluirHora = false): string {
  if (!data) return "";
  const d = typeof data === "string" ? new Date(data) : data;
  if (isNaN(d.getTime())) {
    // Fallback caso venha string YYYY-MM-DD pura sem parse ISO
    const parts = String(data).split("T")[0].split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return String(data);
  }
  const dia = String(d.getDate()).padStart(2, "0");
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const ano = d.getFullYear();
  if (incluirHora) {
    const horas = String(d.getHours()).padStart(2, "0");
    const minutos = String(d.getMinutes()).padStart(2, "0");
    return `${dia}/${mes}/${ano} às ${horas}:${minutos}`;
  }
  return `${dia}/${mes}/${ano}`;
}

export function formatarCpf(cpf: string): string {
  const digitos = cpf.replace(/\D/g, "");
  return digitos.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

export function formatarTelefone(telefone: string): string {
  const digitos = telefone.replace(/\D/g, "");
  if (digitos.length === 11) {
    return digitos.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  }
  return digitos.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
}

/**
 * Adapta visualmente o nome do grupo conforme o vocabulário da atividade.
 * Ex: "Arena Esperança - Grupo A", com termoGrupo="Time" -> "Arena Esperança - Time A"
 * Ex: "Arena Esperança - Turma A", com termoGrupo="Classe" -> "Arena Esperança - Classe A"
 * Se termoGrupo for "Grupo" ou não for fornecido, retorna o nome original.
 */
export function formatarNomeGrupo(nome?: string | null, termoGrupo?: string | null): string {
  if (!nome) return "";
  const termo = (termoGrupo || "").trim();
  if (!termo || termo.toLowerCase() === "grupo") {
    return nome;
  }
  // Se contiver "- Grupo [X]" ou "- Turma [X]" ou similar, substitui pela palavra do termo
  if (/(\s*-\s*)(?:Grupo|Turma)(\s+[A-Za-z0-9]+)/i.test(nome)) {
    return nome.replace(/(\s*-\s*)(?:Grupo|Turma)(\s+[A-Za-z0-9]+)/i, `$1${termo}$2`);
  }
  // Se começar com "Grupo [X]" ou "Turma [X]"
  if (/^(?:Grupo|Turma)(\s+[A-Za-z0-9]+)/i.test(nome)) {
    return nome.replace(/^(?:Grupo|Turma)(\s+[A-Za-z0-9]+)/i, `${termo}$1`);
  }
  return nome;
}

/** Verifica se o erro do Supabase/PostgREST representa registro inexistente ou ID inválido. */
export function isErroNaoEncontrado(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code ?? "") : "";
  return code === "PGRST116" || code === "22P02";
}

/** Extrai mensagem legível de erros desconhecidos lançados por APIs ou RPCs. */
export function getMensagemErro(err: unknown, fallback = "Ocorreu um erro inesperado."): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === "object" && "message" in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

/** Escapa valores para célula CSV com proteção contra injeção de fórmula em planilhas. */
export function escaparCelulaCsv(valor: unknown): string {
  const texto = String(valor ?? "").replace(/\r?\n/g, " ");
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

/** Gera e dispara download de arquivo CSV com BOM UTF-8 e separador ponto e vírgula. */
export function baixarCsv(nomeArquivo: string, headers: string[], linhas: unknown[][]): void {
  const headerLinha = headers.map(escaparCelulaCsv).join(";");
  const corpo = linhas.map((cols) => cols.map(escaparCelulaCsv).join(";"));
  const csv = "\uFEFF" + [headerLinha, ...corpo].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
