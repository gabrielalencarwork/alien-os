/**
 * Dados cadastrais do cliente (tabela companies): leitura e edição.
 */

import { getUniversalClient } from "@/lib/supabase/universal";
import { normalizeServiceStatus, type ServiceStatus } from "@/lib/clients/serviceStatus";

export interface ClientProfile {
  tradeName: string;
  legalName: string;
  cnpj: string;
  segment: string;
  website: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  /** Ativo ou Pausado (cliente pausou o serviço por decisão própria). */
  serviceStatus: ServiceStatus;
  pauseNote: string;
}

export class ClientProfileRepository {
  async get(companyId: string): Promise<ClientProfile> {
    const { data, error } = await getUniversalClient().from("companies").select("*").eq("id", companyId).maybeSingle();
    if (error) throw new Error(`Não foi possível carregar o cliente: ${error.message}`);
    if (!data) throw new Error("Cliente não encontrado.");
    return {
      tradeName: data.trade_name || data.name || "",
      legalName: data.legal_name || "",
      cnpj: data.cnpj || "",
      segment: data.segment || "",
      website: data.website || "",
      phone: data.phone || "",
      email: data.email || "",
      city: data.city || "",
      state: data.state || "",
      serviceStatus: normalizeServiceStatus(data.service_status),
      pauseNote: data.pause_note || "",
    };
  }

  /** Clientes ativos com o e-mail cadastrado (para envios por e-mail). */
  async listWithEmail(): Promise<{ id: string; name: string; email: string }[]> {
    const { data, error } = await getUniversalClient()
      .from("companies")
      .select("id, name, trade_name, email")
      .eq("active", true)
      .order("name");
    if (error) throw new Error(error.message);
    return (data || []).map((c) => ({ id: c.id, name: c.trade_name || c.name, email: c.email || "" }));
  }

  async update(companyId: string, p: ClientProfile, before?: ClientProfile): Promise<void> {
    const name = p.tradeName.trim();
    if (!name) throw new Error("Informe o nome do cliente.");
    const clean = (v: string) => v.trim() || null;
    const { error } = await getUniversalClient()
      .from("companies")
      .update({
        name,
        trade_name: name,
        legal_name: clean(p.legalName),
        cnpj: clean(p.cnpj.replace(/\D/g, "")),
        segment: p.segment.trim() || "Geral",
        website: clean(p.website),
        phone: clean(p.phone),
        email: clean(p.email),
        city: clean(p.city),
        state: clean(p.state.toUpperCase()),
        service_status: p.serviceStatus,
        // Data da pausa: grava ao pausar, apaga ao reativar.
        ...(before && before.serviceStatus !== p.serviceStatus ? { paused_at: p.serviceStatus === "Pausado" ? new Date().toISOString().slice(0, 10) : null } : {}),
        pause_note: p.serviceStatus === "Pausado" ? clean(p.pauseNote) : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", companyId);
    if (error) {
      const dup = /duplicate key|unique/i.test(error.message);
      const noColumn = /service_status|pause_note|paused_at/i.test(error.message);
      throw new Error(
        dup
          ? "Já existe outro cliente com esse CNPJ."
          : noColumn
            ? `Não foi possível salvar: ${error.message}. Rode supabase/migrations/20261207000041_clientes_pausados.sql no SQL Editor do Supabase.`
            : `Não foi possível salvar: ${error.message}`
      );
    }
  }
}

export const clientProfileRepository = new ClientProfileRepository();
