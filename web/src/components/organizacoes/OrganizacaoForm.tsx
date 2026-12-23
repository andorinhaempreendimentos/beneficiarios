"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Badge, Button, Field, FormSection, Input, LinkButton, Select } from "@/components/ui";
import type { StatusObjeto, TipoOrganizacao } from "@/lib/types";
import { statusObjetoLabel, statusObjetoTone } from "@/lib/status";
import { organizacoesApi, type OrganizacaoApi, type ObjetoApi } from "@/lib/api/services";
import {
  mascararCep,
  mascararCnpj,
  mascararTelefone,
  validarCep,
  validarCnpj,
  validarEmail,
} from "@/lib/mascaras";
import { useToast } from "@/components/providers/ToastProvider";

type FieldErrors = Partial<
  Record<"nome" | "tipo" | "cnpj" | "telefone" | "email" | "cep" | "estado", string>
>;

interface OrganizacaoFormProps {
  organizacao?: OrganizacaoApi;
  objetos?: ObjetoApi[];
  backHref: string;
}

const TIPOS: TipoOrganizacao[] = ["Instituto", "ONG", "Associação", "Fundação", "Outro"];

const UFS_BRASIL = [
  { sigla: "AC", nome: "Acre" },
  { sigla: "AL", nome: "Alagoas" },
  { sigla: "AP", nome: "Amapá" },
  { sigla: "AM", nome: "Amazonas" },
  { sigla: "BA", nome: "Bahia" },
  { sigla: "CE", nome: "Ceará" },
  { sigla: "DF", nome: "Distrito Federal" },
  { sigla: "ES", nome: "Espírito Santo" },
  { sigla: "GO", nome: "Goiás" },
  { sigla: "MA", nome: "Maranhão" },
  { sigla: "MT", nome: "Mato Grosso" },
  { sigla: "MS", nome: "Mato Grosso do Sul" },
  { sigla: "MG", nome: "Minas Gerais" },
  { sigla: "PA", nome: "Pará" },
  { sigla: "PB", nome: "Paraíba" },
  { sigla: "PR", nome: "Paraná" },
  { sigla: "PE", nome: "Pernambuco" },
  { sigla: "PI", nome: "Piauí" },
  { sigla: "RJ", nome: "Rio de Janeiro" },
  { sigla: "RN", nome: "Rio Grande do Norte" },
  { sigla: "RS", nome: "Rio Grande do Sul" },
  { sigla: "RO", nome: "Rondônia" },
  { sigla: "RR", nome: "Roraima" },
  { sigla: "SC", nome: "Santa Catarina" },
  { sigla: "SP", nome: "São Paulo" },
  { sigla: "SE", nome: "Sergipe" },
  { sigla: "TO", nome: "Tocantins" },
];

const UF_SIGLAS = new Set(UFS_BRASIL.map((u) => u.sigla));

export function OrganizacaoForm({ organizacao: o, objetos = [], backHref }: OrganizacaoFormProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [buscandoCep, setBuscandoCep] = useState(false);
  const [cepAviso, setCepAviso] = useState<string | null>(null);

  const objetosVinculados = useMemo(() => {
    if (!o?.id) return [];
    if (o.objetosVinculados && o.objetosVinculados.length > 0) {
      return o.objetosVinculados;
    }
    return objetos.filter((ob) => ob.organizacaoId === o.id || ob.id === o.objetoId);
  }, [o, objetos]);

  const [cep, setCep] = useState(o?.cep ? mascararCep(o.cep) : "");
  const [endereco, setEndereco] = useState(o?.endereco ?? "");
  const [cidade, setCidade] = useState(o?.cidade ?? "");
  const [estado, setEstado] = useState((o?.estado ?? "").toUpperCase());

  async function handleCepBlur() {
    const cepLimpo = cep.replace(/\D/g, "");
    if (!cepLimpo) {
      setCepAviso(null);
      return;
    }
    if (cepLimpo.length !== 8) {
      setCepAviso("Informe os 8 dígitos do CEP para buscar o endereço.");
      return;
    }

    setBuscandoCep(true);
    setCepAviso(null);
    try {
      const { buscarEnderecoPorCep } = await import("@/lib/cep");
      const res = await buscarEnderecoPorCep(cepLimpo);
      if (res) {
        if (res.logradouro) setEndereco(res.logradouro);
        if (res.localidade) setCidade(res.localidade);
        if (res.uf) setEstado(res.uf.toUpperCase());
      } else {
        setCepAviso("CEP não encontrado. Preencha o endereço manualmente.");
      }
    } catch {
      setCepAviso("Não foi possível consultar o CEP no momento. Preencha o endereço manualmente.");
    } finally {
      setBuscandoCep(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);
    setFieldErrors({});

    const formData = new FormData(event.currentTarget);
    const nome = ((formData.get("nome") as string) || "").trim();
    const tipo = ((formData.get("tipo") as string) || "").trim();
    const cnpj = ((formData.get("cnpj") as string) || "").trim();
    const nomeResponsavel = ((formData.get("nomeResponsavel") as string) || "").trim();
    const telefone = ((formData.get("telefone") as string) || "").trim();
    const email = ((formData.get("email") as string) || "").trim();
    const cepVal = cep.trim();
    const enderecoVal = endereco.trim();
    const cidadeVal = cidade.trim();
    const estadoVal = estado.trim().toUpperCase();
    const status = ((formData.get("status") as string) || "ativa").trim();

    const errs: FieldErrors = {};

    if (nome.length < 2) {
      errs.nome = "Nome deve ter pelo menos 2 caracteres.";
    }
    if (!tipo || !TIPOS.includes(tipo as TipoOrganizacao)) {
      errs.tipo = "Selecione o tipo da organização.";
    }
    if (!cnpj) {
      errs.cnpj = "CNPJ é obrigatório.";
    } else if (!validarCnpj(cnpj)) {
      errs.cnpj = "CNPJ inválido. Confira os 14 dígitos.";
    }
    if (telefone) {
      const digitosTel = telefone.replace(/\D/g, "");
      if (digitosTel.length !== 10 && digitosTel.length !== 11) {
        errs.telefone = "Telefone inválido. Informe DDD + 8 ou 9 dígitos.";
      }
    }
    if (email && !validarEmail(email)) {
      errs.email = "E-mail inválido. Exemplo: contato@org.com.br";
    }
    if (cepVal && !validarCep(cepVal)) {
      errs.cep = "CEP inválido. Deve conter exatamente 8 dígitos.";
    }
    if (estadoVal && !UF_SIGLAS.has(estadoVal)) {
      errs.estado = "Selecione uma UF válida.";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setErro("Revise os campos destacados antes de salvar.");
      return;
    }

    const data = {
      nome,
      tipo,
      cnpj,
      nomeResponsavel: nomeResponsavel || null,
      telefone: telefone || null,
      email: email || null,
      objetoId: o?.objetoId ?? null,
      cep: cepVal || null,
      endereco: enderecoVal || null,
      cidade: cidadeVal || null,
      estado: estadoVal || null,
      status: status || "ativa",
    };

    setLoading(true);
    try {
      if (o?.id) {
        await organizacoesApi.update(o.id, data);
        toast.success("Organização atualizada com sucesso!");
      } else {
        await organizacoesApi.create(data);
        toast.success("Organização cadastrada com sucesso!");
      }
      router.push(backHref);
      router.refresh();
    } catch (err: any) {
      setErro(err.message || "Erro ao salvar organização.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      {erro && (
        <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
          {erro}
        </div>
      )}
      <FormSection title="Dados da Organização">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nome" required error={fieldErrors.nome}>
            <Input name="nome" defaultValue={o?.nome} placeholder="Ex: Instituto Vida Ativa" />
          </Field>
          <Field label="Tipo" required error={fieldErrors.tipo}>
            <Select name="tipo" defaultValue={o?.tipo ?? ""}>
              <option value="" disabled>Selecione</option>
              {TIPOS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="CNPJ" required error={fieldErrors.cnpj}>
            <Input
              name="cnpj"
              mask="cnpj"
              maxLength={18}
              defaultValue={o?.cnpj ? mascararCnpj(o.cnpj) : ""}
              placeholder="00.000.000/0000-00"
            />
          </Field>
          <Field label="Nome do responsável">
            <Input name="nomeResponsavel" defaultValue={o?.nomeResponsavel} placeholder="Nome completo" />
          </Field>
          <Field label="Telefone" error={fieldErrors.telefone}>
            <Input
              name="telefone"
              mask="telefone"
              maxLength={15}
              defaultValue={o?.telefone ? mascararTelefone(o.telefone) : ""}
              placeholder="(00) 00000-0000"
            />
          </Field>
          <Field label="Email" error={fieldErrors.email}>
            <Input name="email" type="email" defaultValue={o?.email} placeholder="contato@org.com.br" />
          </Field>
          <Field label="Status da organização">
            <Select name="status" defaultValue={o?.status ?? "ativa"}>
              <option value="ativa">Ativa</option>
              <option value="inativa">Inativa</option>
            </Select>
          </Field>
        </div>
      </FormSection>

      {/* Seção Não Editável de Parcerias / Objetos Vinculados */}
      <FormSection title="Parcerias / Objetos Vinculados">
        {objetosVinculados.length > 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-zinc-500">
              Esta organização está vinculada às seguintes parcerias/objetos executados no sistema (vínculo gerenciado pelo cadastro de cada Objeto):
            </p>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 p-1">
              {objetosVinculados.map((ob) => {
                const objTone = statusObjetoTone[ob.status as StatusObjeto] ?? "zinc";
                const objLabel = statusObjetoLabel[ob.status as StatusObjeto] ?? ob.status;
                return (
                  <div key={ob.id} className="flex items-center justify-between p-3">
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-zinc-900 dark:text-zinc-100">
                          {ob.nome}
                        </span>
                        <Badge tone={objTone}>{objLabel}</Badge>
                      </div>
                      {ob.termoDeFomento && (
                        <span className="text-xs text-zinc-500">
                          Termo de Fomento / Colaboração: {ob.termoDeFomento}
                        </span>
                      )}
                    </div>
                    <Link
                      href={`/objetos/${ob.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:text-sky-700 hover:underline"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Ver Objeto <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 p-4 text-center">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Nenhum objeto da parceria vinculado a esta organização no momento.
            </p>
            <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
              Para vincular uma parceria, selecione esta organização no campo <strong>&quot;Organização Executora (OSC)&quot;</strong> dentro do cadastro de cada Objeto da Parceria.
            </p>
          </div>
        )}
      </FormSection>

      <FormSection title="Endereço">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            label="CEP"
            error={fieldErrors.cep}
            hint={buscandoCep ? "Buscando endereço pelo CEP..." : cepAviso ?? undefined}
          >
            <Input
              name="cep"
              mask="cep"
              maxLength={9}
              value={cep}
              onChange={(e) => {
                setCep(e.target.value);
                if (cepAviso) setCepAviso(null);
              }}
              onBlur={handleCepBlur}
              placeholder="00000-000"
            />
          </Field>
          <Field label="Endereço">
            <Input
              name="endereco"
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
              placeholder="Rua, Av., número"
            />
          </Field>
          <Field label="Cidade">
            <Input
              name="cidade"
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
              placeholder="Cidade"
            />
          </Field>
          <Field label="Estado (UF)" error={fieldErrors.estado}>
            <Select
              name="estado"
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
            >
              <option value="">Selecione o estado</option>
              {estado && !UF_SIGLAS.has(estado) && (
                <option value={estado}>{estado}</option>
              )}
              {UFS_BRASIL.map((uf) => (
                <option key={uf.sigla} value={uf.sigla}>
                  {uf.sigla} - {uf.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </FormSection>

      <div className="flex justify-end gap-2">
        <LinkButton href={backHref} variant="outline">
          Voltar
        </LinkButton>
        <Button type="submit" disabled={loading}>
          {loading ? "Salvando..." : o ? "Salvar Alterações" : "Cadastrar Organização"}
        </Button>
      </div>
    </form>
  );
}
