import type { ApiResult, Village, VillageService } from "@/types/domain";
import { requestApi } from "@/services/api/health-service";

export interface VillageHttpClient {
  get<T>(path: string): Promise<T>;
  post?<T>(path: string, body: unknown): Promise<T>;
  put?<T>(path: string, body: unknown): Promise<T>;
}

/** API adapter contract. The app displays a disconnected state until configured. */
export function createApiVillageService(client: VillageHttpClient): VillageService {
  return { getVillages: () => client.get<ApiResult<Village[]>>("/api/villages") };
}

export const apiVillageService = createApiVillageService({ get: requestApi });
