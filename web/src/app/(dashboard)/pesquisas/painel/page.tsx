"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  dbService,
  type CategoriaCampo,
  type Objeto,
  type Pergunta,
  type Pesquisa,
} from "@/services/pesquisasDb";
import { useDicionario } from "@/components/providers/DictionaryProvider";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  BarChart3,
  Calendar,
  ClipboardList,
  FolderKanban,
  GitFork,
  Megaphone,
  MessageSquare,
  Users,
} from "lucide-react";

const COLORS = ["#0284c7", "#10b981", "#f59e0b", "#6366f1", "#ec4899", "#14b8a6", "#f43f5e"];

export default function PainelPesquisasPage() {
  const { t } = useDicionario();

  const [objetos, setObjetos] = useState<Objeto[]>([]);
  const [pesquisas, setPesquisas] = useState<Pesquisa[]>([]);
  const [respostas, setRespostas] = useState<any[]>([]);
  const [categorias, setCategorias] = useState<CategoriaCampo[]>([]);
  const [perguntas, setPerguntas] = useState<Pergunta[]>([]);
  const [campanhasCount, setCampanhasCount] = useState(0);
  const [periodo, setPeriodo] = useState<"7d" | "30d">("30d");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [objs, pesqs, camps] = await Promise.all([
          dbService.getObjetos(),
          dbService.getPesquisas(),
          dbService.getCampanhas().catch(() => []),
        ]);
        setObjetos(objs);
        setPesquisas(pesqs);
        setCampanhasCount(camps.length);

        const pesqIds = pesqs.map((p) => p.id);
        if (pesqIds.length > 0) {
          const { respostas: respData } = await dbService.getRelatoriosGlobais(pesqIds);
          setRespostas(respData || []);

          const fluxoIds = Array.from(
            new Set(pesqs.map((p) => p.fluxo_id).filter(Boolean))
          ) as string[];
          const [cats, pergs] = await Promise.all([
            dbService.getCategorias(),
            dbService.getPerguntasByFluxos(fluxoIds),
          ]);
          setCategorias(cats);
          setPerguntas(pergs);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const serieTempo = useMemo(() => {
    const dias = periodo === "7d" ? 7 : 30;
    const hoje = new Date();
    const mapa = new Map<string, number>();
    for (let i = dias - 1; i >= 0; i--) {
      const d = new Date(hoje);
      d.setDate(hoje.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      mapa.set(key, 0);
    }
    respostas.forEach((r) => {
      const key = String(r.created_at || "").slice(0, 10);
      if (mapa.has(key)) mapa.set(key, (mapa.get(key) || 0) + 1);
    });
    return Array.from(mapa.entries()).map(([data, total]) => ({
      data: data.slice(5).split("-").reverse().join("/"),
      respostas: total,
    }));
  }, [respostas, periodo]);

  const porObjeto = useMemo(() => {
    const mapa = new Map<string, number>();
    respostas.forEach((r) => {
      const nome = r.objeto_nome || `Sem ${t("objeto", "Objeto").toLowerCase()}`;
      mapa.set(nome, (mapa.get(nome) || 0) + 1);
    });
    return Array.from(mapa.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [respostas, t]);

  const graficosCategorias = useMemo(() => {
    return categorias
      .map((cat) => {
        const pergsCat = perguntas.filter(
          (p) => p.categoria_id === cat.id && p.tipo === "multipla"
        );
        if (pergsCat.length === 0) return null;
        const counts = new Map<string, number>();
        respostas.forEach((r) => {
          pergsCat.forEach((p) => {
            const val = r.valores?.[p.id];
            if (!val) return;
            const valores = Array.isArray(val) ? val : [val];
            valores.forEach((v) => {
              const op = p.config?.opcoes?.find((o) => o.id === v);
              const label = op?.texto || String(v);
              counts.set(label, (counts.get(label) || 0) + 1);
            });
          });
        });
        const data = Array.from(counts.entries())
          .map(([name, total]) => ({ name, total }))
          .sort((a, b) => b.total - a.total)
          .slice(0, 8);
        if (data.length === 0) return null;
        return { id: cat.id, nome: cat.nome, data };
      })
      .filter(Boolean) as { id: string; nome: string; data: { name: string; total: number }[] }[];
  }, [categorias, perguntas, respostas]);

  const publicadasCount = pesquisas.filter((p) => p.publicada).length;

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in text-zinc-900 dark:text-zinc-100">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Painel de Pesquisas</h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-0.5">
            Visão consolidada de pesquisas, respostas e campanhas vinculadas ao sistema.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/pesquisas/campanhas"
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-xs"
          >
            <Megaphone className="h-3.5 w-3.5" />
            Campanhas
          </Link>
          <Link
            href="/pesquisas/participantes"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-semibold"
          >
            <Users className="h-3.5 w-3.5 text-sky-600" />
            Público
          </Link>
          <Link
            href="/configuracoes/whatsapp"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2 text-xs font-semibold"
          >
            <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
            Coexy
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          href="/objetos"
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 hover:border-sky-300 transition-all group"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 uppercase">
            <span>{t("objeto", "Objeto", true)}</span>
            <FolderKanban className="h-4 w-4 text-sky-600" />
          </div>
          <div className="flex items-end justify-between mt-3">
            <span className="text-3xl font-black">{objetos.length}</span>
            <ArrowUpRight className="h-4 w-4 text-zinc-400 group-hover:text-sky-600" />
          </div>
        </Link>

        <Link
          href="/pesquisas"
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 hover:border-sky-300 transition-all group"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 uppercase">
            <span>Pesquisas</span>
            <ClipboardList className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="flex items-end justify-between mt-3">
            <div>
              <span className="text-3xl font-black">{pesquisas.length}</span>
              <p className="text-[11px] text-zinc-500">{publicadasCount} publicada(s)</p>
            </div>
            <ArrowUpRight className="h-4 w-4 text-zinc-400 group-hover:text-emerald-600" />
          </div>
        </Link>

        <Link
          href="/pesquisas/campanhas"
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 hover:border-sky-300 transition-all group"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 uppercase">
            <span>Campanhas</span>
            <Megaphone className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="flex items-end justify-between mt-3">
            <span className="text-3xl font-black">{campanhasCount}</span>
            <ArrowUpRight className="h-4 w-4 text-zinc-400 group-hover:text-indigo-600" />
          </div>
        </Link>

        <Link
          href="/pesquisas/relatorios"
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 hover:border-sky-300 transition-all group"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-500 uppercase">
            <span>Respostas</span>
            <BarChart3 className="h-4 w-4 text-amber-600" />
          </div>
          <div className="flex items-end justify-between mt-3">
            <span className="text-3xl font-black">{respostas.length}</span>
            <ArrowUpRight className="h-4 w-4 text-zinc-400 group-hover:text-amber-600" />
          </div>
        </Link>
      </div>

      {/* Gráficos principais */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-sky-600" />
              <h2 className="font-bold text-sm">Respostas no período</h2>
            </div>
            <div className="inline-flex rounded-xl border border-zinc-200 dark:border-zinc-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPeriodo("7d")}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  periodo === "7d" ? "bg-sky-600 text-white" : "text-zinc-500"
                }`}
              >
                7 dias
              </button>
              <button
                type="button"
                onClick={() => setPeriodo("30d")}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  periodo === "30d" ? "bg-sky-600 text-white" : "text-zinc-500"
                }`}
              >
                30 dias
              </button>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={serieTempo}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" opacity={0.4} />
                <XAxis dataKey="data" fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="respostas"
                  stroke="#0284c7"
                  fill="#0284c7"
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-4">
          <h2 className="font-bold text-sm">Por {t("objeto", "Objeto")}</h2>
          {porObjeto.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-zinc-500">
              Sem respostas registradas ainda.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={porObjeto}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {porObjeto.map((_entry, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Gráficos por categoria configurada */}
      {graficosCategorias.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {graficosCategorias.map((cat) => (
            <div
              key={cat.id}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs space-y-3"
            >
              <h3 className="font-bold text-sm">{cat.nome}</h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cat.data} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" opacity={0.3} />
                    <XAxis type="number" allowDecimals={false} fontSize={11} />
                    <YAxis type="category" dataKey="name" width={110} fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="total" fill="#0284c7" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Atalho rápido para fluxos */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
          <GitFork className="h-4 w-4 text-sky-600" />
          <span>Estruture perguntas condicionais e blocos reutilizáveis na área de Fluxos.</span>
        </div>
        <Link
          href="/pesquisas/fluxos"
          className="text-xs font-semibold text-sky-600 hover:underline inline-flex items-center gap-1"
        >
          Abrir Fluxos <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
