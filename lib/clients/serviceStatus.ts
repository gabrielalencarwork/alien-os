/** Situação do serviço do cliente (valores canônicos da migração 20261207000041_clientes_pausados.sql). */
export const SERVICE_STATUSES = ["Ativo", "Pausado"] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export function normalizeServiceStatus(v: unknown): ServiceStatus {
  return typeof v === "string" && /^paus/i.test(v.trim()) ? "Pausado" : "Ativo";
}
