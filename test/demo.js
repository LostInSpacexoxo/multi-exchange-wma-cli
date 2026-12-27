import { mockAll, now } from "./fixtures.js";

Date.now = () => now;
mockAll();
