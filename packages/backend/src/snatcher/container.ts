import { Container } from "@needle-di/core";
import { Config } from "@/shared/Config";
import { OnDeinit } from "@/shared/OnDeinit";
import { OnInit } from "@/shared/OnInit";
import { SnatcherHttpServer } from "./SnatcherHttpServer";

export function createSnatcherContainer(): Container {
  const container = new Container();
  container.bind(Config);
  container.bind(SnatcherHttpServer);
  container.bind({
    multi: true,
    provide: OnInit,
    useExisting: SnatcherHttpServer,
  });
  container.bind({
    multi: true,
    provide: OnDeinit,
    useExisting: SnatcherHttpServer,
  });
  return container;
}