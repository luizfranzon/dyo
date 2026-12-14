import "@shared/ui/tokens.css";
import "@shared/ui/icons.css";
import { render } from "solid-js/web";

import { IslandView } from "../features/island/presentation/IslandView";
import { compose } from "./compose";
import { createTabContent } from "./TabContent";

const root = document.getElementById("root");
if (!root) throw new Error("Elemento #root não encontrado");

const app = compose();
const TabContent = createTabContent(app);
const unmount = render(
  () => <IslandView controller={app.controller} now={app.now()} tabContent={TabContent} />,
  root,
);

import.meta.hot?.dispose(() => {
  unmount();
  app.dispose();
});
