"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, AlertTriangle, Users, UserCheck, Clock } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Field,
  FilterBar,
  Input,
  LinkButton,
  PageHeader,
  Select,
  StatCard,
} from "@/components/ui";
import {
  statusBeneficiarioTone,
  statusBeneficiarioLabel,
  normalizarStatusBeneficiario,
  STATUS_BENEFICIARIO_OPCOES,
  tipoMatriculaTone,
  tipoMatriculaLabel,
  normalizarTipoMatricula,
  TIPO_MATRICULA_OPCOES,
} from "@/lib/status";
import { calcularIdade } from "@/lib/utils";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import type { NucleoApi, BeneficiarioApi } from "@/lib/api/services";

export interface AtividadeOpcao {
  id: string;
  nome: string;
}

interface BeneficiariosDoNucleoViewProps {
  nucleo: NucleoApi;
  beneficiarios: BeneficiarioApi[];
  atividades: AtividadeOpcao[];
  erroCarregamento?: string | null;
}

const EMPTY_FILTERS = {
  nome: "",
  matricula: "",
  cpf: "",
  dataNascimento: "",
  status: "",
  atividadeId: "",
  tipoMatricula: "",
  idadeMin: "",
  idadeMax: "",
  dataInicio: "",
  dataFim: "",
};

type FiltrosBenefNucleo = typeof EMPTY_FILTERS;

function normalizarTexto(valor?: string | null): string {
  return (valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function calcularIdadeSegura(dataNascimento?: string | null): number | null {
  if (!dataNascimento) return null;
  const parsed = new Date(dataNascimento);
  if (isNaN(parsed.getTime())) return null;
  return calcularIdade(dataNascimento);
}

function obterAtividadesBeneficiario(b: BeneficiarioApi, nucleoId: string): string[] {
  const infos = b.turmasInfo ?? [];
  const doNucleo = infos.filter((t) => !t.nucleoId || t.nucleoId === nucleoId);
  const fonte = doNucleo.length > 0 ? doNucleo : infos;
  const labels = fonte
    .map((t) => {
      if (t.atividadeNome && t.turmaNome) return `${t.atividadeNome} (${t.turmaNome})`;
      return t.atividadeNome || t.turmaNome || "";
    })
    .filter(Boolean);
  return Array.from(new Set(labels));
}

export function BeneficiariosDoNucleoView({
  nucleo,
  beneficiarios,
  atividades,
  erroCarregamento = null,
}: BeneficiariosDoNucleoViewProps) {
  const { t } = useDicionario();
  const termoBeneficiario = t("beneficiario", "Beneficiário");
  const termoBeneficiarios = t("beneficiario", "Beneficiários", true);
  const termoAtividade = t("atividade", "Atividade");

  const [filtros, setFiltros] = useState<FiltrosBenefNucleo>(EMPTY_FILTERS);
  const [ativos, setAtivos] = useState<FiltrosBenefNucleo>(EMPTY_FILTERS);

  useEffect(() => {
    const mudou = (Object.keys(EMPTY_FILTERS) as Array<keyof FiltrosBenefNucleo>).some(
      (k) => filtros[k] !== ativos[k],
    );
    if (!mudou) return;
    const timer = setTimeout(() => setAtivos(filtros), 300);
    return () => clearTimeout(timer);
  }, [filtros, ativos]);

  const setCampo = useCallback((chave: keyof FiltrosBenefNucleo, valor: string) => {
    setFiltros((prev) => ({ ...prev, [chave]: valor }));
  }, []);

  const aplicar = useCallback(() => setAtivos(filtros), [filtros]);
  const limpar = useCallback(() => {
    setFiltros(EMPTY_FILTERS);
    setAtivos(EMPTY_FILTERS);
  }, []);

  const { ativosCount, pendentesCount, totalCount } = useMemo(() => {
    let a = 0;
    let p = 0;
    for (const b of beneficiarios) {
      const s = normalizarStatusBeneficiario(b.status);
      if (s === "ativo") a++;
      else if (s === "pendente") p++;
    }
    return { ativosCount: a, pendentesCount: p, totalCount: beneficiarios.length };
  }, [beneficiarios]);

  const filtrados = useMemo(() => {
    const nomeTerm = normalizarTexto(ativos.nome);
    const matTerm = normalizarTexto(ativos.matricula);
    const cpfDigits = ativos.cpf.replace(/\D/g, "");
    const cpfText = ativos.cpf.toLowerCase().trim();
    const minIdade = ativos.idadeMin !== "" ? Number(ativos.idadeMin) : null;
    const maxIdade = ativos.idadeMax !== "" ? Number(ativos.idadeMax) : null;
    const atividadeAlvo = ativos.atividadeId
      ? atividades.find((a) => a.id === ativos.atividadeId)
      : undefined;

    return beneficiarios.filter((b) => {
      if (nomeTerm) {
        const bateNome =
          normalizarTexto(b.nomeCompleto).includes(nomeTerm) ||
          normalizarTexto(b.nomeSocial).includes(nomeTerm);
        if (!bateNome) return false;
      }

      if (matTerm) {
        if (!normalizarTexto(b.matricula).includes(matTerm)) return false;
      }

      if (cpfDigits || cpfText) {
        const bCpfDigits = (b.cpf || "").replace(/\D/g, "");
        const bCpfText = (b.cpf || "").toLowerCase();
        const bateCpf =
          (cpfDigits.length > 0 && bCpfDigits.includes(cpfDigits)) ||
          (cpfText.length > 0 && bCpfText.includes(cpfText));
        if (!bateCpf) return false;
      }

      if (ativos.dataNascimento) {
        const bNasc = (b.dataNascimento || "").slice(0, 10);
        if (bNasc !== ativos.dataNascimento) return false;
      }

      if (ativos.status) {
        if (normalizarStatusBeneficiario(b.status) !== ativos.status) return false;
      }

      if (ativos.tipoMatricula) {
        if (normalizarTipoMatricula(b.tipoMatricula) !== ativos.tipoMatricula) return false;
      }

      if (ativos.atividadeId) {
        const vinculos = b.turmasInfo ?? [];
        const bateAtividade = vinculos.some(
          (v) =>
            v.atividadeId === ativos.atividadeId ||
            (atividadeAlvo &&
              normalizarTexto(v.atividadeNome) === normalizarTexto(atividadeAlvo.nome)),
        );
        if (!bateAtividade) return false;
      }

      if (minIdade !== null && !Number.isNaN(minIdade)) {
        const idade = calcularIdadeSegura(b.dataNascimento);
        if (idade === null || idade < minIdade) return false;
      }

      if (maxIdade !== null && !Number.isNaN(maxIdade)) {
        const idade = calcularIdadeSegura(b.dataNascimento);
        if (idade === null || idade > maxIdade) return false;
      }

      if (ativos.dataInicio || ativos.dataFim) {
        const refData = (b.dataCadastro || b.criadoEm || "").slice(0, 10);
        if (!refData) return false;
        if (ativos.dataInicio && refData < ativos.dataInicio) return false;
        if (ativos.dataFim && refData > ativos.dataFim) return false;
      }

      return true;
    });
  }, [beneficiarios, ativos, atividades]);

  const temFiltroAtivo = (Object.keys(EMPTY_FILTERS) as Array<keyof FiltrosBenefNucleo>).some(
    (k) => Boolean(ativos[k]),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`${termoBeneficiarios} - ${nucleo.identificacao}`}
        description={
          temFiltroAtivo
            ? `Exibindo ${filtrados.length} de ${totalCount} ${termoBeneficiarios.toLowerCase()} vinculados`
            : `${totalCount} ${termoBeneficiarios.toLowerCase()} vinculados a esta unidade`
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <LinkButton href={`/nucleos/${nucleo.id}`} variant="outline">
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </LinkButton>
            <LinkButton href={`/beneficiarios/novo?nucleoId=${nucleo.id}`}>
              Novo {termoBeneficiario}
            </LinkButton>
          </div>
        }
      />

      {erroCarregamento && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{erroCarregamento}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={`Total de ${termoBeneficiarios.toLowerCase()}`} value={totalCount} tone="sky" icon={Users} />
        <StatCard label="Ativos" value={ativosCount} tone="green" icon={UserCheck} />
        <StatCard label="Pendentes" value={pendentesCount} tone="zinc" icon={Clock} />
      </div>

      <FilterBar onFilter={aplicar} onClear={limpar}>
        <Field label="Nome">
          <Input
            placeholder="Buscar por nome"
            value={filtros.nome}
            onChange={(e) => setCampo("nome", e.target.value)}
          />
        </Field>
        <Field label="Matrícula">
          <Input
            placeholder="0000-0000"
            value={filtros.matricula}
            onChange={(e) => setCampo("matricula", e.target.value)}
          />
        </Field>
        <Field label="CPF">
          <Input
            placeholder="000.000.000-00"
            value={filtros.cpf}
            onChange={(e) => setCampo("cpf", e.target.value)}
          />
        </Field>
        <Field label="Data de nascimento">
          <Input
            type="date"
            value={filtros.dataNascimento}
            onChange={(e) => setCampo("dataNascimento", e.target.value)}
          />
        </Field>
        <Field label="Status">
          <Select value={filtros.status} onChange={(e) => setCampo("status", e.target.value)}>
            <option value="">Todos</option>
            {STATUS_BENEFICIARIO_OPCOES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={termoAtividade}>
          <Select
            value={filtros.atividadeId}
            onChange={(e) => setCampo("atividadeId", e.target.value)}
          >
            <option value="">Todas</option>
            {atividades.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tipo de matrícula">
          <Select
            value={filtros.tipoMatricula}
            onChange={(e) => setCampo("tipoMatricula", e.target.value)}
          >
            <option value="">Todos</option>
            {TIPO_MATRICULA_OPCOES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Idade mínima">
          <Input
            type="number"
            min={0}
            value={filtros.idadeMin}
            onChange={(e) => setCampo("idadeMin", e.target.value)}
          />
        </Field>
        <Field label="Idade máxima">
          <Input
            type="number"
            min={0}
            value={filtros.idadeMax}
            onChange={(e) => setCampo("idadeMax", e.target.value)}
          />
        </Field>
        <Field label="Cadastro a partir de">
          <Input
            type="date"
            value={filtros.dataInicio}
            onChange={(e) => setCampo("dataInicio", e.target.value)}
          />
        </Field>
        <Field label="Cadastro até">
          <Input
            type="date"
            value={filtros.dataFim}
            onChange={(e) => setCampo("dataFim", e.target.value)}
          />
        </Field>
      </FilterBar>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs font-medium uppercase tracking-wide text-zinc-500">
                <th className="px-5 py-3">Matrícula</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Nome</th>
                <th className="px-5 py-3">Idade</th>
                <th className="px-5 py-3">{termoAtividade} / Turmas</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-zinc-500">
                    {beneficiarios.length === 0 ? (
                      <p>Nenhum {termoBeneficiario.toLowerCase()} vinculado a esta unidade ainda.</p>
                    ) : (
                      <div className="space-y-2">
                        <p>
                          Nenhum {termoBeneficiario.toLowerCase()} encontrado para os filtros aplicados.
                        </p>
                        <Button type="button" variant="outline" size="sm" onClick={limpar}>
                          Limpar filtros
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filtrados.map((b) => {
                  const statusNorm = normalizarStatusBeneficiario(b.status);
                  const tone = statusBeneficiarioTone[statusNorm];
                  const idade = calcularIdadeSegura(b.dataNascimento);
                  const atividadesDoAluno = obterAtividadesBeneficiario(b, nucleo.id);

                  return (
                    <tr
                      key={b.id}
                      className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50"
                    >
                      <td className="px-5 py-3 font-mono text-xs text-zinc-500">
                        {b.matricula ?? b.id.substring(0, 8)}
                      </td>
                      <td className="px-5 py-3">
                        <Badge tone={tone}>{statusBeneficiarioLabel[statusNorm]}</Badge>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/beneficiarios/${b.id}`}
                            className="font-medium text-zinc-900 hover:text-sky-600 hover:underline"
                          >
                            {b.nomeCompleto}
                          </Link>
                          <Badge tone={tipoMatriculaTone[normalizarTipoMatricula(b.tipoMatricula)]}>
                            {tipoMatriculaLabel[normalizarTipoMatricula(b.tipoMatricula)]}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-zinc-600">
                        {idade !== null ? `${idade} anos` : "—"}
                      </td>
                      <td className="px-5 py-3">
                        {atividadesDoAluno.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {atividadesDoAluno.map((item) => (
                              <Badge key={item} tone="sky">
                                {item}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <Link
                          href={`/beneficiarios/${b.id}`}
                          className="text-sky-600 hover:underline font-medium"
                        >
                          Acessar
                        </Link>
                        <span className="mx-1.5 text-zinc-300">|</span>
                        <Link
                          href={`/beneficiarios/${b.id}/editar`}
                          className="text-zinc-500 hover:underline"
                        >
                          Editar
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
