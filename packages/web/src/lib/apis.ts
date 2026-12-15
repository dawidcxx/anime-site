import { createFetchClient, todosContract } from "@anime-site/common";

export const todosApi = createFetchClient(todosContract, { baseUrl: "/api" });