import { act } from "react";
import { createRoot } from "react-dom/client";

// Render hooks and mocked components without a DOM or a native UI.
export function reactRoot() {
  const previousWindow = globalThis.window;
  const previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.window = { HTMLIFrameElement: class {}, document: {} };
  const root = createRoot({
    nodeType: 1,
    tagName: "DIV",
    ownerDocument: { nodeType: 9, addEventListener() {} },
    addEventListener() {},
  });
  return {
    render: (element) => act(async () => root.render(element)),
    async close() {
      await act(() => root.unmount());
      globalThis.window = previousWindow;
      globalThis.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
    },
  };
}
