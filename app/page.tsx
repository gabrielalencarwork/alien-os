"use client";

import React, { useEffect, useState } from "react";
import { NextActionsPanel } from "@/components/central/NextActionsPanel";
import { ClientResultsPanel } from "@/components/central/ClientResultsPanel";
import { TodayPanel } from "@/components/central/TodayPanel";
import { ProspeccaoCard } from "@/components/central/ProspeccaoCard";
import { CommercialPanels } from "@/components/central/CommercialPanel";
import { greeting, longToday } from "@/lib/format";

/**
 * Central do Dia — a tela inicial do Alien OS.
 * Só o que pede decisão hoje: próximas ações da Alien Max, resultados dos clientes,
 * tarefas e reuniões, prospecção e financeiro.
 */
export default function CentralDoDia() {
  // Quando uma ação vira tarefa, o painel "Hoje" recarrega.
  const [tasksVersion, setTasksVersion] = useState(0);
  // A página é gerada no deploy; a saudação e a data são calculadas no navegador
  // (e atualizadas a cada minuto) para não ficarem presas no dia do último deploy.
  const [today, setToday] = useState<{ hello: string; date: string } | null>(null);
  useEffect(() => {
    const tick = () => setToday({ hello: greeting(), date: longToday() });
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  return (
    <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
      <div>
        <h1 className="font-display text-[28px] sm:text-[32px] font-bold text-ink leading-tight">
          {today ? `${today.hello}, Gabriel.` : "Olá, Gabriel."}
        </h1>
        <p className="text-[13px] text-muted mt-0.5 first-letter:uppercase min-h-[1.25rem]">{today?.date ?? ""}</p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        <div className="space-y-6 min-w-0">
          <NextActionsPanel onActionsChanged={() => setTasksVersion((v) => v + 1)} />
          <ClientResultsPanel />
        </div>
        <div className="space-y-6 min-w-0">
          <TodayPanel refreshKey={tasksVersion} />
          <ProspeccaoCard />
          <CommercialPanels />
        </div>
      </div>
    </main>
  );
}
