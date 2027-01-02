import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/jetbrains-mono";
import "./app.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { guest } from "./guest.svelte";

const props = guest(import.meta.env.VITE_CONVEX_URL);
const target = document.getElementById("app");
if (target) mount(App, { target, props });
