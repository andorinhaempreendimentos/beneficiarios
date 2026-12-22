"use client";

import React, { useState } from "react";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import type {
  FiltrosPublicoPesquisa,
  OpcoesFiltrosPublico,
  TipoDestinatarioPesquisa,
} from "@/lib/coexy/types";
import { ChevronDown, ChevronUp, Filter, RotateCcw, Search } from "lucide-react";

export interface CatalogosFiltrosPesquisa {
  objetos: { id: string; nome: string }[];
  regioes: { id: string; nome: string; objeto_id?: string | null }[];
  nucleos: { id: string; identificacao: string; regiao_id?: string | null }[];
  atividades: { id: string; nome: string }[];
  grupos: { id: string; nome: string; nucleo_id?: string | null; atividade_id?: string | null }[];
  faixasEtarias: { id: string; nome: string }[];
  funcoes: { id: string; nome: string }[];
  pesquisas: { id: string; titulo: string; objeto_id?: string | null }[];
}

interface FiltrosPublicoPanelProps {
  filtros: FiltrosPublicoPesquisa;
  onChange: (novos: FiltrosPublicoPesquisa) => void;
  catalogos: CatalogosFiltrosPesquisa;
  opcoes?: OpcoesFiltrosPublico;
  mostrarPesquisa?: boolean;
  mostrarBusca?: boolean;
  compacto?: boolean;
}

export function FiltrosPublicoPanel({
  filtros,
  onChange,
  catalogos,
  opcoes,
  mostrarPesquisa = true,
  mostrarBusca = true,
  compacto = false,
}: FiltrosPublicoPanelProps) {
  const { t } = useDicionario();
  const [avancadosAbertos, setAvancadosAbertos] = useState(!compacto);

  const tiposAtuais = filtros.tipos && filtros.tipos.length > 0 ? filtros.tipos : ["beneficiario"];

  const toggleTipo = (tipo: TipoDestinatarioPesquisa) => {
    const existe = tiposAtuais.includes(tipo);
    let next: TipoDestinatarioPesquisa[];
    if (existe) {
      next = tiposAtuais.filter((x) => x !== tipo) as TipoDestinatarioPesquisa[];
      if (next.length === 0) return; // mantém pelo menos 1 tipo
    } else {
      next = [...tiposAtuais, tipo] as TipoDestinatarioPesquisa[];
    }
    onChange({ ...filtros, tipos: next });
  };

  const setCampo = <K extends keyof FiltrosPublicoPesquisa>(
    campo: K,
    valor: FiltrosPublicoPesquisa[K]
  ) => {
    const next: FiltrosPublicoPesquisa = { ...filtros, [campo]: valor };
    if (campo === "objetoId") {
      next.regiaoId = "";
      next.nucleoId = "";
      next.grupoId = "";
    } else if (campo === "regiaoId") {
      next.nucleoId = "";
      next.grupoId = "";
    } else if (campo === "nucleoId") {
      next.grupoId = "";
    }
    onChange(next);
  };

  const limparFiltros = () => {
    onChange({
      tipos: ["beneficiario"],
      pesquisaId: filtros.pesquisaId || "",
    });
  };

  const regioesFiltradas = filtros.objetoId
    ? catalogos.regioes.filter((r) => r.objeto_id === filtros.objetoId)
    : catalogos.regioes;

  const nucleosFiltrados = filtros.regiaoId
    ? catalogos.nucleos.filter((n) => n.regiao_id === filtros.regiaoId)
    : filtros.objetoId
    ? catalogos.nucleos.filter((n) =>
        regioesFiltradas.some((r) => r.id === n.regiao_id)
      )
    : catalogos.nucleos;

  const gruposFiltrados = catalogos.grupos.filter((g) => {
    if (filtros.nucleoId && g.nucleo_id !== filtros.nucleoId) return false;
    if (filtros.atividadeId && g.atividade_id !== filtros.atividadeId) return false;
    return true;
  });

  const qtdFiltrosAvancados = [
    filtros.atividadeId,
    filtros.faixaEtariaId,
    filtros.funcaoId,
    filtros.statusCadastro && filtros.statusCadastro !== "todos" ? filtros.statusCadastro : "",
    filtros.sexo && filtros.sexo !== "todos" ? filtros.sexo : "",
    filtros.raca && filtros.raca !== "todos" ? filtros.raca : "",
    filtros.pcd && filtros.pcd !== "todos" ? filtros.pcd : "",
    filtros.escolaridade && filtros.escolaridade !== "todos" ? filtros.escolaridade : "",
    filtros.bairro && filtros.bairro !== "todos" ? filtros.bairro : "",
    filtros.cidade && filtros.cidade !== "todos" ? filtros.cidade : "",
    filtros.estado && filtros.estado !== "todos" ? filtros.estado : "",
    filtros.idadeMin,
    filtros.idadeMax,
    filtros.comTelefone && filtros.comTelefone !== "todos" ? filtros.comTelefone : "",
    filtros.statusWhatsapp && filtros.statusWhatsapp !== "todos" ? filtros.statusWhatsapp : "",
    filtros.janela24h && filtros.janela24h !== "todos" ? filtros.janela24h : "",
  ].filter(Boolean).length;

  const selectClass =
    "w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:border-sky-500 focus:outline-hidden focus:ring-2 focus:ring-sky-500/20";
  const labelClass =
    "block text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1";

  return (
    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-4 shadow-xs">
      {/* Linha 1: Tipos de Público + Busca + Ações */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1 mr-1">
            <Filter className="h-3.5 w-3.5 text-sky-600" />
            Público:
          </span>
          {(
            [
              { id: "beneficiario", label: t("beneficiario", "Beneficiário", true) },
              { id: "funcionario", label: "Funcionários / Equipe" },
              { id: "coordenador", label: "Coordenadores" },
            ] as const
          ).map((item) => {
            const ativo = tiposAtuais.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleTipo(item.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  ativo
                    ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                    : "bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mostrarBusca && (
            <div className="relative min-w-[220px] flex-1 lg:flex-initial">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                placeholder="Nome, CPF, matrícula ou telefone..."
                value={filtros.busca || ""}
                onChange={(e) => setCampo("busca", e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 pl-8 pr-3 py-1.5 text-xs focus:border-sky-500 focus:outline-hidden focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setAvancadosAbertos((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer"
          >
            <span>Mais filtros</span>
            {qtdFiltrosAvancados > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-bold">
                {qtdFiltrosAvancados}
              </span>
            )}
            {avancadosAbertos ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={limparFiltros}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            title="Limpar filtros"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Limpar</span>
          </button>
        </div>
      </div>

      {/* Linha 2: Filtros Estruturais Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {mostrarPesquisa && (
          <div>
            <label className={labelClass}>Pesquisa</label>
            <select
              value={filtros.pesquisaId || ""}
              onChange={(e) => setCampo("pesquisaId", e.target.value)}
              className={selectClass}
            >
              <option value="">Todas as pesquisas</option>
              {catalogos.pesquisas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titulo}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className={labelClass}>{t("objeto", "Objeto")}</label>
          <select
            value={filtros.objetoId || ""}
            onChange={(e) => setCampo("objetoId", e.target.value)}
            className={selectClass}
          >
            <option value="">Todos</option>
            {catalogos.objetos.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass}>Região</label>
          <select
            value={filtros.regiaoId || ""}
            onChange={(e) => setCampo("regiaoId", e.target.value)}
            className={selectClass}
          >
            <option value="">Todas</option>
            {regioesFiltradas.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass}>{t("local", "Núcleo")}</label>
          <select
            value={filtros.nucleoId || ""}
            onChange={(e) => setCampo("nucleoId", e.target.value)}
            className={selectClass}
          >
            <option value="">Todos</option>
            {nucleosFiltrados.map((n) => (
              <option key={n.id} value={n.id}>
                {n.identificacao}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelClass}>{t("turma", "Turma")}</label>
          <select
            value={filtros.grupoId || ""}
            onChange={(e) => setCampo("grupoId", e.target.value)}
            className={selectClass}
          >
            <option value="">Todas</option>
            {gruposFiltrados.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nome}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Linha 3: Status de Resposta (sempre acessível) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        <div>
          <label className={labelClass}>Status na Pesquisa</label>
          <select
            value={filtros.statusResposta || "todos"}
            onChange={(e) => setCampo("statusResposta", e.target.value as any)}
            className={selectClass}
          >
            <option value="todos">Todos</option>
            <option value="pendente">Pendentes (não responderam)</option>
            <option value="respondido">Respondidos</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>Status WhatsApp</label>
          <select
            value={filtros.statusWhatsapp || "todos"}
            onChange={(e) => setCampo("statusWhatsapp", e.target.value as any)}
            className={selectClass}
          >
            <option value="todos">Todos</option>
            <option value="nao_notificado">Não notificados ainda</option>
            <option value="nao_lido">Não lidos / pendentes</option>
            <option value="enviado">Enviados</option>
            <option value="entregue">Entregues</option>
            <option value="lido">Lidos</option>
            <option value="erro">Com erro de envio</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>Janela 24h (WhatsApp)</label>
          <select
            value={filtros.janela24h || "todos"}
            onChange={(e) => setCampo("janela24h", e.target.value as any)}
            className={selectClass}
          >
            <option value="todos">Todas</option>
            <option value="aberta">Janela aberta (texto livre)</option>
            <option value="fechada">Janela fechada (modelo aprovado)</option>
          </select>
        </div>

        <div>
          <label className={labelClass}>Telefone</label>
          <select
            value={filtros.comTelefone || "todos"}
            onChange={(e) => setCampo("comTelefone", e.target.value as any)}
            className={selectClass}
          >
            <option value="todos">Todos</option>
            <option value="sim">Com telefone válido</option>
            <option value="nao">Sem telefone válido</option>
          </select>
        </div>
      </div>

      {/* Filtros Avançados */}
      {avancadosAbertos && (
        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className={labelClass}>{t("atividade", "Atividade")}</label>
            <select
              value={filtros.atividadeId || ""}
              onChange={(e) => setCampo("atividadeId", e.target.value)}
              className={selectClass}
            >
              <option value="">Todas</option>
              {catalogos.atividades.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Faixa Etária</label>
            <select
              value={filtros.faixaEtariaId || ""}
              onChange={(e) => setCampo("faixaEtariaId", e.target.value)}
              className={selectClass}
            >
              <option value="">Todas</option>
              {catalogos.faixasEtarias.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Função (Equipe)</label>
            <select
              value={filtros.funcaoId || ""}
              onChange={(e) => setCampo("funcaoId", e.target.value)}
              className={selectClass}
            >
              <option value="">Todas</option>
              {catalogos.funcoes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Status Cadastro</label>
            <select
              value={filtros.statusCadastro || "todos"}
              onChange={(e) => setCampo("statusCadastro", e.target.value)}
              className={selectClass}
            >
              <option value="todos">Todos</option>
              {(opcoes?.statusCadastros || ["ativo", "inativo"]).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Sexo</label>
            <select
              value={filtros.sexo || "todos"}
              onChange={(e) => setCampo("sexo", e.target.value)}
              className={selectClass}
            >
              <option value="todos">Todos</option>
              <option value="masculino">Masculino</option>
              <option value="feminino">Feminino</option>
              <option value="outro">Outro</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>PcD</label>
            <select
              value={filtros.pcd || "todos"}
              onChange={(e) => setCampo("pcd", e.target.value as any)}
              className={selectClass}
            >
              <option value="todos">Todos</option>
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>Raça / Cor</label>
            <select
              value={filtros.raca || "todos"}
              onChange={(e) => setCampo("raca", e.target.value)}
              className={selectClass}
            >
              <option value="todos">Todas</option>
              {(opcoes?.racas || []).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Escolaridade</label>
            <select
              value={filtros.escolaridade || "todos"}
              onChange={(e) => setCampo("escolaridade", e.target.value)}
              className={selectClass}
            >
              <option value="todos">Todas</option>
              {(opcoes?.escolaridades || []).map((esc) => (
                <option key={esc} value={esc}>
                  {esc}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Estado</label>
            <select
              value={filtros.estado || "todos"}
              onChange={(e) => setCampo("estado", e.target.value)}
              className={selectClass}
            >
              <option value="todos">Todos</option>
              {(opcoes?.estados || []).map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Cidade</label>
            <select
              value={filtros.cidade || "todos"}
              onChange={(e) => setCampo("cidade", e.target.value)}
              className={selectClass}
            >
              <option value="todos">Todas</option>
              {(opcoes?.cidades || []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass}>Bairro</label>
            <select
              value={filtros.bairro || "todos"}
              onChange={(e) => setCampo("bairro", e.target.value)}
              className={selectClass}
            >
              <option value="todos">Todos</option>
              {(opcoes?.bairros || []).map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className={labelClass}>Idade mín.</label>
              <input
                type="number"
                min={0}
                max={120}
                value={filtros.idadeMin || ""}
                onChange={(e) => setCampo("idadeMin", e.target.value)}
                placeholder="0"
                className={selectClass}
              />
            </div>
            <div>
              <label className={labelClass}>Idade máx.</label>
              <input
                type="number"
                min={0}
                max={120}
                value={filtros.idadeMax || ""}
                onChange={(e) => setCampo("idadeMax", e.target.value)}
                placeholder="99"
                className={selectClass}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
