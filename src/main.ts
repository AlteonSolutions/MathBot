// Entry point: load styles, register the offline service worker, start the app.
import "./styles.css";
import { registerSW } from "virtual:pwa-register";
import { startApp } from "./ui/app";

registerSW({ immediate: true });
startApp(window.localStorage);
