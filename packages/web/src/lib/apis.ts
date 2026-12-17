import {
  catalogContract,
  commentsContract,
  createFetchClient,
  membersContract,
  snatcherContract,
  todosContract,
} from "@anime-site/common";

export const todosApi = createFetchClient(todosContract, { baseUrl: "/api" });
export const catalogApi = createFetchClient(catalogContract, {
  baseUrl: "/api",
});
export const commentsApi = createFetchClient(commentsContract, {
  baseUrl: "/api",
});
export const membersApi = createFetchClient(membersContract, {
  baseUrl: "/api",
});
export const snatcherApi = createFetchClient(snatcherContract, {
  baseUrl: "/api",
});
