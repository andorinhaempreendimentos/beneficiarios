"use client";

import { useState, useEffect } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { concedentesApi, type ConcedenteApi } from "@/lib/api/services";
import { mascararCnpj, mascararTelefone, validarCnpj, validarEmail } from "@/lib/mascaras";
import { useToast } from "@/components/providers/ToastProvider";
import { X, Building2 } from "lucide-react";

const UFS_BRASIL = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
  "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

type FieldErrors = Partial<Record<"nome" | "cnpj" | "estado" | "telefone" | "email", string>>;

interface ModalConcedenteFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (concedente: ConcedenteApi) => void;
  concedenteParaEditar?: ConcedenteApi | null;
}

export function ModalConcedenteForm({
  isOpen,
  onClose,
  onSuccess,
  concedenteParaEditar,
}: ModalConcedenteFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [nome, setNome] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [esfera, setEsfera] = useState<"municipal" | "estadual" | "federal">("municipal");
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");
  const [responsavelNome, setResponsavelNome] = useState("");
  const [responsavelCargo, setResponsavelCargo] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (concedenteParaEditar) {
      setNome(concedenteParaEditar.nome || "");
      setCnpj(concedenteParaEditar.cnpj ? mascararCnpj(concedenteParaEditar.cnpj) : "");
      setEsfera(concedenteParaEditar.esfera || "municipal");
      setCidade(concedenteParaEditar.cidade || "");
      setEstado((concedenteParaEditar.estado || "").toUpperCase());
      setResponsavelNome(concedenteParaEditar.responsavelNome || "");
      setResponsavelCargo(concedenteParaEditar.responsavelCargo || "");
      setTelefone(concedenteParaEditar.telefone ? mascararTelefone(concedenteParaEditar.telefone) : "");
      setEmail(concedenteParaEditar.email || "");
    } else {
      setNome("");
      setCnpj("");
      setEsfera("municipal");
      setCidade("");
      setEstado("");
      setResponsavelNome("");
      setResponsavelCargo("");
      setTelefone("");
      setEmail("");
    }
    setErro(null);
    setFieldErrors({});
  }, [concedenteParaEditar, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errors: FieldErrors = {};
    const nomeLimpo = nome.trim();
    const cnpjLimpo = cnpj.trim();
    const estadoLimpo = estado.trim().toUpperCase();
    const telefoneLimpo = telefone.trim();
    const emailLimpo = email.trim();

    if (nomeLimpo.length < 2) {
      errors.nome = "Informe o nome do órgão concedente (mínimo 2 caracteres).";
    }
    if (cnpjLimpo && !validarCnpj(cnpjLimpo)) {
      errors.cnpj = "CNPJ inválido. Confira os 14 dígitos.";
    }
    if (estadoLimpo && !UFS_BRASIL.includes(estadoLimpo)) {
      errors.estado = "Selecione uma UF válida.";
    }
    if (telefoneLimpo) {
      const digitosTel = telefoneLimpo.replace(/\D/g, "");
      if (digitosTel.length !== 10 && digitosTel.length !== 11) {
        errors.telefone = "Telefone inválido. Informe DDD + 8 ou 9 dígitos.";
      }
    }
    if (emailLimpo && !validarEmail(emailLimpo)) {
      errors.email = "E-mail inválido.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setErro("Revise os campos destacados antes de salvar.");
      return;
    }

    setLoading(true);
    setErro(null);
    setFieldErrors({});

    const payload: Partial<ConcedenteApi> = {
      nome: nomeLimpo,
      cnpj: cnpjLimpo || undefined,
      esfera,
      cidade: cidade.trim() || undefined,
      estado: estadoLimpo || undefined,
      responsavelNome: responsavelNome.trim() || undefined,
      responsavelCargo: responsavelCargo.trim() || undefined,
      telefone: telefoneLimpo || undefined,
      email: emailLimpo || undefined,
    };

    try {
      let resultado: ConcedenteApi;
      if (concedenteParaEditar?.id) {
        resultado = await concedentesApi.update(concedenteParaEditar.id, payload);
        toast.success("Órgão concedente atualizado com sucesso!");
      } else {
        resultado = await concedentesApi.create(payload);
        toast.success("Órgão concedente cadastrado com sucesso!");
      }
      onSuccess(resultado);
      onClose();
    } catch (err: any) {
      setErro(err.message || "Erro ao salvar órgão concedente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div className="flex w-full max-w-xl flex-col rounded-xl bg-white shadow-xl max-h-[90vh] overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 bg-zinc-50/50">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-sky-600" />
            <h3 className="text-base font-bold text-zinc-900">
              {concedenteParaEditar ? "Editar Órgão Concedente" : "Cadastrar Novo Órgão Concedente"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto p-6 space-y-4">
          {erro && (
            <div className="rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700">
              {erro}
            </div>
          )}

          <Field label="Nome do Órgão Concedente (Poder Público)" required error={fieldErrors.nome}>
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Secretaria Municipal de Juventude e Esportes – SEJUVES"
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="CNPJ do Órgão" error={fieldErrors.cnpj}>
              <Input
                value={cnpj}
                onChange={(e) => setCnpj(mascararCnpj(e.target.value))}
                placeholder="Ex: 00.000.000/0001-00"
                maxLength={18}
              />
            </Field>

            <Field label="Esfera Administrativa" required>
              <Select
                value={esfera}
                onChange={(e) => setEsfera(e.target.value as "municipal" | "estadual" | "federal")}
              >
                <option value="municipal">Municipal</option>
                <option value="estadual">Estadual</option>
                <option value="federal">Federal</option>
              </Select>
            </Field>

            <Field label="Cidade">
              <Input
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                placeholder="Ex: Palmas"
              />
            </Field>

            <Field label="Estado (UF)" error={fieldErrors.estado}>
              <Select
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
              >
                <option value="">Selecione a UF</option>
                {estado && !UFS_BRASIL.includes(estado) && (
                  <option value={estado}>{estado}</option>
                )}
                {UFS_BRASIL.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Nome do Responsável / Titular">
              <Input
                value={responsavelNome}
                onChange={(e) => setResponsavelNome(e.target.value)}
                placeholder="Ex: Secretário(a) Municipal"
              />
            </Field>

            <Field label="Cargo do Responsável">
              <Input
                value={responsavelCargo}
                onChange={(e) => setResponsavelCargo(e.target.value)}
                placeholder="Ex: Secretário Municipal de Esportes"
              />
            </Field>

            <Field label="Telefone de Contato" error={fieldErrors.telefone}>
              <Input
                value={telefone}
                onChange={(e) => setTelefone(mascararTelefone(e.target.value))}
                placeholder="Ex: (63) 3212-0000"
                maxLength={15}
              />
            </Field>

            <Field label="E-mail Institucional" error={fieldErrors.email}>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Ex: esporte@palmas.to.gov.br"
              />
            </Field>
          </div>

          <div className="border-t border-zinc-100 pt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? "Salvando..." : concedenteParaEditar ? "Salvar Alterações" : "Cadastrar Concedente"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
