import { Container } from "@needle-di/core";
import { Config } from "@/shared/Config";
import { OnDeinit } from "@/shared/OnDeinit";
import { OnInit } from "@/shared/OnInit";
import { NyaaClient } from "./NyaaClient";
import { SnatcherHttpServer } from "./SnatcherHttpServer";
import { SnatcherService } from "./SnatcherService";
import { TransmissionEngine } from "./TransmissionEngine";

export function createSnatcherContainer(): Container {
  const container = new Container();
  container.bind(Config);
  container.bind(NyaaClient);
  container.bind(TransmissionEngine);
  container.bind(SnatcherService);
  container.bind(SnatcherHttpServer);
  container.bind({
    multi: true,
    provide: OnInit,
    useExisting: SnatcherService,
  });
  container.bind({
    multi: true,
    provide: OnDeinit,
    useExisting: SnatcherService,
  });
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
