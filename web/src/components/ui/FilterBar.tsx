"use client";

import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "./Button";

interface FilterBarProps {
  children: ReactNode;
  onFilter?: () => void;
  onClear?: () => void;
  gridClassName?: string;
}

export function FilterBar({ children, onFilter, onClear, gridClassName }: FilterBarProps) {
  const [visible, setVisible] = useState(true);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm transition-all">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="flex items-center gap-2 text-sm font-semibold text-zinc-800 hover:text-sky-600 transition-colors"
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <SlidersHorizontal className="h-4 w-4" />
          </div>
          <span>Filtros de Busca</span>
        </button>

        {visible && (onFilter || onClear) && (
          <div className="flex items-center gap-2">
            {onFilter && (
              <Button size="sm" onClick={onFilter} type="button">
                Filtrar
              </Button>
            )}
            {onClear && (
              <Button variant="outline" size="sm" onClick={onClear} type="button">
                Limpar Filtros
              </Button>
            )}
          </div>
        )}
      </div>

      {visible && (
        <div
          className="mt-4 border-t border-zinc-100 pt-4"
          onKeyDown={(e) => {
            if (e.key === "Enter" && onFilter && (e.target as HTMLElement)?.tagName === "INPUT") {
              e.preventDefault();
              onFilter();
            }
          }}
        >
          <div className={gridClassName || "grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"}>
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
