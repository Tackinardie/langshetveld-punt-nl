import { bouwApp } from "./app.js";
import { leesConfig } from "./config.js";

const config = leesConfig();
const app = bouwApp(config);

app.listen({ port: config.PORT, host: "0.0.0.0" }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
