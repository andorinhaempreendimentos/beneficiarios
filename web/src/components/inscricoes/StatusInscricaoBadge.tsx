"use client";

import { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";
import { Badge } from "@/components/ui";
import { inscricoesApi } from "@/lib/api/services";
import { statusInscricaoTone, statusInscricaoLabel } from "@/lib/status";
import { getMensagemErro } from "@/lib/utils";
import type { StatusInscricao } from "@/lib/types";
import { useToast } from "@/components/providers/ToastProvider";

const OPCOES: { value: StatusInscricao; label: string; dotClass: string }[] = [
  { value: "aprovada", label: "Aprovada", dotClass: "bg-green-500" },
  { value: "pendente", label: "Pendente", dotClass: "bg-amber-500" },
  { value: "reservada", label: "Fila de espera", dotClass: "bg-sky-500" },
  { value: "recusada", label: "Recusada", dotClass: "bg-red-500" },
  { value: "cancelada", label: "Cancelada", dotClass: "bg-red-500" },
];

const TRANSICOES_PERMITIDAS: Record<StatusInscricao, StatusInscricao[]> = {
  pendente: ["aprovada", "reservada", "recusada", "cancelada"],
  reservada: ["aprovada", "pendente", "recusada", "cancelada"],
  aprovada: ["reservada", "pendente", "cancelada"],
  recusada: ["pendente"],
  cancelada: ["pendente"],
  expirada: ["pendente"],
};

interface StatusInscricaoBadgeProps {
  inscricaoId: string;
  statusAtual?: string | null;
  disabled?: boolean;
  temTurma?: boolean;
  onStatusChange?: (novoStatus: StatusInscricao) => void;
  onSolicitarAprovacao?: () => void;
  onSolicitarRecusa?: () => void;
}

export function StatusInscricaoBadge({
  inscricaoId,
  statusAtual,
  disabled = false,
  temTurma = true,
  onStatusChange,
  onSolicitarAprovacao,
  onSolicitarRecusa,
}: StatusInscricaoBadgeProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const baseStatus = ((statusAtual as StatusInscricao | undefined) || "pendente") as StatusInscricao;
  const [override, setOverride] = useState<{ base: StatusInscricao; value: StatusInscricao } | null>(null);
  const statusState = override && override.base === baseStatus ? override.value : baseStatus;

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  async function handleSelect(novoStatus: StatusInscricao) {
    setOpen(false);
    if (disabled || novoStatus === statusState) return;

    if (novoStatus === "aprovada" && !temTurma && onSolicitarAprovacao) {
      onSolicitarAprovacao();
      return;
    }

    if (novoStatus === "recusada" && onSolicitarRecusa) {
      onSolicitarRecusa();
      return;
    }

    setOverride({ base: baseStatus, value: novoStatus });
    setLoading(true);

    try {
      await inscricoesApi.updateStatus(inscricaoId, novoStatus);
      toast.success(
        `Status da inscrição alterado para ${statusInscricaoLabel[novoStatus] ?? novoStatus}!`
      );
      if (onStatusChange) onStatusChange(novoStatus);
    } catch (err: unknown) {
      setOverride(null);
      toast.error(getMensagemErro(err, "Erro ao alterar status da inscrição."));
    } finally {
      setLoading(false);
    }
  }

  const tone = statusInscricaoTone[statusState] ?? "zinc";
  const label = statusInscricaoLabel[statusState] ?? statusState;

  if (disabled) {
    return <Badge tone={tone}>{label}</Badge>;
  }

  const permitidos = new Set<StatusInscricao>(TRANSICOES_PERMITIDAS[statusState] ?? []);
  const opcoesVisiveis = OPCOES.filter(
    (op) => op.value === statusState || permitidos.has(op.value)
  );

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        disabled={loading}
        onClick={() => setOpen((prev) => !prev)}
        className="group flex items-center gap-1 rounded-full outline-hidden transition-all focus:ring-2 focus:ring-sky-500/20 active:scale-95 disabled:opacity-50 cursor-pointer"
        title="Clique para alterar o status da inscrição"
      >
        <Badge tone={tone}>
          <span className="flex items-center gap-1">
            <span>{label}</span>
            <ChevronDown className="h-3 w-3 opacity-60 group-hover:opacity-100 transition-opacity" />
          </span>
        </Badge>
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-1.5 w-44 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg ring-1 ring-black/5 animate-in fade-in-50 zoom-in-95">
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 px-2 py-1">
            Status da Inscrição
          </div>
          {opcoesVisiveis.map((op) => {
            const isSelected = op.value === statusState;
            return (
              <button
                key={op.value}
                type="button"
                onClick={() => handleSelect(op.value)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-zinc-100 text-zinc-900"
                    : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${op.dotClass}`} />
                  <span>{op.label}</span>
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 text-sky-600" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
